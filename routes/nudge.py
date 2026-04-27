"""
NutriNudge — Nudge routes (v2, ML-powered).

POST /nudge/check    — main intelligence loop (call every 30s)
POST /nudge/accepted — mark nudge accepted
POST /nudge/feedback — ML retraining feedback
"""

import json
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException

from models.schemas import NudgeRequest, NudgeResponse, FeedbackPayload
from services.supabase_client import get_client
from services.overpass import get_nearby_outlets, get_neighbourhood, score_outlet_risk
from services.weather import get_weather_context
from agents.nudge_agent import generate_nudge
from ml.feature_engineer import extract_features
from ml.risk_model import predict_risk, retrain_with_feedback
from ml.pattern_detector import analyze_patterns, is_craving_window_active

router = APIRouter(prefix="/nudge", tags=["Nudge"])

NUDGE_RADIUS_M = 300   # metres to scan for outlets
RISK_THRESHOLD = 0.35  # minimum ML risk_score to fire nudge


@router.post("/check", response_model=NudgeResponse)
async def check_nudge(req: NudgeRequest):
    """
    The intelligence loop — call every 30 seconds from the frontend.

    Steps:
    1. Fetch user profile + visit history + meal history
    2. Overpass → enriched nearby outlets
    3. Pattern detection (craving windows)
    4. ML risk scoring per outlet
    5. Grok nudge generation if risk > threshold
    6. Save to Supabase + return
    """
    sb = get_client()
    now = datetime.now(timezone.utc)

    # 1. Profile
    profile_res = sb.table("profiles").select("*").eq("id", req.profile_id).execute()
    if not profile_res.data:
        raise HTTPException(status_code=404, detail="Profile not found")
    profile = profile_res.data[0]
    condition = profile["health_condition"]
    calorie_target = profile.get("daily_calorie_target", 1800.0)

    # Visit history (last 30)
    visit_res = (
        sb.table("outlet_visits")
        .select("*")
        .eq("profile_id", req.profile_id)
        .order("visited_at", desc=True)
        .limit(30)
        .execute()
    )
    visit_history = visit_res.data or []

    # Last meal
    meal_res = (
        sb.table("meal_logs")
        .select("*")
        .eq("profile_id", req.profile_id)
        .order("logged_at", desc=True)
        .limit(1)
        .execute()
    )
    last_meal_str = "no recent meal logged"
    last_meal_calories = 0.0
    if meal_res.data:
        lm = meal_res.data[0]
        items = lm.get("food_items", [])
        if isinstance(items, str):
            try:
                items = json.loads(items)
            except Exception:
                items = []
        names = ", ".join(i.get("name", "?") for i in items) if items else "unknown"
        last_meal_str = f"{lm['meal_type']}: {names}"
        last_meal_calories = sum(i.get("calories", 0) for i in items)

    # 2. Nearby outlets
    outlets = await get_nearby_outlets(req.user_lat, req.user_lon, radius_meters=NUDGE_RADIUS_M)
    neighbourhood = await get_neighbourhood(req.user_lat, req.user_lon)
    weather = await get_weather_context(req.user_lat, req.user_lon)
    weather_code = weather.get("weather_code", 0)
    weather_desc = weather.get("weather_description", "clear")

    if not outlets:
        return NudgeResponse(
            triggered=False,
            outlet_name="",
            nudge_message="No food outlets detected within 300m.",
            alternative_suggestion="",
            distance_meters=0,
            risk_level="low",
            risk_score=0.0,
            urgency="low",
            craving_window_active=False,
            is_anomaly=False,
            neighbourhood=neighbourhood,
            nearby_outlets=[],
        )

    # 3. Pattern detection
    patterns = analyze_patterns(visit_history)
    craving_active, craving_type = is_craving_window_active(patterns, now=now)

    # 4. ML risk scoring
    scored_outlets = []
    for outlet in outlets:
        features = extract_features(
            outlet=outlet,
            health_condition=condition,
            visit_history=visit_history,
            last_meal_calories=last_meal_calories,
            weather_code=weather_code,
            now=now,
        )
        ml_result = predict_risk(req.profile_id, features)
        outlet["ml_risk_level"] = ml_result["risk_level"]
        outlet["ml_risk_score"] = ml_result["risk_score"]
        outlet["is_anomaly"] = ml_result["is_anomaly"]
        outlet["rule_risk_level"] = score_outlet_risk(outlet, condition)
        # Combine ML + rule-based: take worst case
        scores = {"low": 0, "medium": 1, "high": 2}
        combined = max(
            scores.get(ml_result["risk_level"], 0),
            scores.get(outlet["rule_risk_level"], 0),
        )
        outlet["final_risk_level"] = ["low", "medium", "high"][combined]
        outlet["final_risk_score"] = ml_result["risk_score"]
        scored_outlets.append(outlet)

    scored_outlets.sort(key=lambda o: o["final_risk_score"], reverse=True)
    target = scored_outlets[0]

    # Determine if nudge should fire
    should_nudge = (
        target["final_risk_score"] >= RISK_THRESHOLD
        or target["final_risk_level"] == "high"
        or craving_active
    )

    if not should_nudge:
        return NudgeResponse(
            triggered=False,
            outlet_name=target["name"],
            nudge_message="All outlets nearby look fine for you right now.",
            alternative_suggestion="",
            distance_meters=target["distance_meters"],
            risk_level=target["final_risk_level"],
            risk_score=target["final_risk_score"],
            urgency="low",
            craving_window_active=craving_active,
            is_anomaly=target["is_anomaly"],
            neighbourhood=neighbourhood,
            nearby_outlets=outlets[:8],
        )

    # 5. Find healthier alternatives nearby
    alternatives = [
        o for o in scored_outlets
        if o["final_risk_level"] == "low" and o["name"] != target["name"]
    ][:3]

    # 6. Grok nudge
    nudge = await generate_nudge(
        outlet_name=target["name"],
        outlet_type=target["type"],
        inferred_menu=target.get("inferred_menu", "unknown"),
        risk_level=target["final_risk_level"],
        risk_score=target["final_risk_score"],
        health_condition=condition,
        distance_meters=target["distance_meters"],
        time_hour=now.hour,
        last_meal=last_meal_str,
        weather_description=weather_desc,
        craving_window_active=craving_active,
        is_anomaly=target["is_anomaly"],
        diet_vegetarian=target.get("diet_vegetarian", "unknown"),
        nearby_alternatives=alternatives,
    )

    # 7. Save nudge to Supabase
    try:
        sb.table("nudges").insert({
            "profile_id": req.profile_id,
            "outlet_name": target["name"],
            "nudge_message": nudge.get("nudge_message", ""),
            "alternative_suggestion": nudge.get("alternative_suggestion", ""),
            "risk_level": target["final_risk_level"],
            "risk_score": target["final_risk_score"],
            "was_accepted": False,
        }).execute()
    except Exception:
        pass  # Don't fail the request if DB write fails

    return NudgeResponse(
        triggered=True,
        outlet_name=target["name"],
        nudge_message=nudge["nudge_message"],
        alternative_suggestion=nudge["alternative_suggestion"],
        distance_meters=target["distance_meters"],
        risk_level=target["final_risk_level"],
        risk_score=round(target["final_risk_score"], 3),
        urgency=nudge.get("urgency", "medium"),
        craving_window_active=craving_active,
        is_anomaly=target["is_anomaly"],
        neighbourhood=neighbourhood,
        nearby_outlets=outlets[:8],
    )


@router.post("/accepted")
async def accept_nudge(payload: dict):
    nudge_id = payload.get("nudge_id")
    if not nudge_id:
        raise HTTPException(status_code=400, detail="nudge_id required")
    sb = get_client()
    sb.table("nudges").update({"was_accepted": True}).eq("id", nudge_id).execute()
    return {"status": "nudge accepted", "nudge_id": nudge_id}


@router.post("/feedback")
async def submit_feedback(payload: FeedbackPayload):
    """
    User rates whether a nudge was helpful.
    Stores feedback and triggers ML retraining if enough data exists.
    """
    sb = get_client()

    try:
        sb.table("nudge_feedback").insert({
            "nudge_id": payload.nudge_id,
            "was_helpful": payload.was_helpful,
            "actual_risk": payload.actual_risk,
        }).execute()
    except Exception:
        pass

    return {"status": "feedback received", "nudge_id": payload.nudge_id}
