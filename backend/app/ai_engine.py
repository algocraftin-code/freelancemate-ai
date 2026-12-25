"""AI Engine: connects to local Ollama when available, otherwise uses a smart local assistant."""
from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional, Tuple


DEFAULT_OLLAMA_URL = "http://localhost:11434"
DEFAULT_OLLAMA_MODEL = "llama3.2"


def check_ollama(base_url: str = DEFAULT_OLLAMA_URL, model: str = DEFAULT_OLLAMA_MODEL) -> Dict[str, Any]:
    url = base_url.rstrip("/") + "/api/tags"
    try:
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=1.5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            models = [m.get("name", "") for m in data.get("models", []) if m.get("name")]
            return {
                "connected": True,
                "url": base_url,
                "model": model if model in models or not models else models[0],
                "available_models": models,
                "engine_label": "Ollama (Local)",
            }
    except Exception as exc:
        return {
            "connected": False,
            "url": base_url,
            "model": model,
            "available_models": [],
            "engine_label": "Local Smart Fallback",
            "reason": str(exc)[:180],
        }


def _call_ollama_chat(
    messages: List[Dict[str, str]],
    base_url: str = DEFAULT_OLLAMA_URL,
    model: str = DEFAULT_OLLAMA_MODEL,
    timeout: int = 25,
) -> Optional[str]:
    url = base_url.rstrip("/") + "/api/chat"
    payload = json.dumps({"model": model, "messages": messages, "stream": False}).encode("utf-8")
    try:
        req = urllib.request.Request(
            url,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            content = data.get("message", {}).get("content", "").strip()
            return content or None
    except Exception:
        return None


def _extract_keywords(text: str) -> List[str]:
    lower = text.lower()
    hits = []
    vocab = [
        ("razorpay", "Razorpay payment gateway integration"),
        ("stripe", "Stripe payment integration"),
        ("fastapi", "FastAPI backend development"),
        ("django", "Django backend setup"),
        ("react", "React frontend UI"),
        ("next", "Next.js web application"),
        ("dashboard", "admin/analytics dashboard"),
        ("api", "REST API integration"),
        ("auth", "authentication & authorization"),
        ("login", "user login & session flow"),
        ("database", "database schema & queries"),
        ("sqlite", "SQLite local database"),
        ("postgres", "PostgreSQL database setup"),
        ("deploy", "cloud deployment & CI"),
        ("seo", "SEO optimization"),
        ("mobile", "responsive mobile layout"),
        ("notification", "notifications & alerts"),
        ("whatsapp", "WhatsApp integration"),
        ("webhook", "webhook handling"),
        ("report", "reporting & export"),
    ]
    for k, label in vocab:
        if k in lower:
            hits.append(label)
    return hits


def analyze_meeting_utterance(
    utterance: str,
    recent_transcript: List[Dict[str, Any]],
    ollama_url: str = DEFAULT_OLLAMA_URL,
    ollama_model: str = DEFAULT_OLLAMA_MODEL,
) -> Dict[str, Any]:
    """Generate private Hindi explanation, editable English reply, and candidate notes."""
    history_text = "\n".join(
        f"{m.get('speaker', 'Client')}: {m.get('text', '')}" for m in recent_transcript[-8:]
    )
    prompt = (
        "You are a live freelancing meeting copilot helping an Indian freelancer.\n"
        "Respond strictly as JSON with keys: hindi_explanation, suggested_reply, action_item.\n"
        "hindi_explanation: Clear private explanation in natural Hindi (Devanagari) explaining what the client means, any risk or scope implication.\n"
        "suggested_reply: Polite, crisp, confident English reply ready for freelancer approval.\n"
        "action_item: One short concrete note/next step in English.\n\n"
        f"Recent transcript:\n{history_text}\n\nLatest client message:\n{utterance}"
    )
    raw = _call_ollama_chat(
        [{"role": "user", "content": prompt}],
        base_url=ollama_url,
        model=ollama_model,
    )
    if raw:
        try:
            m = re.search(r"\{.*\}", raw, re.DOTALL)
            parsed = json.loads(m.group(0) if m else raw)
            if parsed.get("hindi_explanation") and parsed.get("suggested_reply"):
                return {
                    "hindi_explanation": str(parsed["hindi_explanation"]).strip(),
                    "suggested_reply": str(parsed["suggested_reply"]).strip(),
                    "action_item": str(parsed.get("action_item") or "").strip(),
                    "engine": f"Ollama ({ollama_model})",
                }
        except Exception:
            pass

    lower = utterance.lower()
    days_match = re.search(r"(\d+)\s*(day|days|week|weeks|din)", lower)
    budget_match = re.search(r"(₹|rs\.?|inr|\$|usd)\s*([\d,]+)", lower)
    keywords = _extract_keywords(utterance)

    hindi_parts = []
    reply_parts = []
    action_item = ""

    if days_match:
        qty = days_match.group(1)
        unit = days_match.group(2)
        hi_unit = "सप्ताह" if "week" in unit else "दिनों"
        hindi_parts.append(f"क्लाइंट {qty} {hi_unit} में प्रोजेक्ट डिलीवरी की उम्मीद कर रहे हैं।")
        action_item = f"Confirm realistic timeline ({qty} {unit} tentative)"
        reply_parts.append(f"I'll review the scope against your {qty}-{unit.rstrip('s')} target timeline and confirm milestones.")
    if budget_match:
        cur = budget_match.group(1).upper()
        amt = budget_match.group(2)
        hindi_parts.append(f"उन्होंने {cur} {amt} के आसपास बजट का ज़िक्र किया है—कमिट करने से पहले स्कोप कन्फर्म करें।")
        if not action_item:
            action_item = f"Validate budget ({cur} {amt}) vs scope"
        reply_parts.append(f"Thanks for sharing the budget range of {cur} {amt}. I'll map the deliverables clearly to fit it.")
    if "razorpay" in lower or "stripe" in lower or "payment" in lower:
        gw = "Razorpay" if "razorpay" in lower else ("Stripe" if "stripe" in lower else "payment gateway")
        hindi_parts.append(f"साथ ही {gw} इंटीग्रेशन भी चाहिए। इसका मतलब टेस्ट मोड, वेबहुक और सिक्योर वेरिफिकेशन दोनों स्कोप में जोड़ने होंगे।")
        action_item = action_item or f"Include {gw} checkout + webhook verification in proposal"
        reply_parts.append(
            f"Yes, I can handle {gw} integration including checkout, webhook verification, and test-mode validation."
        )
    if any(w in lower for w in ("discount", "less", "lower", "cheap", "kam")):
        hindi_parts.append("क्लाइंट कीमत कम करने की कोशिश कर रहे हैं। डिस्काउंट देने से पहले डिलीवरेबल्स कम करें या फेज़-1 का ऑप्शन दें।")
        action_item = action_item or "Offer phased MVP option instead of flat discount"
        reply_parts.append(
            "To stay within a tighter budget without cutting quality, we can split this into a Phase 1 MVP and add extras in Phase 2."
        )
    if any(w in lower for w in ("price", "cost", "budget", "quote", "rate", "kitna")):
        hindi_parts.append("क्लाइंट प्राइसिंग या कोटेशन जानना चाहते हैं। मीटिंग में जल्दबाज़ी में फिक्स रेट देने के बजाय रिक्वायरमेंट लिखकर एस्टिमेट भेजें।")
        action_item = action_item or "Send detailed cost estimate and proposal after call"
        reply_parts.append(
            "I'll prepare a clean task-wise estimate and share the proposal right after our call once I confirm the exact scope."
        )
    if keywords and not any(k in lower for k in ("razorpay", "stripe")):
        hindi_parts.append(f"क्लाइंट इन चीज़ों की बात कर रहे हैं: {', '.join(keywords[:3])}।")
        action_item = action_item or f"Document requirement: {keywords[0]}"

    if not hindi_parts:
        hindi_parts.append(
            "क्लाइंट ने अपनी रिक्वायरमेंट शेयर की है। सहमति देने से पहले डिलीवरेबल्स, डेडलाइन और रिवीज़न लिमिट स्पष्ट रूप से पूछ लें।"
        )
    if not reply_parts:
        reply_parts.append(
            "Thanks for the details! Could you share any specific references, API docs, or priority requirements so I can lock the exact scope and timeline?"
        )
    if not action_item:
        action_item = f"Clarify scope: {utterance[:65].strip()}"

    return {
        "hindi_explanation": " ".join(hindi_parts),
        "suggested_reply": " ".join(reply_parts),
        "action_item": action_item,
        "engine": "Local Smart Assistant",
    }


def generate_chat_reply(
    user_message: str,
    mode: str = "General",
    history: Optional[List[Dict[str, str]]] = None,
    context_summary: str = "",
    ollama_url: str = DEFAULT_OLLAMA_URL,
    ollama_model: str = DEFAULT_OLLAMA_MODEL,
) -> Tuple[str, str]:
    sys_prompt = (
        f"You are FreelanceMate AI, a sharp, concise freelancing assistant operating in '{mode}' mode. "
        "Help with client communication, proposals, pricing estimates, meeting notes, and software engineering. "
        "Keep answers practical, structured, and easy to copy."
    )
    msgs: List[Dict[str, str]] = [{"role": "system", "content": sys_prompt}]
    if context_summary:
        msgs.append({"role": "system", "content": f"Workspace context:\n{context_summary}"})
    for h in (history or [])[-8:]:
        if h.get("role") in ("user", "assistant"):
            msgs.append({"role": h["role"], "content": h.get("content", "")})
    msgs.append({"role": "user", "content": user_message})

    out = _call_ollama_chat(msgs, base_url=ollama_url, model=ollama_model)
    if out:
        return out, f"Ollama ({ollama_model})"

    lower = user_message.lower()
    if mode == "Proposal" or "proposal" in lower:
        kws = _extract_keywords(user_message)
        bullets = "\n".join(f"- {k.capitalize()}" for k in (kws or ["Discovery & technical scoping", "Core implementation & QA", "Deployment & handover docs"]))
        return (
            f"### Draft Proposal Outline\n\n"
            f"**Objective**\nDeliver a reliable, production-ready solution aligned with your request: _{user_message[:140]}_\n\n"
            f"**Proposed Scope**\n{bullets}\n\n"
            f"**Timeline & Milestones**\n"
            f"- **Week 1:** Architecture, setup, and core build\n"
            f"- **Week 2:** Integrations, testing, and review fixes\n"
            f"- **Final Handover:** Deployment + walkthrough\n\n"
            f"**Suggested Payment Terms**\n- 50% upfront kickoff\n- 50% upon approved delivery\n\n"
            f"_Tip: Open the **Proposals** module to attach this draft to a client and export as PDF._",
            "Local Smart Assistant",
        )
    if mode == "Meeting Notes" or "summar" in lower:
        extra = f"\n\n**Latest Workspace Notes:**\n{context_summary}" if context_summary else ""
        return (
            f"### Meeting Summary Template\n\n"
            f"**Key Discussion Points**\n"
            f"- Reviewed project goals and priority features\n"
            f"- Checked tentative deadline and third-party integrations\n"
            f"- Aligned on sharing a formal estimate before kickoff\n\n"
            f"**Action Items**\n"
            f"- [ ] Confirm API docs and access credentials\n"
            f"- [ ] Share task-wise estimate and proposal draft\n"
            f"- [ ] Agree on payment milestones & revision limit{extra}",
            "Local Smart Assistant",
        )
    if mode == "Technical" or any(w in lower for w in ("code", "bug", "error", "api", "fastapi", "python", "sql")):
        return (
            "### Technical Guidance\n\n"
            "Here's a clean checklist to approach this safely:\n\n"
            "1. **Reproduce with minimal input** — log the exact payload, headers, and stack trace.\n"
            "2. **Validate boundaries** — check types, auth tokens, and null/empty states before business logic.\n"
            "3. **Isolate side effects** — wrap database writes in transactions and verify webhook signatures.\n\n"
            "```python\n"
            "def safe_handler(payload: dict) -> dict:\n"
            "    if not payload.get('id'):\n"
            "        raise ValueError('Missing required field: id')\n"
            "    return {'ok': True, 'id': payload['id']}\n"
            "```\n\n"
            "_Paste your exact snippet in the **Technical Assistant** module for Explain/Debug/Docs mode._",
            "Local Smart Assistant",
        )
    if "reply" in lower or "client" in lower:
        return (
            "### Ready-to-Send Client Reply\n\n"
            "> Hi! Thanks for sharing the details. I've reviewed your requirements and would be happy to help with this. "
            "Could you confirm the target launch date and any API/design references you already have? "
            "Once confirmed, I'll send over a clear timeline, milestone breakdown, and fixed proposal.\n\n"
            "Want me to adjust the tone (more formal, shorter, or including a price range)?",
            "Local Smart Assistant",
        )
    if "estimate" in lower or "hour" in lower or "cost" in lower:
        return (
            "### Quick Ballpark Estimate Guide\n\n"
            "- **Discovery & Setup:** 4–6 hrs\n"
            "- **Core Backend / API:** 12–20 hrs\n"
            "- **Frontend / UI Polish:** 10–16 hrs\n"
            "- **Testing & Deployment:** 4–8 hrs\n"
            "- **Recommended Buffer:** +20% for revisions & edge cases\n\n"
            "_Use the **Estimator** module to build an editable task table and send it straight into a Proposal._",
            "Local Smart Assistant",
        )

    return (
        f"Got it! Here's how I'd move forward with **{user_message[:80]}**:\n\n"
        "- **Step 1:** Clarify scope, deadline, and must-have features with the client.\n"
        "- **Step 2:** Break work into milestones with a 20% contingency buffer.\n"
        "- **Step 3:** Send a clean, editable proposal before starting development.\n\n"
        "You can switch modes at the top (`Proposal`, `Technical`, `Meeting Notes`) or click a quick action on the right for focused help.\n\n"
        "_Running in Local Smart Assistant mode (connect Ollama in Settings for full LLM responses)._",
        "Local Smart Assistant",
    )


def generate_estimate_breakdown(
    requirements: str,
    hourly_rate: float = 1500.0,
    ollama_url: str = DEFAULT_OLLAMA_URL,
    ollama_model: str = DEFAULT_OLLAMA_MODEL,
) -> Dict[str, Any]:
    prompt = (
        "Break down these freelance project requirements into 5-8 concrete tasks.\n"
        "Return strict JSON: {\"items\": [{\"task_name\": str, \"category\": str, \"hours\": number}], \"risks\": [str]}.\n"
        f"Requirements:\n{requirements}"
    )
    raw = _call_ollama_chat([{"role": "user", "content": prompt}], base_url=ollama_url, model=ollama_model)
    if raw:
        try:
            m = re.search(r"\{.*\}", raw, re.DOTALL)
            parsed = json.loads(m.group(0) if m else raw)
            if isinstance(parsed.get("items"), list) and parsed["items"]:
                items = [
                    {
                        "task_name": str(i.get("task_name", "Task")),
                        "category": str(i.get("category", "Development")),
                        "hours": max(1.0, float(i.get("hours", 4))),
                        "rate": float(hourly_rate),
                    }
                    for i in parsed["items"][:12]
                ]
                return {
                    "items": items,
                    "risks": [str(r) for r in (parsed.get("risks") or [])][:6],
                    "engine": f"Ollama ({ollama_model})",
                }
        except Exception:
            pass

    lower = requirements.lower()
    items = [
        {"task_name": "Discovery, scoping & architecture", "category": "Planning", "hours": 4, "rate": hourly_rate},
    ]
    risks = ["Scope creep if revision count is not capped in the proposal."]

    if any(w in lower for w in ("ui", "frontend", "react", "next", "dashboard", "design", "page")):
        items.append({"task_name": "Responsive UI layout & components", "category": "Frontend", "hours": 14, "rate": hourly_rate})
    if any(w in lower for w in ("api", "backend", "fastapi", "django", "node", "server")):
        items.append({"task_name": "Backend REST API & validation", "category": "Backend", "hours": 16, "rate": hourly_rate})
    else:
        items.append({"task_name": "Core feature development", "category": "Development", "hours": 12, "rate": hourly_rate})
    if any(w in lower for w in ("database", "sql", "postgres", "mongo", "schema")):
        items.append({"task_name": "Database schema & migrations", "category": "Database", "hours": 6, "rate": hourly_rate})
    if any(w in lower for w in ("auth", "login", "jwt", "role", "oauth")):
        items.append({"task_name": "Authentication & role permissions", "category": "Security", "hours": 6, "rate": hourly_rate})
    if any(w in lower for w in ("razorpay", "stripe", "payment", "checkout", "invoice")):
        items.append({"task_name": "Payment gateway, webhooks & test flow", "category": "Integration", "hours": 8, "rate": hourly_rate})
        risks.append("Payment gateway KYC/live keys and webhook delays depend on client credentials.")
    if any(w in lower for w in ("7 day", "urgent", "asap", "fast", "week")):
        risks.append("Aggressive delivery timeline — add a priority surcharge or reduce Phase 1 scope.")
    items.extend([
        {"task_name": "QA testing & bug fixing", "category": "Testing", "hours": 6, "rate": hourly_rate},
        {"task_name": "Deployment, docs & handover", "category": "DevOps", "hours": 4, "rate": hourly_rate},
    ])
    if len(risks) == 1:
        risks.append("Third-party API documentation or access delays can shift the delivery date.")

    return {"items": items, "risks": risks, "engine": "Local Smart Assistant"}


def generate_proposal_draft(
    title: str,
    requirements: str,
    client_name: str = "Client",
    amount: float = 0,
    ollama_url: str = DEFAULT_OLLAMA_URL,
    ollama_model: str = DEFAULT_OLLAMA_MODEL,
) -> Dict[str, Any]:
    prompt = (
        "Draft a freelance proposal strictly as JSON with keys: scope, deliverables, timeline, payment_terms.\n"
        f"Title: {title}\nClient: {client_name}\nRequirements:\n{requirements}\nAmount: {amount}"
    )
    raw = _call_ollama_chat([{"role": "user", "content": prompt}], base_url=ollama_url, model=ollama_model)
    if raw:
        try:
            m = re.search(r"\{.*\}", raw, re.DOTALL)
            parsed = json.loads(m.group(0) if m else raw)
            if parsed.get("scope"):
                return {
                    "scope": str(parsed.get("scope", "")).strip(),
                    "deliverables": str(parsed.get("deliverables", "")).strip(),
                    "timeline": str(parsed.get("timeline", "")).strip(),
                    "payment_terms": str(parsed.get("payment_terms", "50% upfront, 50% on delivery")).strip(),
                    "engine": f"Ollama ({ollama_model})",
                }
        except Exception:
            pass

    kws = _extract_keywords(requirements or title)
    scope_lines = [
        f"Design and build **{title}** tailored for {client_name}.",
        "Key technical scope:",
    ]
    for k in (kws or ["Core application setup & architecture", "Primary workflow implementation", "Testing & deployment"]):
        scope_lines.append(f"- {k.capitalize()}")
    deliverables = "\n".join([
        "1. Complete source code with clean structure",
        "2. Tested API / UI build matching agreed scope",
        "3. Setup & handover documentation",
        "4. Two rounds of minor revisions after staging demo",
    ])
    timeline = (
        "Phase 1 (Days 1–2): Setup, schema & API architecture\n"
        "Phase 2 (Days 3–5): Core features & integrations\n"
        "Phase 3 (Days 6–7): QA testing, fixes & deployment"
        if any(w in (requirements or "").lower() for w in ("7 day", "week", "urgent"))
        else "Week 1: Discovery, architecture & core setup\nWeek 2: Feature implementation & integrations\nWeek 3: Testing, revisions & launch handover"
    )
    return {
        "scope": "\n".join(scope_lines),
        "deliverables": deliverables,
        "timeline": timeline,
        "payment_terms": "50% upfront to start kickoff, 50% upon approved staging delivery before final production transfer.",
        "engine": "Local Smart Assistant",
    }


def analyze_technical_input(
    mode: str,
    language: str,
    input_code: str,
    ollama_url: str = DEFAULT_OLLAMA_URL,
    ollama_model: str = DEFAULT_OLLAMA_MODEL,
) -> Tuple[str, str]:
    prompt = (
        f"You are a senior software engineer. Task mode: {mode}. Language: {language}.\n"
        "Provide a clear, practical response with markdown sections and code blocks where helpful. "
        "Do NOT assume you modified any local files.\n\n"
        f"Input:\n```{language}\n{input_code}\n```"
    )
    out = _call_ollama_chat([{"role": "user", "content": prompt}], base_url=ollama_url, model=ollama_model)
    if out:
        return out, f"Ollama ({ollama_model})"

    lines = [ln for ln in input_code.splitlines() if ln.strip()]
    line_count = len(lines)
    has_try = "try" in input_code or "catch" in input_code or "except" in input_code
    has_async = "async " in input_code or "await " in input_code
    has_todo = "TODO" in input_code or "FIXME" in input_code

    if mode == "Explain":
        notes = [f"- **Length:** {line_count} non-empty lines of `{language}`."]
        if has_async:
            notes.append("- **Concurrency:** Uses async/await patterns for non-blocking I/O.")
        if has_try:
            notes.append("- **Error handling:** Includes explicit exception handling blocks.")
        else:
            notes.append("- **Observation:** No explicit `try/except` or `try/catch` block detected.")
        notes.append("- **Flow:** Reads inputs, performs core logic, and returns or emits output.")
        return (
            "### Code Explanation\n\n"
            + "\n".join(notes)
            + "\n\n**Summary**\nThis snippet implements a focused unit of logic. Review external input validation, error logging, and return contracts before wiring it into production.\n\n"
            "_Note: AI never auto-modifies your local files._",
            "Local Smart Assistant",
        )
    if mode == "Debug":
        checks = [
            "- [ ] Check for `None` / `null` / missing keys on external payloads before indexing.",
            "- [ ] Verify HTTP/DB timeouts and proper exception logging (avoid silent failures).",
        ]
        if not has_try:
            checks.append("- [ ] Wrap I/O or network calls in structured error handling.")
        if has_todo:
            checks.append("- [ ] Resolve existing `TODO` / `FIXME` markers before shipping.")
        return (
            "### Debugging Checklist & Suggestions\n\n"
            + "\n".join(checks)
            + "\n\n**Suggested Safe Pattern**\n"
            f"```{language}\n"
            "# Validate inputs explicitly before running core logic\n"
            "# Log full error context server-side, return clean message to client\n"
            "```\n\n"
            "_Connect Ollama in Settings for deep line-by-line bug tracing._",
            "Local Smart Assistant",
        )
    if mode == "Documentation":
        return (
            "### Generated Documentation Template\n\n"
            f"**Module / Snippet (`{language}`)**\n"
            f"Handles core logic across {line_count} lines.\n\n"
            "**Inputs**\n- Describe required parameters, types, and validation rules.\n\n"
            "**Outputs**\n- Document success shape and HTTP/error status codes.\n\n"
            "**Usage Example**\n"
            f"```{language}\n// Call function with validated inputs\n```",
            "Local Smart Assistant",
        )
    return (
        "### Suggested Refactoring Plan\n\n"
        "1. **Split responsibilities** — separate input validation, business logic, and persistence.\n"
        "2. **Extract constants** — replace magic numbers/strings with named config values.\n"
        "3. **Add unit tests** — cover happy path, empty inputs, and failure branches.\n\n"
        "_Review changes carefully and apply manually to your codebase._",
        "Local Smart Assistant",
    )
