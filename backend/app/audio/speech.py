"""Local macOS 'say' Text-to-Speech service (requires explicit user approval)."""
from __future__ import annotations

import shutil
import subprocess
from typing import Any, Dict


def speak_with_macos_say(text: str, approved: bool = False, dry_run: bool = False) -> Dict[str, Any]:
    if not approved:
        return {"ok": False, "error": "Explicit user approval is required before speaking."}
    clean = str(text or "").strip()
    if not clean:
        return {"ok": False, "error": "Speech text cannot be empty."}
    say_bin = shutil.which("say")
    if say_bin and not dry_run:
        subprocess.Popen([say_bin, clean[:1200]])
        return {"ok": True, "spoken": True, "engine": "macOS say"}
    return {"ok": True, "spoken": False, "engine": "browser_fallback"}
