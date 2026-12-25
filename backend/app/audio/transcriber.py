"""Local Speech-to-Text service powered by faster-whisper when installed."""
from __future__ import annotations

from typing import Any, Dict

try:
    from faster_whisper import WhisperModel  # type: ignore
    HAS_FASTER_WHISPER = True
except ImportError:
    WhisperModel = None
    HAS_FASTER_WHISPER = False

_MODEL_CACHE = None


def whisper_status() -> Dict[str, Any]:
    return {
        "installed": HAS_FASTER_WHISPER,
        "model": "base" if HAS_FASTER_WHISPER else None,
        "note": "faster-whisper ready for local audio transcription"
        if HAS_FASTER_WHISPER
        else "faster-whisper not installed; run 'pip install faster-whisper' inside backend/.venv when ready for live audio files.",
    }


def transcribe_audio_file(file_path: str, language: str = "en") -> Dict[str, Any]:
    if not HAS_FASTER_WHISPER:
        return {
            "ok": False,
            "error": "faster-whisper is not installed in backend/.venv. Use manual transcript mode or install faster-whisper.",
        }
    global _MODEL_CACHE
    if _MODEL_CACHE is None:
        _MODEL_CACHE = WhisperModel("base", device="cpu", compute_type="int8")
    segments, info = _MODEL_CACHE.transcribe(file_path, language=language, beam_size=3)
    text = " ".join(seg.text.strip() for seg in segments).strip()
    return {"ok": True, "text": text, "language": getattr(info, "language", language)}
