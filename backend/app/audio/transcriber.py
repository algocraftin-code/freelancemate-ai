"""Local Speech-to-Text service powered by faster-whisper."""
from __future__ import annotations

import os
import tempfile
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
        "model": "tiny" if HAS_FASTER_WHISPER else None,
        "note": "faster-whisper ready for local microphone & audio transcription"
        if HAS_FASTER_WHISPER
        else "faster-whisper not installed; run 'pip install faster-whisper' inside backend/.venv.",
    }


def _get_model():
    global _MODEL_CACHE
    if _MODEL_CACHE is None:
        # 'tiny' is lightweight (~75MB) and fast on Mac M1 8GB RAM
        _MODEL_CACHE = WhisperModel("tiny", device="cpu", compute_type="int8")
    return _MODEL_CACHE


def transcribe_audio_file(file_path: str, language: str = "en") -> Dict[str, Any]:
    if not HAS_FASTER_WHISPER:
        return {
            "ok": False,
            "error": "faster-whisper is not installed in backend/.venv.",
        }
    model = _get_model()
    segments, info = model.transcribe(file_path, language=language, beam_size=1, vad_filter=True)
    text = " ".join(seg.text.strip() for seg in segments).strip()
    return {"ok": True, "text": text, "language": getattr(info, "language", language)}


def transcribe_audio_bytes(data: bytes, suffix: str = ".webm", language: str = "en") -> Dict[str, Any]:
    if not data:
        return {"ok": False, "error": "Empty audio payload."}
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(data)
        tmp_path = tmp.name
    try:
        return transcribe_audio_file(tmp_path, language=language)
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass
