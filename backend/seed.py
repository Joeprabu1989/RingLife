"""Seed released_ring_ids and demo threshold defaults if empty."""
from __future__ import annotations

import logging
import string
import random

from db import db, utcnow

logger = logging.getLogger(__name__)

SEED_RINGS = [
    "RL-DEMO1", "RL-DEMO2", "RL-DEMO3", "RL-DEMO4",
    "RL-CHILD", "RL-WOMAN", "RL-AGED1",
    "RL-A1B2C", "RL-Z9Y8X", "RL-K12M3",
]


def _random_ring() -> str:
    chars = string.ascii_uppercase + string.digits
    return "RL-" + "".join(random.choice(chars) for _ in range(5))


async def seed():
    count = await db.released_ring_ids.count_documents({})
    if count >= 10:
        return
    now = utcnow().isoformat()
    all_ids = set(SEED_RINGS)
    while len(all_ids) < 20:
        all_ids.add(_random_ring())
    docs = []
    for rid in all_ids:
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
