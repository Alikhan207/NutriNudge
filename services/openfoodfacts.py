"""
NutriNudge — Open Food Facts nutrition lookup (free, no key)
and hardcoded Indian food calorie estimates.
"""

import httpx

OFF_SEARCH_URL = "https://world.openfoodfacts.org/cgi/search.pl"

# ── Indian food calorie database ────────────────────────────────────────
INDIAN_FOODS: dict[str, dict] = {
    "samosa": {"calories": 262, "protein": 4, "carbs": 28, "fat": 15},
    "dal": {"calories": 180, "protein": 9, "carbs": 30, "fat": 3},
    "roti": {"calories": 120, "protein": 4, "carbs": 24, "fat": 2},
    "rice": {"calories": 206, "protein": 4, "carbs": 45, "fat": 0.5},
    "butter chicken": {"calories": 490, "protein": 28, "carbs": 12, "fat": 38},
    "paneer": {"calories": 265, "protein": 18, "carbs": 3, "fat": 20},
    "chai": {"calories": 80, "protein": 2, "carbs": 14, "fat": 2},
    "paratha": {"calories": 300, "protein": 7, "carbs": 42, "fat": 12},
    "idli": {"calories": 58, "protein": 2, "carbs": 12, "fat": 0.3},
    "dosa": {"calories": 168, "protein": 4, "carbs": 30, "fat": 4},
}

DEFAULT_ESTIMATE = {"calories": 200, "protein": 6, "carbs": 30, "fat": 7}


async def search_food(query: str) -> list[dict]:
    """Search Open Food Facts for nutrition info."""
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(
                OFF_SEARCH_URL,
                params={
                    "search_terms": query,
                    "search_simple": 1,
                    "action": "process",
                    "json": 1,
                    "page_size": 5,
                    "fields": "product_name,nutriments,categories_tags",
                },
            )
            resp.raise_for_status()
            data = resp.json()
    except Exception:
        return []

    results: list[dict] = []
    for product in data.get("products", []):
        n = product.get("nutriments", {})
        cals = n.get("energy-kcal_100g")
        if cals is None:
            continue
        results.append(
            {
                "name": product.get("product_name", "Unknown"),
                "calories_per_100g": float(cals),
                "protein_per_100g": float(n.get("proteins_100g", 0)),
                "carbs_per_100g": float(n.get("carbohydrates_100g", 0)),
                "fat_per_100g": float(n.get("fat_100g", 0)),
            }
        )
    return results


def estimate_indian_food_calories(food_name: str) -> dict:
    """Return calorie estimate for common Indian foods (hardcoded)."""
    key = food_name.strip().lower()
    return INDIAN_FOODS.get(key, DEFAULT_ESTIMATE.copy())
