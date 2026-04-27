"""
NutriNudge — Overpass API service (v2, enriched).

Fetches nearby food outlets with 15+ OSM tags:
cuisine, diet:*, opening_hours, description, phone, website.
Also includes a Nominatim reverse-geocode for neighbourhood context.
"""

import math
import httpx
from datetime import datetime, timezone

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
NOMINATIM_URL = "https://nominatim.openstreetmap.org/reverse"

# ── Indian cuisine → health risk knowledge base ──────────────────────────────
CUISINE_RISK: dict[str, dict[str, str]] = {
    "diabetic": {
        "burger": "high", "pizza": "high", "fried_chicken": "high",
        "indian": "medium", "south_indian": "medium", "street_food": "high",
        "sandwich": "medium", "juice": "medium", "chinese": "medium",
        "biryani": "medium", "cafe": "low", "salad": "low",
        "fruit": "low", "juice_bar": "medium", "chaat": "high",
        "samosa": "high", "paratha": "high", "dosa": "medium",
        "idli": "low", "oats": "low", "smoothie": "medium",
    },
    "hypertension": {
        "burger": "high", "pizza": "high", "fried_chicken": "high",
        "indian": "medium", "street_food": "high", "chaat": "high",
        "chinese": "medium", "cafe": "low", "salad": "low",
        "fruit": "low", "biryani": "medium", "samosa": "high",
    },
    "pcod": {
        "burger": "high", "pizza": "high", "fried_chicken": "high",
        "street_food": "high", "chaat": "high", "chinese": "medium",
        "indian": "medium", "cafe": "low", "salad": "low",
        "fruit": "low", "smoothie": "medium", "oats": "low",
    },
    "healthy": {},
}

AMENITY_RISK: dict[str, dict[str, str]] = {
    "diabetic": {
        "fast_food": "high", "street_vendor": "high",
        "convenience": "high", "restaurant": "medium",
        "food_court": "medium", "cafe": "low",
    },
    "hypertension": {
        "fast_food": "high", "street_vendor": "high",
        "restaurant": "medium", "food_court": "medium",
        "convenience": "medium", "cafe": "low",
    },
    "pcod": {
        "fast_food": "high", "convenience": "high",
        "street_vendor": "medium", "food_court": "medium",
        "restaurant": "medium", "cafe": "low",
    },
    "healthy": {},
}

# Menu inference from outlet name keywords (Indian context)
NAME_KEYWORDS: list[tuple[list[str], str]] = [
    (["samosa", "kachori", "mirchi"], "fried_snack"),
    (["juice", "shakes", "fresh"], "juice_bar"),
    (["dosa", "idli", "vada", "udupi"], "south_indian"),
    (["burger", "mcdonalds", "kfc", "subway", "wrap"], "fast_food"),
    (["pizza", "dominos", "pizza hut"], "pizza"),
    (["biryani", "dum"], "biryani"),
    (["chaat", "pani puri", "bhel", "pav bhaji"], "street_chaat"),
    (["paratha", "chole"], "north_indian"),
    (["smoothie", "salad", "bowl", "fit", "health"], "healthy"),
    (["cafe", "coffee", "starbucks", "chai"], "cafe"),
    (["sweet", "mithai", "halwa", "gulab"], "sweets"),
]


def _haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6_371_000
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _infer_menu_type(name: str, cuisine_tag: str) -> str:
    """Infer food type from name keywords + OSM cuisine tag."""
    if cuisine_tag and cuisine_tag not in ("", "unknown"):
        return cuisine_tag.split(";")[0].strip().lower()
    name_lower = name.lower()
    for keywords, food_type in NAME_KEYWORDS:
        if any(k in name_lower for k in keywords):
            return food_type
    return "unknown"


def _is_open_now(opening_hours: str) -> bool | None:
    """Very basic open-hours check. Returns None if unparseable."""
    if not opening_hours or opening_hours == "unknown":
        return None
    oh = opening_hours.lower()
    if "24/7" in oh:
        return True
    # If it just says "open", trust it
    if oh in ("open", "yes"):
        return True
    return None  # complex schedule — don't guess


