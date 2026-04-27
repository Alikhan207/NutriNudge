"""
NutriNudge — Meal Agent (Grok).

Analyses today's meals for nutritional gaps and suggests
the next meal based on condition, nearby outlets, and ML daily score.
"""

import json
from agents.grok_client import grok_json, MINI_MODEL


async def analyze_meal_and_suggest(
    todays_meals: list,
    health_condition: str,
    nearby_outlets: list,
    daily_calorie_target: float = 1800.0,
) -> dict:
    """
    Returns:
        nutritional_gaps, next_meal_suggestion, avoid_today,
        daily_score (1-10), calories_consumed, calories_remaining
    """

    calories_consumed = sum(
        item.get("calories", 0)
        for meal in todays_meals
        for item in meal.get("food_items", [])
    )
    calories_remaining = max(0, daily_calorie_target - calories_consumed)

    system_prompt = (
        "You are a meal intelligence agent for NutriNudge, an Indian food health app. "
        "Analyze today's meals for nutritional gaps specific to Indian eating patterns. "
        "Suggest what the user should eat NEXT, naming specific Indian dishes. "
        "Be practical — suggest from the nearby outlets if any are healthy. "
        "Respond ONLY in JSON with keys: "
        "nutritional_gaps (list of strings like 'low protein', 'no fibre today'), "
        "next_meal_suggestion (string — specific dish + where to get it), "
        "avoid_today (string — one specific thing to avoid), "
        "daily_score (int 1-10)"
    )

    outlets_summary = [
        {"name": o["name"], "menu": o.get("inferred_menu", "unknown"), "dist": o.get("distance_meters", 999)}
        for o in nearby_outlets[:6]
    ]

    user_message = (
        f"Health condition: {health_condition}\n"
        f"Calories consumed today: {calories_consumed:.0f} kcal / target {daily_calorie_target:.0f} kcal\n"
        f"Calories remaining: {calories_remaining:.0f} kcal\n\n"
        f"Today's meals:\n{json.dumps(todays_meals, indent=2, default=str)}\n\n"
        f"Nearby outlets:\n{json.dumps(outlets_summary, indent=2)}"
    )

    try:
        result = await grok_json(system_prompt, user_message, model=MINI_MODEL, max_tokens=350)
        result["calories_consumed"] = round(calories_consumed)
        result["calories_remaining"] = round(calories_remaining)
        return result
    except Exception:
        return {
            "nutritional_gaps": ["unable to analyze"],
            "next_meal_suggestion": "Have dal, roti, and a vegetable sabzi.",
            "avoid_today": "Avoid fried snacks and sweets.",
            "daily_score": 5,
            "calories_consumed": round(calories_consumed),
            "calories_remaining": round(calories_remaining),
        }
