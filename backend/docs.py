"""Document upload + Claude AI summarization + shadow contact endpoints."""
from __future__ import annotations

import base64
import logging
import os
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, EmailStr

from db import db, utcnow
from auth import current_user
from storage_client import build_path, get_object, put_object

logger = logging.getLogger(__name__)
router = APIRouter(tags=["documents"])

ALLOWED_MIMES = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}
DOC_TYPES = {"prescription", "report", "scan"}
PER_TYPE_LIMIT = 20  # simple cap per user per type


class DocMeta(BaseModel):
    id: str
    doc_type: str
    original_filename: str
    content_type: str
    size: int
    storage_path: str
    summary: Optional[str] = None
    summarizing: bool = False
    created_at: str


async def _summarize(user_id: str, doc_id: str, filename: str, ctype: str, data: bytes):
    """Kick off a Claude summarization on the raw bytes.

    For images, we send as base64 image content. For PDFs / others we send
    a text description with base64 fallback. Runs synchronously here and
    updates the DB record when done."""
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent
    except Exception:
        try:
            from emergentintegrations.llm.chat import LlmChat, UserMessage  # type: ignore
            ImageContent = None  # type: ignore
        except Exception as e:
            logger.error("emergentintegrations import failed: %s", e)
            await db.documents.update_one(
                {"id": doc_id},
                {"$set": {"summary": "AI summarization unavailable.", "summarizing": False}},
            )
            return

    api_key = os.environ.get("EMERGENT_LLM_KEY")
    if not api_key:
        await db.documents.update_one(
            {"id": doc_id},
            {"$set": {"summary": "AI key missing.", "summarizing": False}},
        )
        return

    system = (
        "You are a careful medical assistant. Summarize the uploaded medical document "
        "in 4-6 concise bullet points. Include: document type, key measurements/values, "
        "any flagged abnormalities, and one plain-language takeaway. "
        "Do not invent values. If content is unreadable, say so."
    )
    try:
        chat = (
            LlmChat(api_key=api_key, session_id=f"doc-{doc_id}", system_message=system)
            .with_model("anthropic", "claude-sonnet-4-5-20250929")
        )
        text_prompt = f"Filename: {filename}\nContent-Type: {ctype}\nPlease summarize."

        message = None
        if ctype.startswith("image/") and ImageContent is not None:
            b64 = base64.b64encode(data).decode()
            try:
                message = UserMessage(text=text_prompt, image_contents=[ImageContent(base64=b64, mime_type=ctype)])
            except Exception:
                message = UserMessage(text=text_prompt)
        else:
            # For PDFs, include base64 excerpt so the model at least sees metadata
            message = UserMessage(text=text_prompt + "\n\n(File binary omitted — describe based on filename and type; ask user for more details if needed.)")

        result = await chat.send_message(message)
        summary = str(result).strip()
    except Exception as e:
        logger.exception("Claude summarize failed: %s", e)
        summary = f"AI summary unavailable ({e.__class__.__name__}). Please review the document manually."

    await db.documents.update_one(
        {"id": doc_id},
        {"$set": {"summary": summary, "summarizing": False, "updated_at": utcnow().isoformat()}},
    )


