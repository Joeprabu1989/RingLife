"""RingLife backend entrypoint."""
from __future__ import annotations

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from db import db, close_client  # noqa: E402
from auth import router as auth_router  # noqa: E402
from rings import router as rings_router  # noqa: E402
from plans import router as plans_router  # noqa: E402
from profile import router as profile_router  # noqa: E402
from docs import router as docs_router  # noqa: E402
from vitals import router as vitals_router  # noqa: E402
from child import router as child_router  # noqa: E402
from panic import router as panic_router  # noqa: E402
from admin import router as admin_router  # noqa: E402
from ambulance import router as ambulance_router  # noqa: E402
from meds import router as meds_router  # noqa: E402
from handover import router as handover_router  # noqa: E402
from shadow_view import router as shadow_view_router  # noqa: E402
from storage_client import init_storage  # noqa: E402
from seed import seed  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("ringlife")

app = FastAPI(title="RingLife API", version="0.1.0")

api_router = APIRouter(prefix="/api")


@api_router.get("/")
async def root():
    return {"app": "ringlife", "ok": True}


@api_router.get("/health")
async def health():
    return {"ok": True}


# Mount sub-routers
api_router.include_router(auth_router)
api_router.include_router(rings_router)
api_router.include_router(plans_router)
api_router.include_router(profile_router)
api_router.include_router(docs_router)
api_router.include_router(vitals_router)
api_router.include_router(child_router)
api_router.include_router(panic_router)
api_router.include_router(admin_router)
api_router.include_router(ambulance_router)
api_router.include_router(meds_router)
api_router.include_router(handover_router)
api_router.include_router(shadow_view_router)

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)


@app.on_event("startup")
async def startup():
    logger.info("RingLife starting up…")
    try:
        init_storage()
    except Exception as e:
        logger.warning("Storage init failed: %s", e)
    try:
        await seed()
    except Exception as e:
        logger.warning("Seed failed: %s", e)


@app.on_event("shutdown")
async def shutdown():
    close_client()
