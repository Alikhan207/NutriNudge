"""
NutriNudge — Outlets routes (v2, enriched).
"""

from fastapi import APIRouter
from models.schemas import LocationRequest, OutletVisitCreate
from services.overpass import get_nearby_outlets, get_neighbourhood, score_outlet_risk
from services.supabase_client import get_client

router = APIRouter(prefix="/outlets", tags=["Outlets"])


@router.post("/nearby")
async def nearby_outlets(req: LocationRequest):
    """
    Return enriched nearby outlets with ML-ready risk scores.
    """
    outlets = await get_nearby_outlets(req.lat, req.lon, radius_meters=req.radius_meters)
    neighbourhood = await get_neighbourhood(req.lat, req.lon)

    for o in outlets:
        o["risk_level"] = score_outlet_risk(o, req.health_condition)

    return {
        "neighbourhood": neighbourhood,
        "outlet_count": len(outlets),
        "outlets": outlets,
        "radius_meters": req.radius_meters,
    }


@router.post("/visit")
async def log_visit(visit: OutletVisitCreate):
    """Log an outlet visit to Supabase."""
    sb = get_client()
    result = sb.table("outlet_visits").insert({
        "profile_id": visit.profile_id,
        "outlet_name": visit.outlet_name,
        "outlet_lat": visit.outlet_lat,
        "outlet_lon": visit.outlet_lon,
        "outlet_type": visit.outlet_type,
        "inferred_menu": visit.inferred_menu,
        "items_ordered": visit.items_ordered,
        "risk_level": visit.risk_level,
    }).execute()

    return {"status": "visit logged", "id": result.data[0]["id"] if result.data else None}


@router.get("/history/{profile_id}")
async def visit_history(profile_id: str, limit: int = 30):
    """Return recent outlet visit history."""
    sb = get_client()
    result = (
        sb.table("outlet_visits")
        .select("*")
        .eq("profile_id", profile_id)
        .order("visited_at", desc=True)
        .limit(limit)
        .execute()
    )
    return {"visits": result.data or [], "count": len(result.data or [])}
