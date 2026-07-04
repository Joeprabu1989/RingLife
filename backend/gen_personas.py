"""One-shot script: generate persona portraits with Gemini Nano Banana."""
from __future__ import annotations

import asyncio
import base64
import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).parent
load_dotenv(ROOT / ".env")

OUT_DIR = Path("/app/frontend/public/personas")
OUT_DIR.mkdir(parents=True, exist_ok=True)

PROMPTS = {
    "child.png": (
        "Warm, cheerful editorial illustration of a happy Indian child (around 8 years old) "
        "playing safely in a sunlit park, wearing a small smart ring on their finger. Soft blue and "
        "green tones, clean modern medical-tech vibe, painterly digital art, subtle bokeh, "
        "friendly and reassuring, no text or logos, 3:2 aspect ratio."
    ),
    "woman.png": (
        "Confident modern Indian professional woman in her early 30s walking in a bright city street "
        "at daytime, wearing a small smart ring on her finger, calm and empowered expression, "
        "soft blue and teal accents, clean editorial digital illustration style, painterly, "
        "no text or logos, 3:2 aspect ratio."
    ),
    "aged.png": (
        "Warm portrait of a smiling elderly Indian couple in their late 60s sitting together outdoors, "
        "the woman wearing a small smart ring on her finger, natural sunlight, calm and hopeful mood, "
        "soft green and blue palette, painterly editorial digital art, no text or logos, "
        "3:2 aspect ratio."
    ),
}


async def gen():
    from emergentintegrations.llm.chat import LlmChat, UserMessage

    api_key = os.environ["EMERGENT_LLM_KEY"]
    for name, prompt in PROMPTS.items():
        print(f"generating {name} …")
        chat = (
            LlmChat(
                api_key=api_key,
                session_id=f"persona-{name}",
                system_message="You are a professional medical-tech editorial illustrator.",
            )
            .with_model("gemini", "gemini-3.1-flash-image-preview")
            .with_params(modalities=["image", "text"])
        )
        _text, images = await chat.send_message_multimodal_response(UserMessage(text=prompt))
        if not images:
            print(f"  no image returned for {name}")
            continue
        img = images[0]
        data = base64.b64decode(img["data"])
        (OUT_DIR / name).write_bytes(data)
        print(f"  saved {OUT_DIR / name}  ({len(data)} bytes)")


if __name__ == "__main__":
    asyncio.run(gen())
