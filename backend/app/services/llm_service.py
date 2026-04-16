import json
import os
from urllib.error import URLError
from urllib.request import Request, urlopen

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "mistral")
OLLAMA_TIMEOUT_SECONDS = int(os.getenv("OLLAMA_TIMEOUT_SECONDS", "30"))


def _fallback_enhancement(prompt: str) -> tuple[str, str]:
    enhanced = (
        f"{prompt}, ultra realistic, cinematic lighting, detailed textures, "
        "depth of field, 4k, dramatic composition"
    )
    negative = "blurry, low quality, distorted anatomy, watermark, text artifacts"
    return enhanced, negative


def _call_ollama(prompt: str) -> tuple[str, str]:
    system_instruction = (
        "You are a prompt engineer for text-to-image generation. "
        "Return strict JSON with keys: enhanced_prompt and negative_prompt. "
        "Keep enhanced_prompt vivid and specific, and negative_prompt concise."
    )

    payload = {
        "model": OLLAMA_MODEL,
        "stream": False,
        "format": "json",
        "messages": [
            {"role": "system", "content": system_instruction},
            {
                "role": "user",
                "content": f"Base prompt: {prompt}. Improve it for image generation.",
            },
        ],
    }

    request = Request(
        url=f"{OLLAMA_BASE_URL}/api/chat",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urlopen(request, timeout=OLLAMA_TIMEOUT_SECONDS) as response:
        response_payload = json.loads(response.read().decode("utf-8"))

    message = response_payload.get("message", {}).get("content", "{}")
    parsed = json.loads(message)
    enhanced_prompt = str(parsed.get("enhanced_prompt", "")).strip()
    negative_prompt = str(parsed.get("negative_prompt", "")).strip()
    if not enhanced_prompt:
        raise ValueError("Ollama returned empty enhanced_prompt")
    return enhanced_prompt, negative_prompt


def enhance_prompt(prompt: str) -> tuple[str, str, str]:
    try:
        enhanced_prompt, negative_prompt = _call_ollama(prompt)
        provider = f"ollama:{OLLAMA_MODEL}"
    except (URLError, TimeoutError, ValueError, json.JSONDecodeError, OSError):
        enhanced_prompt, negative_prompt = _fallback_enhancement(prompt)
        provider = "fallback:rule-based"

    return enhanced_prompt, negative_prompt, provider