def score_outlet_risk(outlet: dict, health_condition: str) -> str:
    """
    Return 'high', 'medium', or 'low' risk.
    Checks cuisine first, then amenity type.
    """
    condition = health_condition.lower()
    if condition not in AMENITY_RISK or condition == "healthy":
        return "low"

    cuisine = outlet.get("inferred_menu", "unknown")
    cuisine_risks = CUISINE_RISK.get(condition, {})
    if cuisine in cuisine_risks:
        return cuisine_risks[cuisine]

    amenity = outlet.get("type", "unknown")
    amenity_risks = AMENITY_RISK.get(condition, {})
    return amenity_risks.get(amenity, "low")


async def get_neighbourhood(lat: float, lon: float) -> str:
    """Reverse-geocode via Nominatim → return neighbourhood name."""
    try:
        async with httpx.AsyncClient(
            timeout=10,
            headers={"User-Agent": "NutriNudge/2.0 (nutrinudge@example.com)"},
        ) as client:
            resp = await client.get(
                NOMINATIM_URL,
                params={"lat": lat, "lon": lon, "format": "json", "zoom": 16},
            )
            resp.raise_for_status()
            data = resp.json()
            addr = data.get("address", {})
            return (
                addr.get("neighbourhood")
                or addr.get("suburb")
                or addr.get("city_district")
                or addr.get("city")
                or "your area"
            )
    except Exception:
        return "your area"


async def get_nearby_outlets(
    lat: float, lon: float, radius_meters: int = 500
) -> list[dict]:
    """
    Query Overpass for food-related nodes within radius_meters.
    Returns enriched outlet dicts with 15+ fields.
    """
    query = f"""
[out:json][timeout:30];
(
  node["amenity"="restaurant"](around:{radius_meters},{lat},{lon});
  node["amenity"="fast_food"](around:{radius_meters},{lat},{lon});
  node["amenity"="cafe"](around:{radius_meters},{lat},{lon});
  node["amenity"="food_court"](around:{radius_meters},{lat},{lon});
  node["shop"="convenience"](around:{radius_meters},{lat},{lon});
  node["amenity"="street_vendor"](around:{radius_meters},{lat},{lon});
  node["shop"="bakery"](around:{radius_meters},{lat},{lon});
  node["shop"="supermarket"](around:{radius_meters},{lat},{lon});
);
out body;
"""

    try:
        async with httpx.AsyncClient(timeout=35) as client:
            resp = await client.post(OVERPASS_URL, data={"data": query})
            resp.raise_for_status()
            data = resp.json()
    except Exception:
        return []

    outlets: list[dict] = []
    for el in data.get("elements", []):
        tags = el.get("tags", {})
        o_lat = el.get("lat", 0.0)
        o_lon = el.get("lon", 0.0)
        name = tags.get("name", "Unnamed Stall")
        amenity = tags.get("amenity") or tags.get("shop", "unknown")
        cuisine_tag = tags.get("cuisine", "")
        inferred_menu = _infer_menu_type(name, cuisine_tag)
        opening_hours = tags.get("opening_hours", "unknown")

        outlet = {
            "osm_id": el.get("id"),
            "name": name,
            "lat": o_lat,
            "lon": o_lon,
            "type": amenity,
            "distance_meters": round(_haversine(lat, lon, o_lat, o_lon), 1),
            # Enriched fields
            "cuisine": cuisine_tag or "unknown",
            "inferred_menu": inferred_menu,
            "opening_hours": opening_hours,
            "is_open": _is_open_now(opening_hours),
            "phone": tags.get("phone") or tags.get("contact:phone", ""),
            "website": tags.get("website") or tags.get("contact:website", ""),
            "description": tags.get("description", ""),
            "diet_vegetarian": tags.get("diet:vegetarian", "unknown"),
            "diet_vegan": tags.get("diet:vegan", "unknown"),
            "diet_halal": tags.get("diet:halal", "unknown"),
            "takeaway": tags.get("takeaway", "unknown"),
            "outdoor_seating": tags.get("outdoor_seating", "unknown"),
            "wheelchair": tags.get("wheelchair", "unknown"),
        }
        outlets.append(outlet)

    outlets.sort(key=lambda o: o["distance_meters"])
    return outlets
