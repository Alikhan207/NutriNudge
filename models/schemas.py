"""
NutriNudge v2 — Pydantic schemas (expanded).
"""

from pydantic import BaseModel, Field
from typing import Optional, Any


# ── Profile ──────────────────────────────────────────────────────────────────

class ProfileCreate(BaseModel):
    name: str
    age: int
    weight_kg: float
    height_cm: float
    health_condition: str = Field(
        ..., description="One of: diabetic, hypertension, pcod, healthy"
    )
    meal_times: dict = Field(
        ..., description='Keys: breakfast, lunch, dinner — values: time strings like "08:00"'
    )
    daily_calorie_target: float = 1800.0


class ProfileResponse(BaseModel):
    id: str
    created_at: str
    name: str
    age: int
    weight_kg: float
    height_cm: float
    health_condition: str
    meal_times: dict
    daily_calorie_target: Optional[float] = 1800.0


# ── Outlet visit ─────────────────────────────────────────────────────────────

class OutletVisitCreate(BaseModel):
    profile_id: str
    outlet_name: str
    outlet_lat: float
    outlet_lon: float
    outlet_type: str
    inferred_menu: str = "unknown"
    items_ordered: str = ""
    risk_level: str = "unknown"


# ── Meal log ─────────────────────────────────────────────────────────────────

class FoodItem(BaseModel):
    name: str
    calories: float = 0.0
    protein: float = 0.0
    carbs: float = 0.0
    fat: float = 0.0


class MealLogCreate(BaseModel):
    profile_id: str
    meal_type: str = Field(..., description="One of: breakfast, lunch, dinner, snack")
    food_items: list[FoodItem]
    notes: str = ""


# ── Nudge ────────────────────────────────────────────────────────────────────

class NudgeRequest(BaseModel):
    profile_id: str
    user_lat: float
    user_lon: float


class NudgeResponse(BaseModel):
    triggered: bool
    outlet_name: str
    nudge_message: str
    alternative_suggestion: str
    distance_meters: float
    risk_level: str
    risk_score: float
    urgency: str
    craving_window_active: bool
    is_anomaly: bool
    neighbourhood: str
    nearby_outlets: list[dict] = []


# ── Location / Outlets ────────────────────────────────────────────────────────

class LocationRequest(BaseModel):
    lat: float
    lon: float
    radius_meters: int = 500
    health_condition: str


# ── Intelligence ──────────────────────────────────────────────────────────────

class BehaviorRequest(BaseModel):
    profile_id: str


class MealSuggestRequest(BaseModel):
    profile_id: str
    user_lat: float
    user_lon: float


class ReportRequest(BaseModel):
    profile_id: str


class FeedbackPayload(BaseModel):
    nudge_id: str
    was_helpful: bool
    actual_risk: Optional[str] = None  # user-reported: low/medium/high
