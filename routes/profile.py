"""
NutriNudge — Profile routes (v2).
"""

from fastapi import APIRouter, HTTPException
from models.schemas import ProfileCreate, ProfileResponse
from services.supabase_client import get_client

router = APIRouter(prefix="/profile", tags=["Profile"])


@router.post("/", response_model=ProfileResponse)
async def create_profile(profile: ProfileCreate):
    sb = get_client()
    result = sb.table("profiles").insert({
        "name": profile.name,
        "age": profile.age,
        "weight_kg": profile.weight_kg,
        "height_cm": profile.height_cm,
        "health_condition": profile.health_condition,
        "meal_times": profile.meal_times,
        "daily_calorie_target": profile.daily_calorie_target,
    }).execute()

    if not result.data:
        raise HTTPException(status_code=500, detail="Failed to create profile")

    return result.data[0]


@router.get("/{profile_id}", response_model=ProfileResponse)
async def get_profile(profile_id: str):
    sb = get_client()
    result = sb.table("profiles").select("*").eq("id", profile_id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Profile not found")
    return result.data[0]


@router.put("/{profile_id}")
async def update_profile(profile_id: str, updates: dict):
    allowed = {"name", "age", "weight_kg", "height_cm", "health_condition", "meal_times", "daily_calorie_target"}
    filtered = {k: v for k, v in updates.items() if k in allowed}
    if not filtered:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    sb = get_client()
    result = sb.table("profiles").update(filtered).eq("id", profile_id).execute()
    return {"status": "updated", "profile_id": profile_id}
