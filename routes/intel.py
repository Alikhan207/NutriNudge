"""
NutriNudge — Intelligence routes (new in v2).

GET  /intel/patterns/{profile_id}   — ML behavioral patterns
GET  /intel/predict/{profile_id}    — next craving window prediction
POST /intel/meal-suggest            — meal analysis + next meal suggestion
POST /intel/report                  — weekly Grok report
"""

import json
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, HTTPException

from models.schemas import MealSuggestRequest, ReportRequest
from services.supabase_client import get_client
from services.overpass import get_nearby_outlets
from agents.behavior_agent import analyze_behavior
from agents.meal_agent import analyze_meal_and_suggest
from agents.report_agent import generate_weekly_report
from ml.pattern_detector import analyze_patterns, is_craving_window_active

router = APIRouter(prefix="/intel", tags=["Intelligence"])


@router.get("/patterns/{profile_id}")
async def get_patterns(profile_id: str):
    """
    Returns ML-detected behavioral patterns + Grok enrichment.
    """
    sb = get_client()

    profile_res = sb.table("profiles").select("*").eq("id", profile_id).execute()
    if not profile_res.data:
        raise HTTPException(status_code=404, detail="Profile not found")
    profile = profile_res.data[0]

    visit_res = (
        sb.table("outlet_visits")
        .select("*")
        .eq("profile_id", profile_id)
        .order("visited_at", desc=True)
        .limit(50)
        .execute()
    )
    visit_history = visit_res.data or []

    meal_res = (
        sb.table("meal_logs")
        .select("*")
        .eq("profile_id", profile_id)
        .order("logged_at", desc=True)
        .limit(20)
        .execute()
    )
    meal_logs = meal_res.data or []

    # ML patterns first
    ml_patterns = analyze_patterns(visit_history)

    # Grok enrichment
    behavior = await analyze_behavior(
        visit_history=visit_history,
        meal_logs=meal_logs,
        health_condition=profile["health_condition"],
        ml_patterns=ml_patterns,
    )

    return {
        "profile_id": profile_id,
        "ml_patterns": ml_patterns,
        "grok_enrichment": behavior,
        "data_points": len(visit_history),
    }


@router.get("/predict/{profile_id}")
async def predict_craving(profile_id: str):
    """
    Returns next predicted craving window for this user.
    """
    sb = get_client()

    visit_res = (
        sb.table("outlet_visits")
        .select("*")
        .eq("profile_id", profile_id)
        .order("visited_at", desc=True)
        .limit(50)
        .execute()
    )
    visit_history = visit_res.data or []
    patterns = analyze_patterns(visit_history)
    now = datetime.now(timezone.utc)
    craving_active, craving_type = is_craving_window_active(patterns, now=now)

    next_windows = []
    for cw in patterns.get("craving_windows", []):
        peak_h = cw.get("peak_hour", -1)
        if peak_h < 0:
            continue
        minutes_until = (peak_h * 60) - (now.hour * 60 + now.minute)
        if minutes_until < 0:
            minutes_until += 24 * 60  # tomorrow
        next_windows.append({
            **cw,
            "minutes_until_next": minutes_until,
        })

    next_windows.sort(key=lambda x: x["minutes_until_next"])

    return {
        "craving_window_active_now": craving_active,
        "active_craving_type": craving_type,
        "next_windows": next_windows[:3],
        "as_of": now.isoformat(),
    }


@router.post("/meal-suggest")
async def meal_suggest(req: MealSuggestRequest):
    """
    Analyze today's meals + suggest next meal.
    """
    sb = get_client()

    profile_res = sb.table("profiles").select("*").eq("id", req.profile_id).execute()
    if not profile_res.data:
        raise HTTPException(status_code=404, detail="Profile not found")
    profile = profile_res.data[0]

    # Today's meals
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    meal_res = (
        sb.table("meal_logs")
        .select("*")
        .eq("profile_id", req.profile_id)
        .gte("logged_at", today_start.isoformat())
        .execute()
    )
    todays_meals = meal_res.data or []

    # Nearby outlets for context
    nearby = await get_nearby_outlets(req.user_lat, req.user_lon, radius_meters=500)

    suggestion = await analyze_meal_and_suggest(
        todays_meals=todays_meals,
        health_condition=profile["health_condition"],
        nearby_outlets=nearby,
        daily_calorie_target=profile.get("daily_calorie_target", 1800.0),
    )

    return {
        "profile_id": req.profile_id,
        "meals_today": len(todays_meals),
        **suggestion,
    }


@router.post("/report")
async def weekly_report(req: ReportRequest):
    """
    Generate a Grok-3 weekly food behavior report.
    """
    sb = get_client()

    profile_res = sb.table("profiles").select("*").eq("id", req.profile_id).execute()
    if not profile_res.data:
        raise HTTPException(status_code=404, detail="Profile not found")
    profile = profile_res.data[0]

    week_ago = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()

    meal_res = (
        sb.table("meal_logs")
        .select("*")
        .eq("profile_id", req.profile_id)
        .gte("logged_at", week_ago)
        .execute()
    )
    visit_res = (
        sb.table("outlet_visits")
        .select("*")
        .eq("profile_id", req.profile_id)
        .gte("visited_at", week_ago)
        .execute()
    )
    nudge_res = (
        sb.table("nudges")
        .select("*")
        .eq("profile_id", req.profile_id)
        .gte("created_at", week_ago)
        .execute()
    )

    all_visits = (
        sb.table("outlet_visits")
        .select("*")
        .eq("profile_id", req.profile_id)
        .order("visited_at", desc=True)
        .limit(50)
        .execute()
    )
    patterns = analyze_patterns(all_visits.data or [])

    report_text = await generate_weekly_report(
        week_meal_logs=meal_res.data or [],
        week_outlet_visits=visit_res.data or [],
        week_nudges=nudge_res.data or [],
        behavior_patterns=patterns,
        health_condition=profile["health_condition"],
        name=profile["name"],
    )

    return {
        "profile_id": req.profile_id,
        "report": report_text,
        "week_meals": len(meal_res.data or []),
        "week_visits": len(visit_res.data or []),
        "week_nudges": len(nudge_res.data or []),
        "nudges_accepted": sum(1 for n in (nudge_res.data or []) if n.get("was_accepted")),
    }
