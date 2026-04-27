"""
NutriNudge — ML Feature Engineer.

Converts raw visit/meal logs into a feature vector for the risk model.
All features are numeric or one-hot encoded — no strings passed to sklearn.
"""

from datetime import datetime, timezone
from typing import Any


# Time-of-day buckets (one-hot)
TIME_BUCKETS = ["early_morning", "morning", "midday", "afternoon", "evening", "night"]

def _time_bucket(hour: int) -> str:
    if hour < 6:
        return "early_morning"
    if hour < 10:
        return "morning"
    if hour < 13:
        return "midday"
    if hour < 17:
        return "afternoon"
    if hour < 21:
        return "evening"
    return "night"


def _one_hot(value: str, categories: list[str]) -> list[int]:
    return [1 if value == c else 0 for c in categories]


DAY_NAMES = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
OUTLET_TYPES = ["fast_food", "restaurant", "cafe", "street_vendor", "food_court", "convenience", "bakery", "unknown"]
MENU_TYPES = ["fried_snack", "juice_bar", "south_indian", "fast_food", "pizza", "biryani",
              "street_chaat", "north_indian", "healthy", "cafe", "sweets", "unknown"]


def extract_features(
    outlet: dict,
    health_condition: str,
    visit_history: list[dict],
    last_meal_calories: float,
    weather_code: int,
    now: datetime | None = None,
) -> list[float]:
    """
    Returns a flat feature vector of 40 floats for the risk classifier.

    Features:
    - Time bucket (6 one-hot)
    - Day of week (7 one-hot)
    - Outlet type (8 one-hot)
    - Inferred menu type (12 one-hot)
    - Distance normalised (1)
    - Last meal calories normalised (1)
    - Weather code bucket (1)
    - Visit frequency to this outlet in last 7 days (1)
    - Consecutive same-outlet visits (1)
    - Hours since last meal (1)
    - Health condition severity (1): diabetic=3, hypertension=2, pcod=2, healthy=0
    """
    if now is None:
        now = datetime.now(timezone.utc)

    hour = now.hour
    dow = now.weekday()  # 0=Monday

    bucket = _time_bucket(hour)
    time_features = _one_hot(bucket, TIME_BUCKETS)
    day_features = [1 if dow == i else 0 for i in range(7)]

    outlet_type = outlet.get("type", "unknown")
    menu_type = outlet.get("inferred_menu", "unknown")
    outlet_features = _one_hot(outlet_type, OUTLET_TYPES)
    menu_features = _one_hot(menu_type, MENU_TYPES)

    # Distance: normalise to 0-1 over 500m range
    dist_norm = min(outlet.get("distance_meters", 500) / 500.0, 1.0)

    # Calories: normalise to 0-1 over 1500 kcal
    cal_norm = min(last_meal_calories / 1500.0, 1.0)

    # Weather bucket: rain/cloudy → craving for comfort food
    # Open-Meteo WMO codes: 0=clear, 1-49=clouds/fog, 50-69=drizzle, 70-79=snow, 80+=rain
    if weather_code >= 80:
        weather_bucket = 1.0  # heavy rain → high craving
    elif weather_code >= 50:
        weather_bucket = 0.7  # drizzle
    elif weather_code >= 1:
        weather_bucket = 0.4  # cloudy
    else:
        weather_bucket = 0.0  # clear

    # Visit frequency to this outlet in last 7 days
    outlet_name = outlet.get("name", "").lower()
    recent_visits = sum(
        1 for v in visit_history
        if v.get("outlet_name", "").lower() == outlet_name
    )
    visit_freq = min(recent_visits / 7.0, 1.0)

    # Consecutive same-outlet visits
    sorted_visits = sorted(visit_history, key=lambda v: v.get("visited_at", ""), reverse=True)
    consecutive = 0
    for v in sorted_visits:
        if v.get("outlet_name", "").lower() == outlet_name:
            consecutive += 1
        else:
            break
    consecutive_norm = min(consecutive / 5.0, 1.0)

    # Hours since last meal
    hours_since = 4.0  # default
    if visit_history:
        last_visit_str = sorted_visits[0].get("visited_at", "")
        try:
            last_dt = datetime.fromisoformat(last_visit_str.replace("Z", "+00:00"))
            diff = (now - last_dt).total_seconds() / 3600
            hours_since = min(diff, 12.0)
        except Exception:
            pass
    hours_norm = hours_since / 12.0

    # Health condition severity
    severity_map = {"diabetic": 1.0, "hypertension": 0.67, "pcod": 0.67, "healthy": 0.0}
    severity = severity_map.get(health_condition.lower(), 0.33)

    feature_vector = (
        time_features        # 6
        + day_features       # 7
        + outlet_features    # 8
        + menu_features      # 12
        + [dist_norm, cal_norm, weather_bucket, visit_freq, consecutive_norm, hours_norm, severity]  # 7
    )
    # Total: 40 features
    return [float(x) for x in feature_vector]
