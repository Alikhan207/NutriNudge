"""
NutriNudge — Meals routes (v2).
"""

from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException

from models.schemas import MealLogCreate
from services.supabase_client import get_client
from services.openfoodfacts import search_food

router = APIRouter(prefix="/meals", tags=["Meals"])


@router.post("/log")
async def log_meal(meal: MealLogCreate):
    """
    Log a meal. Auto-enriches nutrition via Open Food Facts if calories not provided.
    """
    sb = get_client()

    enriched_items = []
    for item in meal.food_items:
        item_dict = item.model_dump()
        if item_dict.get("calories", 0) == 0:
            results = await search_food(item_dict["name"])
            if results:
                nutrition = results[0]
                item_dict.update({
                    "calories": nutrition.get("calories_per_100g", 0),
                    "protein": nutrition.get("protein_per_100g", 0),
                    "carbs": nutrition.get("carbs_per_100g", 0),
                    "fat": nutrition.get("fat_per_100g", 0),
                })
        enriched_items.append(item_dict)

    result = sb.table("meal_logs").insert({
        "profile_id": meal.profile_id,
        "meal_type": meal.meal_type,
        "food_items": enriched_items,
        "notes": meal.notes,
        "logged_at": datetime.now(timezone.utc).isoformat(),
    }).execute()

    total_calories = sum(i.get("calories", 0) for i in enriched_items)

    return {
        "status": "meal logged",
        "id": result.data[0]["id"] if result.data else None,
        "total_calories": round(total_calories),
        "items_enriched": len(enriched_items),
    }


@router.get("/today/{profile_id}")
async def todays_meals(profile_id: str):
    """Return today's meal logs."""
    sb = get_client()
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    result = (
        sb.table("meal_logs")
        .select("*")
        .eq("profile_id", profile_id)
        .gte("logged_at", today_start.isoformat())
        .order("logged_at")
        .execute()
    )
    logs = result.data or []

    total_calories = sum(
        item.get("calories", 0)
        for log in logs
        for item in (log.get("food_items") or [])
    )

    return {
        "meals": logs,
        "meal_count": len(logs),
        "total_calories_today": round(total_calories),
    }


@router.get("/history/{profile_id}")
async def meal_history(profile_id: str, limit: int = 20):
    sb = get_client()
    result = (
        sb.table("meal_logs")
        .select("*")
        .eq("profile_id", profile_id)
        .order("logged_at", desc=True)
        .limit(limit)
        .execute()
    )
    return {"meals": result.data or [], "count": len(result.data or [])}
