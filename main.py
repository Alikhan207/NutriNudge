"""
NutriNudge API v2 — Intelligent geo-behavioral food system.

New in v2:
- Grok (xAI) replaces Anthropic for all AI calls
- ML risk model (GradientBoosting + IsolationForest)
- Enriched Overpass with 15+ OSM tags + menu inference
- Craving window prediction
- /intel/* routes for patterns, predictions, reports

Run:
    uvicorn main:app --reload
"""

import os
from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routes.profile import router as profile_router
from routes.outlets import router as outlets_router
from routes.meals import router as meals_router
from routes.nudge import router as nudge_router
from routes.intel import router as intel_router

app = FastAPI(
    title="NutriNudge API",
    description="Intelligent geo-behavioral food system for Indian users — powered by Grok + ML",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(profile_router)
app.include_router(outlets_router)
app.include_router(meals_router)
app.include_router(nudge_router)
app.include_router(intel_router)


@app.get("/")
async def root():
    return {
        "status": "NutriNudge v2 running",
        "version": "2.0.0",
        "ai_engine": "Grok-3 (xAI)",
        "ml_model": "GradientBoosting + IsolationForest",
        "map_data": "OpenStreetMap / Overpass API",
    }


@app.get("/health")
async def health_check():
    return {"status": "ok", "version": "2.0.0"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
