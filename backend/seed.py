"""Seed released_ring_ids with numeric RL-NNNNNN IDs if empty."""
from __future__ import annotations

import logging
import random

from db import db, utcnow

logger = logging.getLogger(__name__)


def _random_ring() -> str:
    return f"RL-{random.randint(100000, 999999)}"


async def seed():
    count = await db.released_ring_ids.count_documents({})
    if count >= 25:
        return
    now = utcnow().isoformat()
    ids = set()
    # A few known demo IDs (still numeric, easy to remember for QA)
    for demo in ("RL-100001", "RL-100002", "RL-100003", "RL-100004", "RL-100005"):
        ids.add(demo)
    while len(ids) < 25:
        ids.add(_random_ring())

    docs = []
    for rid in ids:
        if await db.released_ring_ids.find_one({"ring_id": rid}, {"_id": 0}):
            continue
        docs.append(
            {
                "ring_id": rid,
                "status": "NEW",
                "released_at": now,
                "bound_user_id": None,
            }
        )
    if docs:
        await db.released_ring_ids.insert_many(docs)
        logger.info("Seeded %d ring ids", len(docs))
