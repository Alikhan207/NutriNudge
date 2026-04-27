"""
NutriNudge — Grok (xAI) client.

Drop-in replacement for the Anthropic client.
Uses the OpenAI-compatible xAI endpoint.
- grok-3-mini  → nudges + meal analysis (fast, more free calls)
- grok-3       → weekly reports (deep reasoning)
"""

import json
import os
import httpx

XAI_BASE = "https://api.x.ai/v1/chat/completions"
GROQ_BASE = "https://api.groq.com/openai/v1/chat/completions"
MINI_MODEL = "grok-3-mini"
FULL_MODEL = "grok-3"


def _get_config() -> tuple[str, str, dict]:
    key = os.environ.get("XAI_API_KEY", "")
    if not key:
        raise RuntimeError("XAI_API_KEY not set in environment")
    
    is_groq = key.startswith("gsk_")
    base_url = GROQ_BASE if is_groq else XAI_BASE
    
    headers = {
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }
    
    return base_url, is_groq, headers


async def grok_json(
    system: str,
    user: str,
    model: str = MINI_MODEL,
    max_tokens: int = 600,
) -> dict:
    """
    Call Grok (or Groq) and parse a JSON response.
    """
    base_url, is_groq, headers = _get_config()
    
    if is_groq:
        model = "llama-3.3-70b-versatile"

    payload = {
        "model": model,
        "max_tokens": max_tokens,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
    }

    async with httpx.AsyncClient(timeout=40) as client:
        resp = await client.post(base_url, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()

    raw: str = data["choices"][0]["message"]["content"].strip()

    if raw.startswith("```"):
        lines = raw.split("\n")
        raw = "\n".join(lines[1:]) if len(lines) > 1 else raw[3:]
    if raw.endswith("```"):
        raw = raw[:-3].strip()

    return json.loads(raw)


async def grok_text(
    system: str,
    user: str,
    model: str = FULL_MODEL,
    max_tokens: int = 600,
) -> str:
    """
    Call Grok (or Groq) and return plain text response.
    """
    base_url, is_groq, headers = _get_config()
    
    if is_groq:
        model = "llama-3.3-70b-versatile"

    payload = {
        "model": model,
        "max_tokens": max_tokens,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
    }

    async with httpx.AsyncClient(timeout=40) as client:
        resp = await client.post(base_url, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()

    return data["choices"][0]["message"]["content"].strip()
