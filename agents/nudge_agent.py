"""
NutriNudge — Nudge Agent (Grok).

Generates sharp, context-aware nudges using Grok-3-mini.
Now includes ML risk score, craving window flag, and enriched outlet data.
"""

import json
from agents.grok_client import grok_json, MINI_MODEL


async def generate_nudge(
    outlet_name: str,
    outlet_type: str,
    inferred_menu: str,
    risk_level: str,
    risk_score: float,
    health_condition: str,
    distance_meters: float,
    time_hour: int,
    last_meal: str,
    weather_description: str,
    craving_window_active: bool = False,
    is_anomaly: bool = False,
    diet_vegetarian: str = "unknown",
    nearby_alternatives: list | None = None,
) -> dict:
    """
    Call Grok-3-mini to produce a nudge message + alternative suggestion.
    Returns: {nudge_message, alternative_suggestion, urgency}
    """

    system_prompt = (
        "You are NutriNudge, a food behavior coach for Indian users. "
        "Give sharp, specific, human-sounding nudges — not generic advice. "
        "You know Indian food deeply: samosa, vada pav, biryani, idli, chole bhature, etc. "
        "Never shame the user. Always suggest a SPECIFIC realistic alternative nearby. "
        "If craving window is active, acknowledge it warmly ('I knew you'd be hungry around now!'). "
        "nudge_message: max 28 words. alternative_suggestion: max 18 words. "
        "Respond ONLY in JSON with keys: nudge_message, alternative_suggestion, urgency (low/medium/high)"
    )

    alternatives_str = ""
    if nearby_alternatives:
        alts = [f"{a['name']} ({a['inferred_menu']}, {a['distance_meters']:.0f}m)" for a in nearby_alternatives[:3]]
        alternatives_str = f"\nNearby healthier alternatives: {', '.join(alts)}"

    user_message = (
        f"User is {distance_meters:.0f}m from '{outlet_name}' (type: {outlet_type}, menu: {inferred_menu}). "
        f"Health condition: {health_condition}. ML risk level: {risk_level} (score: {risk_score:.2f}). "
        f"Time: {time_hour:02d}:00. Last meal: {last_meal}. Weather: {weather_description}. "
        f"Craving window active: {craving_window_active}. Anomalous eating decision: {is_anomaly}. "
        f"Outlet vegetarian: {diet_vegetarian}.{alternatives_str}"
        "\nGenerate a nudge and suggest the best alternative."
    )

    try:
        return await grok_json(system_prompt, user_message, model=MINI_MODEL, max_tokens=250)
    except Exception:
        return {
            "nudge_message": "Better options nearby — check the map before you go in.",
            "alternative_suggestion": "Try a fruit stall or idli cart instead.",
            "urgency": "medium",
        }
