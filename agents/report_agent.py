"""
NutriNudge — Report Agent (Grok-3).

Uses the full Grok-3 model for deep reasoning on weekly behavior.
"""

import json
from agents.grok_client import grok_text, FULL_MODEL


async def generate_weekly_report(
    week_meal_logs: list,
    week_outlet_visits: list,
    week_nudges: list,
    behavior_patterns: dict,
    health_condition: str,
    name: str,
    ml_summary: dict | None = None,
) -> str:
    """
    Call Grok-3 to write a weekly food behavior report.
    Returns plain text (not JSON).
    """

    system_prompt = (
        "You are writing a weekly food behavior report for an Indian user of NutriNudge. "
        "Write like a brutally honest but caring friend — not a doctor, not an app. "
        "Reference SPECIFIC patterns you see in their data (outlet names, times, dishes). "
        "Keep total under 180 words. "
        "End with exactly 3 numbered micro-goals for next week. "
        "Write in flowing paragraphs, no bullet points."
    )

    ml_str = json.dumps(ml_summary or {}, indent=2, default=str)

    user_message = (
        f"User: {name} | Condition: {health_condition}\n\n"
        f"Meal logs this week:\n{json.dumps(week_meal_logs, indent=2, default=str)}\n\n"
        f"Outlet visits:\n{json.dumps(week_outlet_visits, indent=2, default=str)}\n\n"
        f"Nudges sent/accepted:\n{json.dumps(week_nudges, indent=2, default=str)}\n\n"
        f"ML behavior patterns:\n{json.dumps(behavior_patterns, indent=2, default=str)}\n\n"
        f"ML model summary:\n{ml_str}"
    )

    try:
        return await grok_text(system_prompt, user_message, model=FULL_MODEL, max_tokens=450)
    except Exception:
        return (
            f"Hi {name}! We couldn't generate your full report this week — "
            "but keep logging your meals and we'll have better insights next Sunday."
        )