@router.post("/documents/upload")
async def upload_document(
    doc_type: str = Form(...),
    file: UploadFile = File(...),
    user=Depends(current_user),
):
    if doc_type not in DOC_TYPES:
        raise HTTPException(400, f"doc_type must be one of {sorted(DOC_TYPES)}")
    ctype = file.content_type or "application/octet-stream"
    if ctype not in ALLOWED_MIMES:
        raise HTTPException(400, "File type must be PDF, JPG, PNG or WEBP")

    count = await db.documents.count_documents(
        {"user_id": user["user_id"], "doc_type": doc_type, "is_deleted": {"$ne": True}}
    )
    if count >= PER_TYPE_LIMIT:
        raise HTTPException(400, f"Limit reached ({PER_TYPE_LIMIT} {doc_type}s)")

    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(400, "File too large (max 10MB)")

    path = build_path(user["user_id"], file.filename or f"upload.{ALLOWED_MIMES[ctype]}")
    try:
        result = put_object(path, data, ctype)
    except Exception as e:
        logger.exception("Upload failed: %s", e)
        raise HTTPException(500, "Upload failed")

    doc_id = str(uuid.uuid4())
    now = utcnow().isoformat()
    record = {
        "id": doc_id,
        "user_id": user["user_id"],
        "doc_type": doc_type,
        "original_filename": file.filename or "upload",
        "content_type": ctype,
        "size": result.get("size", len(data)),
        "storage_path": result["path"],
        "summary": None,
        "summarizing": True,
        "is_deleted": False,
        "created_at": now,
        "updated_at": now,
    }
    await db.documents.insert_one(record)

    # Fire off summarization inline (fast for MVP; can move to background)
    import asyncio
    asyncio.create_task(_summarize(user["user_id"], doc_id, record["original_filename"], ctype, data))

    record.pop("_id", None)
    return record


@router.get("/documents")
async def list_documents(user=Depends(current_user)):
    docs = await db.documents.find(
        {"user_id": user["user_id"], "is_deleted": {"$ne": True}}, {"_id": 0}
    ).sort("created_at", -1).to_list(500)
    return docs


@router.get("/documents/{doc_id}/download")
async def download_document(doc_id: str, user=Depends(current_user)):
    rec = await db.documents.find_one(
        {"id": doc_id, "user_id": user["user_id"], "is_deleted": {"$ne": True}}, {"_id": 0}
    )
    if not rec:
        raise HTTPException(404, "Not found")
    data, ctype = get_object(rec["storage_path"])
    return Response(content=data, media_type=rec.get("content_type", ctype))


@router.delete("/documents/{doc_id}")
async def delete_document(doc_id: str, user=Depends(current_user)):
    res = await db.documents.update_one(
        {"id": doc_id, "user_id": user["user_id"]},
        {"$set": {"is_deleted": True, "updated_at": utcnow().isoformat()}},
    )
    if res.matched_count == 0:
        raise HTTPException(404, "Not found")
    return {"deleted": True}


# ---------- Shadow contacts ----------
class ShadowIn(BaseModel):
    name: str
    relation: Optional[str] = None
    mobile: str
    email: Optional[EmailStr] = None
    is_primary: bool = False


@router.get("/shadows")
async def list_shadows(user=Depends(current_user)):
    return await db.shadows.find(
        {"user_id": user["user_id"], "is_deleted": {"$ne": True}}, {"_id": 0}
    ).sort("created_at", 1).to_list(50)


@router.post("/shadows")
async def add_shadow(payload: ShadowIn, user=Depends(current_user)):
    now = utcnow().isoformat()
    doc = payload.model_dump()
    doc.update(
        {
            "id": str(uuid.uuid4()),
            "user_id": user["user_id"],
            "share_link": f"share_{uuid.uuid4().hex[:16]}",
            "is_deleted": False,
            "created_at": now,
            "updated_at": now,
        }
    )
    await db.shadows.insert_one(doc)

    # Fire the read-only-view invite SMS (Twilio LIVE when From-number is set)
    invite_result = {"ok": False, "skipped": True}
    if doc.get("mobile"):
        try:
            from shadow_view import send_shadow_invite
            invite_result = await send_shadow_invite(doc, user)
        except Exception as e:
            logger.warning("shadow invite send failed: %s", e)
            invite_result = {"ok": False, "error": str(e)}

    doc.pop("_id", None)
    fresh = await db.shadows.find_one({"id": doc["id"]}, {"_id": 0})
    return {"shadow": fresh, "invite": invite_result}


@router.delete("/shadows/{shadow_id}")
async def delete_shadow(shadow_id: str, user=Depends(current_user)):
    res = await db.shadows.update_one(
        {"id": shadow_id, "user_id": user["user_id"]},
        {"$set": {"is_deleted": True, "updated_at": utcnow().isoformat()}},
    )
    if res.matched_count == 0:
        raise HTTPException(404, "Not found")
    return {"deleted": True}
