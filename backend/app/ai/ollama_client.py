"""Ollama local AI client with clear offline error reporting."""
import httpx
from app.config import OLLAMA_MODEL, OLLAMA_URL

FREELANCER_PROFILE = """
Freelancer Profile:
- Role: Python Backend & Full-Stack Freelancer
- Core Stack: Python, FastAPI, SQLAlchemy, SQLite/PostgreSQL, Next.js, TypeScript, Razorpay/Webhooks
- Rules: Keep AI outputs editable; require user approval before sending or committing to price/deadlines.
- Identity: Clearly disclose AI assistant identity; never impersonate the freelancer.
""".strip()


async def check_ollama_status() -> dict:
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            resp = await client.get(f"{OLLAMA_URL.rstrip('/')}/api/tags")
            resp.raise_for_status()
            models = [m.get("name", "") for m in resp.json().get("models", [])]
            return {
                "connected": True,
                "url": OLLAMA_URL,
                "model": OLLAMA_MODEL,
                "model_available": OLLAMA_MODEL in models,
                "available_models": models,
            }
    except Exception as exc:
        return {
            "connected": False,
            "url": OLLAMA_URL,
            "model": OLLAMA_MODEL,
            "error": f"Ollama unreachable at {OLLAMA_URL}: {exc}",
        }


async def chat_with_ollama(message: str, mode: str = "General") -> dict:
    messages = [
        {"role": "system", "content": f"{FREELANCER_PROFILE}\nMode: {mode}"},
        {"role": "user", "content": message},
    ]
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{OLLAMA_URL.rstrip('/')}/api/chat",
                json={"model": OLLAMA_MODEL, "messages": messages, "stream": False},
            )
            resp.raise_for_status()
            data = resp.json()
            return {
                "ok": True,
                "reply": data.get("message", {}).get("content", "").strip(),
                "model": OLLAMA_MODEL,
            }
    except httpx.HTTPStatusError as exc:
        return {
            "ok": False,
            "error": f"Ollama model '{OLLAMA_MODEL}' error ({exc.response.status_code}). Run: ollama pull {OLLAMA_MODEL}",
        }
    except Exception as exc:
        return {
            "ok": False,
            "error": f"Ollama is offline at {OLLAMA_URL}. Start Ollama and run 'ollama pull {OLLAMA_MODEL}'. ({exc})",
        }
