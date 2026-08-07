"""Thin Twilio wrapper for SMS + Voice IVR emergency calls.

If TWILIO_FROM_NUMBER is not set (trial account not fully provisioned yet),
we run in MOCK mode: nothing is actually sent, everything is logged and the
API responses are returned as-if successful with `"mock": true`.

The goal: the whole safety flow (OTP → panic → shadow SMS/IVR) works end-to-end
in demo, and the moment the From number is set in .env it switches to real
sending without any code change."""
from __future__ import annotations

import logging
import os
from typing import Optional
from urllib.parse import quote_plus

logger = logging.getLogger("ringlife.twilio")

_ACCOUNT_SID = os.environ.get("TWILIO_ACCOUNT_SID", "")
_AUTH_TOKEN  = os.environ.get("TWILIO_AUTH_TOKEN", "")
_API_KEY_SID = os.environ.get("TWILIO_API_KEY_SID", "")
_API_KEY_SEC = os.environ.get("TWILIO_API_KEY_SECRET", "")
_FROM_NUMBER = os.environ.get("TWILIO_FROM_NUMBER", "").strip()


def is_configured() -> bool:
    """We can send real messages only when the trial FROM number is set."""
    return bool(_ACCOUNT_SID and (_AUTH_TOKEN or (_API_KEY_SID and _API_KEY_SEC)) and _FROM_NUMBER)


def _client():
    """Create a Twilio REST client. Trial accounts must use Account SID + Auth Token;
    API Key auth is preferred for paid accounts only."""
    from twilio.rest import Client
    # Auth-token path first — works on trial and paid accounts alike
    if _ACCOUNT_SID and _AUTH_TOKEN:
        return Client(_ACCOUNT_SID, _AUTH_TOKEN)
    if _API_KEY_SID and _API_KEY_SEC and _ACCOUNT_SID:
        return Client(_API_KEY_SID, _API_KEY_SEC, _ACCOUNT_SID)
    raise RuntimeError("Twilio credentials not configured")


def _normalize_number(num: str) -> Optional[str]:
    """Best-effort E.164 normalization: strip spaces/dashes, add +91 default for 10-digit."""
    if not num:
        return None
    n = "".join(ch for ch in num if ch.isdigit() or ch == "+")
    if not n:
        return None
    if n.startswith("+"):
        return n
    if len(n) == 10:               # assume India for 10-digit legacy numbers
        return "+91" + n
    if len(n) == 12 and n.startswith("91"):
        return "+" + n
    return "+" + n


def send_sms(to: str, body: str) -> dict:
    """Send a plain SMS. Returns {ok, sid?, mock?, error?}."""
    to_norm = _normalize_number(to)
    if not to_norm:
        return {"ok": False, "error": "invalid_number"}

    if not is_configured():
        logger.info("[MOCK-SMS] to=%s body=%r", to_norm, body[:160])
        return {"ok": True, "mock": True, "to": to_norm}

    try:
        msg = _client().messages.create(from_=_FROM_NUMBER, to=to_norm, body=body[:1500])
        logger.info("SMS sent sid=%s to=%s", msg.sid, to_norm)
        return {"ok": True, "sid": msg.sid, "to": to_norm}
    except Exception as e:
        logger.warning("SMS FAILED to=%s err=%s", to_norm, e)
        return {"ok": False, "error": str(e), "to": to_norm}


def place_ivr_call(to: str, message: str, loop: int = 2) -> dict:
    """Place an outbound voice call that reads `message` aloud (TwiML <Say>).
    The message repeats `loop` times so a startled recipient catches it.
    Returns {ok, sid?, mock?, error?}."""
    to_norm = _normalize_number(to)
    if not to_norm:
        return {"ok": False, "error": "invalid_number"}

    # Trial accounts reject custom voice/language on <Say>. Keep TwiML minimal
    # so both trial and paid accounts speak the message. Upgrade will just work.
    twiml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        f'<Response>'
        f'  <Pause length="1"/>'
        f'  <Say loop="{max(1, min(loop, 5))}">{_xml_escape(message)}</Say>'
        f'  <Pause length="1"/>'
        f'  <Say>If you can help, please respond immediately. This message will now end.</Say>'
        f'</Response>'
    )

    if not is_configured():
        logger.info("[MOCK-CALL] to=%s twiml=%s", to_norm, twiml[:200])
        return {"ok": True, "mock": True, "to": to_norm}

    try:
        call = _client().calls.create(from_=_FROM_NUMBER, to=to_norm, twiml=twiml)
        logger.info("IVR call placed sid=%s to=%s", call.sid, to_norm)
        return {"ok": True, "sid": call.sid, "to": to_norm}
    except Exception as e:
        logger.warning("IVR CALL FAILED to=%s err=%s", to_norm, e)
        return {"ok": False, "error": str(e), "to": to_norm}


def _xml_escape(s: str) -> str:
    return (s.replace("&", "&amp;")
             .replace("<", "&lt;")
             .replace(">", "&gt;")
             .replace('"', "&quot;")
             .replace("'", "&apos;"))


def maps_link(lat: Optional[float], lng: Optional[float]) -> str:
    if lat is None or lng is None:
        return ""
    return f"https://maps.google.com/?q={lat},{lng}"
