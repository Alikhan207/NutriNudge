"""
NutriNudge — Weather service (Open-Meteo, free, no API key).
"""

import httpx

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"

WMO_DESCRIPTIONS = {
    0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast",
    45: "foggy", 48: "depositing rime fog",
    51: "light drizzle", 53: "moderate drizzle", 55: "dense drizzle",
    61: "slight rain", 63: "moderate rain", 65: "heavy rain",
    71: "slight snow", 73: "moderate snow", 75: "heavy snow",
    80: "slight rain showers", 81: "moderate rain showers", 82: "violent rain showers",
    95: "thunderstorm", 96: "thunderstorm with slight hail", 99: "thunderstorm with heavy hail",
}


async def get_weather_context(lat: float, lon: float) -> dict:
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(
                OPEN_METEO_URL,
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "current": "temperature_2m,weather_code,relative_humidity_2m",
                    "timezone": "auto",
                },
            )
            resp.raise_for_status()
            data = resp.json()

        current = data.get("current", {})
        code = current.get("weather_code", 0)
        temp = current.get("temperature_2m", 28)
        humidity = current.get("relative_humidity_2m", 60)
        description = WMO_DESCRIPTIONS.get(code, "unknown conditions")

        return {
            "weather_code": code,
            "weather_description": description,
            "temperature_c": temp,
            "humidity_pct": humidity,
        }
    except Exception:
        return {
            "weather_code": 0,
            "weather_description": "clear",
            "temperature_c": 28,
            "humidity_pct": 60,
        }
