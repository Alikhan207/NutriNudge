"""
NutriNudge — Pattern Detector.

Detects craving windows from visit history using:
1. Hour-of-day frequency histograms per outlet type
2. Day-of-week patterns
3. Streak detection (same outlet N days in a row)

Returns whether RIGHT NOW is inside a predicted craving window,
plus a list of upcoming windows the nudge scheduler can use.
"""

from collections import defaultdict
from datetime import datetime, timezone


def _parse_dt(dt_str: str) -> datetime | None:
    if not dt_str:
        return None
    try:
        return datetime.fromisoformat(dt_str.replace("Z", "+00:00"))
    except ValueError:
        return None


def analyze_patterns(visit_history: list[dict]) -> dict:
    """
    Returns:
        craving_windows: list of {day_name, hour_range, outlet_type, confidence}
        high_risk_outlets: list of {name, visit_count, last_seen, avg_hour}
        behavioral_insight: plain-text sentence
        streak_outlets: outlets visited ≥3 days in a row
    """
    if len(visit_history) < 3:
        return {
            "craving_windows": [],
            "high_risk_outlets": [],
            "behavioral_insight": "Not enough visit data yet — keep using the app.",
            "streak_outlets": [],
        }

    # Build: hour histogram, day histogram, outlet counters
    hour_by_type: dict[str, list[int]] = defaultdict(list)
    day_by_type: dict[str, list[int]] = defaultdict(list)
    outlet_visits: dict[str, list[datetime]] = defaultdict(list)
    outlet_hours: dict[str, list[int]] = defaultdict(list)

    for v in visit_history:
        dt = _parse_dt(v.get("visited_at", ""))
        if not dt:
            continue
        otype = v.get("outlet_type", "unknown")
        oname = v.get("outlet_name", "unknown")
        hour_by_type[otype].append(dt.hour)
        day_by_type[otype].append(dt.weekday())
        outlet_visits[oname].append(dt)
        outlet_hours[oname].append(dt.hour)

    DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

    # Craving windows: outlet types with ≥2 visits in the same 2-hour band
    craving_windows = []
    for otype, hours in hour_by_type.items():
        if len(hours) < 2:
            continue
        # Find peak 2-hour window
        band_counts: dict[int, int] = defaultdict(int)
        for h in hours:
            band = (h // 2) * 2  # round down to even hour
            band_counts[band] += 1
        peak_band, peak_count = max(band_counts.items(), key=lambda x: x[1])
        if peak_count >= 2:
            confidence = min(peak_count / len(hours), 1.0)
            # Most common day
            days = day_by_type.get(otype, [])
            if days:
                peak_day = max(set(days), key=days.count)
                day_name = DAY_NAMES[peak_day]
            else:
                day_name = "weekday"
            craving_windows.append({
                "day_name": day_name,
                "hour_range": f"{peak_band:02d}:00–{peak_band+2:02d}:00",
                "outlet_type": otype,
                "confidence": round(confidence, 2),
                "peak_hour": peak_band,
            })

    # High-risk outlets: visited ≥2 times
    high_risk_outlets = []
    for oname, dts in outlet_visits.items():
        if len(dts) >= 2:
            avg_hour = int(sum(d.hour for d in dts) / len(dts))
            high_risk_outlets.append({
                "name": oname,
                "visit_count": len(dts),
                "last_seen": max(dts).isoformat(),
                "avg_hour": avg_hour,
                "avg_time": f"{avg_hour:02d}:00",
            })

    high_risk_outlets.sort(key=lambda x: x["visit_count"], reverse=True)

    # Streak detection: outlet visited on ≥3 consecutive days
    streak_outlets = []
    for oname, dts in outlet_visits.items():
        dates = sorted(set(d.date() for d in dts))
        if len(dates) < 3:
            continue
        max_streak = 1
        current_streak = 1
        for i in range(1, len(dates)):
            if (dates[i] - dates[i - 1]).days == 1:
                current_streak += 1
                max_streak = max(max_streak, current_streak)
            else:
                current_streak = 1
        if max_streak >= 3:
            streak_outlets.append({"name": oname, "streak_days": max_streak})

    # Behavioral insight
    if high_risk_outlets:
        top = high_risk_outlets[0]
        insight = (
            f"You visit {top['name']} most often (~{top['avg_time']} average), "
            f"{top['visit_count']} times recently."
        )
    elif craving_windows:
        cw = craving_windows[0]
        insight = (
            f"You tend to visit {cw['outlet_type']} spots around {cw['hour_range']} on {cw['day_name']}s."
        )
    else:
        insight = "Your eating patterns are varied — no strong craving windows detected yet."

    return {
        "craving_windows": craving_windows,
        "high_risk_outlets": high_risk_outlets[:5],
        "behavioral_insight": insight,
        "streak_outlets": streak_outlets,
    }


def is_craving_window_active(
    patterns: dict,
    now: datetime | None = None,
    window_minutes: int = 30,
) -> tuple[bool, str | None]:
    """
    Returns (True, outlet_type) if current time is within window_minutes
    of a predicted craving window peak.
    """
    if now is None:
        now = datetime.now(timezone.utc)

    for cw in patterns.get("craving_windows", []):
        peak_hour = cw.get("peak_hour", -1)
        if peak_hour < 0:
            continue
        minutes_from_peak = abs(now.hour * 60 + now.minute - peak_hour * 60)
        if minutes_from_peak <= window_minutes:
            return True, cw["outlet_type"]

    return False, None
