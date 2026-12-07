"""LLM provider abstraction. Model names and keys come ONLY from environment variables.

With no key configured `get_provider()` returns None and every AI feature reports
"AI disabled" — no fake output is ever produced.
"""
import json

import requests
from django.conf import settings


class ProviderError(Exception):
    pass


class BaseProvider:
    name = "base"

    def complete(self, system, user, max_tokens=1500):
        raise NotImplementedError


class AnthropicProvider(BaseProvider):
    name = "anthropic"

    def __init__(self, api_key, model):
        self.api_key, self.model = api_key, model

    def complete(self, system, user, max_tokens=1500):
        r = requests.post(
            "https://api.anthropic.com/v1/messages",
            headers={"x-api-key": self.api_key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
            json={"model": self.model, "max_tokens": max_tokens, "system": system,
                  "messages": [{"role": "user", "content": user}]},
            timeout=120,
        )
        if r.status_code != 200:
            raise ProviderError(f"Anthropic API error {r.status_code}: {r.text[:300]}")
        data = r.json()
        return "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text")


class OpenAICompatProvider(BaseProvider):
    name = "openai_compat"

    def __init__(self, base_url, api_key, model):
        self.base_url, self.api_key, self.model = base_url.rstrip("/"), api_key, model

    def complete(self, system, user, max_tokens=1500):
        r = requests.post(
            f"{self.base_url}/chat/completions",
            headers={"Authorization": f"Bearer {self.api_key}", "content-type": "application/json"},
            json={"model": self.model, "max_tokens": max_tokens,
                  "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]},
            timeout=120,
        )
        if r.status_code != 200:
            raise ProviderError(f"OpenAI-compatible API error {r.status_code}: {r.text[:300]}")
        return r.json()["choices"][0]["message"]["content"]


_OVERRIDE = {"provider": None, "active": False}


def set_provider_for_tests(provider):
    """Tests inject a stub provider here (clearly a stub, never used in production paths)."""
    _OVERRIDE["provider"] = provider
    _OVERRIDE["active"] = provider is not None


def get_provider():
    if _OVERRIDE["active"]:
        return _OVERRIDE["provider"]
    if settings.AI_PROVIDER == "anthropic" and settings.ANTHROPIC_API_KEY and settings.ANTHROPIC_MODEL:
        return AnthropicProvider(settings.ANTHROPIC_API_KEY, settings.ANTHROPIC_MODEL)
    if settings.AI_PROVIDER == "openai_compat" and settings.OPENAI_COMPAT_API_KEY and settings.OPENAI_COMPAT_BASE_URL \
            and settings.OPENAI_COMPAT_MODEL:
        return OpenAICompatProvider(settings.OPENAI_COMPAT_BASE_URL, settings.OPENAI_COMPAT_API_KEY, settings.OPENAI_COMPAT_MODEL)
    return None


def provider_status():
    p = get_provider()
    if p is None:
        missing = []
        if settings.AI_PROVIDER == "anthropic":
            missing = [n for n, v in (("ANTHROPIC_API_KEY", settings.ANTHROPIC_API_KEY),
                                      ("ANTHROPIC_MODEL", settings.ANTHROPIC_MODEL)) if not v]
        else:
            missing = [n for n, v in (("OPENAI_COMPAT_BASE_URL", settings.OPENAI_COMPAT_BASE_URL),
                                      ("OPENAI_COMPAT_API_KEY", settings.OPENAI_COMPAT_API_KEY),
                                      ("OPENAI_COMPAT_MODEL", settings.OPENAI_COMPAT_MODEL)) if not v]
        return {"enabled": False, "provider": settings.AI_PROVIDER,
                "message": "AI disabled — set " + ", ".join(missing) + " in .env. Admins can write content manually."}
    return {"enabled": True, "provider": p.name, "message": "AI enabled"}


def extract_json(text):
    """Parse the first JSON object/array in a model reply."""
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1].rsplit("```", 1)[0]
    for opener, closer in (("{", "}"), ("[", "]")):
        s, e = text.find(opener), text.rfind(closer)
        if s != -1 and e > s:
            try:
                return json.loads(text[s:e + 1])
            except json.JSONDecodeError:
                continue
    raise ProviderError("Model reply was not valid JSON.")
