"""Local macOS 'say' Text-to-Speech service with natural voice selection (approval-gated)."""
from __future__ import annotations

import shutil
import subprocess
from typing import Any, Dict, List

PREFERRED_VOICES: List[Dict[str, str]] = [
    {"name": "Rishi", "lang": "en_IN", "label": "Rishi (Indian English)"},
    {"name": "Samantha", "lang": "en_US", "label": "Samantha (US English)"},
    {"name": "Daniel", "lang": "en_GB", "label": "Daniel (UK English)"},
    {"name": "Lekha", "lang": "hi_IN", "label": "Lekha (Hindi)"},
]


def list_available_voices() -> List[Dict[str, str]]:
    return PREFERRED_VOICES


def speak_with_macos_say(
    text: str,
    approved: bool = False,
    dry_run: bool = False,
    voice: str = "Rishi",
    rate: int = 175,
) -> Dict[str, Any]:
    if not approved:
        return {"ok": False, "error": "Explicit user approval is required before speaking."}
    clean = str(text or "").strip()
    if not clean:
        return {"ok": False, "error": "Speech text cannot be empty."}
    say_bin = shutil.which("say")
    allowed = {v["name"] for v in PREFERRED_VOICES}
    chosen_voice = voice if voice in allowed else "Rishi"
    safe_rate = max(120, min(240, int(rate or 175)))
    if say_bin and not dry_run:
        subprocess.Popen([say_bin, "-v", chosen_voice, "-r", str(safe_rate), clean[:1200]])
        return {"ok": True, "spoken": True, "engine": f"macOS say ({chosen_voice})"}
    return {"ok": True, "spoken": False, "engine": "browser_fallback", "voice": chosen_voice}
