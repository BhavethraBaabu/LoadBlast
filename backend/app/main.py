"""
LoadBlast backend entrypoint.

Day 1: health check + CORS so the deployed frontend can confirm the
       deployed backend is reachable.
Day 3: mounts the /tests and /ws/tests routes from app.routes.

Run locally:
    uvicorn app.main:app --reload --port 8000

Deploy: see backend/README.md for Render instructions.
"""

from __future__ import annotations

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes import router as tests_router

app = FastAPI(title="LoadBlast API", version="0.1.0")

# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------
# FRONTEND_ORIGIN should be set to your deployed Vercel URL in production,
# e.g. https://loadblast.vercel.app. Comma-separate multiple origins.
# Falls back to localhost dev ports + "*" only if nothing is configured,
# so local development isn't blocked before you've deployed anything.
_origins_env = os.getenv("FRONTEND_ORIGIN", "")
allowed_origins = [o.strip() for o in _origins_env.split(",") if o.strip()] or [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health() -> dict:
    """Day 1 stop-gate: deployed frontend calls this to confirm the
    deployed backend is reachable."""
    return {"status": "ok", "service": "loadblast-backend"}


app.include_router(tests_router)
