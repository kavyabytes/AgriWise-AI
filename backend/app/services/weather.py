import os
from datetime import datetime, timezone
import httpx

GEOCODE_URL = os.getenv("OPEN_METEO_GEOCODE", "https://geocoding-api.open-meteo.com/v1")
WEATHER_URL = os.getenv("OPEN_METEO_BASE", "https://api.open-meteo.com/v1")

async def search_location(query: str):
    async with httpx.AsyncClient(timeout=10) as client:
        r = await client.get(f"{GEOCODE_URL}/search", params={"name": query, "count": 8, "language": "en", "format": "json"})
        r.raise_for_status()
        results = r.json().get("results", [])
    return [{"name": x["name"], "admin1": x.get("admin1"), "country": x.get("country"),
             "latitude": x["latitude"], "longitude": x["longitude"]} for x in results]

async def get_weather(latitude: float, longitude: float):
    params = {
        "latitude": latitude, "longitude": longitude,
        "current": "temperature_2m,relative_humidity_2m,rain",
        "timezone": "auto"
    }
    async with httpx.AsyncClient(timeout=10) as client:
        r = await client.get(f"{WEATHER_URL}/forecast", params=params)
        r.raise_for_status()
        data = r.json()
    current = data.get("current")
    if not current:
        raise RuntimeError("Open-Meteo did not return current weather")
    return {
        "temperature": current.get("temperature_2m"),
        "humidity": current.get("relative_humidity_2m"),
        "rainfall": current.get("rain"),
        "source": "Open-Meteo live forecast",
        "updated_at": current.get("time") or datetime.now(timezone.utc).isoformat(),
        "coordinates": {"latitude": latitude, "longitude": longitude}
    }

