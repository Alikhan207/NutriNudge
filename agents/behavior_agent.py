"""
NutriNudge — Behavior Agent (Grok + ML patterns).

Combines ML pattern detection output with Grok reasoning
for a rich behavioral analysis.
"""

import json
from agents.grok_client import grok_json, MINI_MODEL


async def analyze_behavior(
    visit_history: list,
    meal_logs: list,
    health_condition: str,
    ml_patterns: dict,   # output from pattern_detector.analyze_patterns()
) -> dict:
    """
    Call Grok to enrich ML pattern output with behavioral insight.
    Returns: {craving_windows, high_risk_outlets, behavioral_insight, coaching_tip}
    """

    system_prompt = (
        "You are a behavioral analyst for NutriNudge, an Indian health food app. "
        "You receive ML-detected eating patterns and raw data. "
        "Enrich the ML patterns with human-readable insights specific to Indian food culture. "
        "Be specific, warm, never preachy. "
        "Respond ONLY in JSON with keys: "
        "craving_windows (list of {day, time, outlet_type, risk, trigger_reason}), "
        "high_risk_outlets (list of {name, visit_frequency, risk_reason, swap_suggestion}), "
        "behavioral_insight (one sentence), "
        "coaching_tip (one actionable tip under 20 words)"
    )

    user_message = (
        f"Health condition: {health_condition}\n\n"
        f"ML-detected patterns:\n{json.dumps(ml_patterns, indent=2, default=str)}\n\n"
        f"Recent visit history (last 20):\n{json.dumps(visit_history[-20:], indent=2, default=str)}\n\n"
        f"Recent meal logs (last 10):\n{json.dumps(meal_logs[-10:], indent=2, default=str)}"
    )

    try:
        result = await grok_json(system_prompt, user_message, model=MINI_MODEL, max_tokens=500)
        # Merge ML patterns with Grok enrichment
        result["ml_streak_outlets"] = ml_patterns.get("streak_outlets", [])
        return result
    except Exception:
        return {
            "craving_windows": ml_patterns.get("craving_windows", []),
            "high_risk_outlets": ml_patterns.get("high_risk_outlets", []),
            "behavioral_insight": ml_patterns.get("behavioral_insight", "Analysis unavailable."),
            "coaching_tip": "Track your meals daily for better insights.",
            "ml_streak_outlets": ml_patterns.get("streak_outlets", []),
        }
