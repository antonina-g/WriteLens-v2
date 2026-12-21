"""Голосовой режим: распознавание речи, ответ собеседника и озвучка через DeepSeek."""

import re

import httpx
from django.conf import settings
from openai import OpenAI, OpenAIError

from .prompts import OPENING_MESSAGE, build_system_prompt

API_BASE = "https://api.deepseek.com"


class VoiceServiceError(Exception):
    """Ошибка голосового сервиса (DeepSeek недоступен или ответил не то)."""


def _api_key() -> str:
    if not settings.DEEPSEEK_API_KEY:
        raise VoiceServiceError("DeepSeek API key is not configured.")
    return settings.DEEPSEEK_API_KEY


def transcribe_audio(audio: bytes, filename: str, content_type: str) -> str:
    """Речь -> текст. DeepSeek принимает 16-bit PCM WAV или Ogg Opus до 120 секунд."""
    try:
        response = httpx.post(
            f"{API_BASE}/v1/tools/asr",
            headers={"Authorization": f"Bearer {_api_key()}"},
            files={"file": (filename, audio, content_type)},
            timeout=60.0,
        )
        response.raise_for_status()
        data = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise VoiceServiceError("Speech recognition failed.") from exc

    text = data.get("text") if isinstance(data, dict) else None
    return text.strip() if isinstance(text, str) else ""


def _clean_reply(text: str) -> str:
    # на всякий случай убираем разметку, которую TTS прочитал бы вслух
    text = re.sub(r"[*_#`>]+", "", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def generate_reply(topic: str, history: list[dict]) -> str:
    """Следующая реплика собеседника. history — [{role, content}], последняя реплика от user."""
    client = OpenAI(
        api_key=_api_key(),
        base_url=API_BASE,
        timeout=40.0,
        max_retries=1,
    )

    messages = [{"role": "system", "content": build_system_prompt(topic)}]
    messages += history or [{"role": "user", "content": OPENING_MESSAGE}]

    try:
        response = client.chat.completions.create(
            model=settings.DEEPSEEK_VOICE_MODEL,
            messages=messages,
            max_tokens=220,
            temperature=0.8,
            # для живого диалога размышления не нужны — иначе ответ идёт десятки секунд
            extra_body={"thinking": {"type": "disabled"}},
        )
    except OpenAIError as exc:
        raise VoiceServiceError("DeepSeek could not generate a reply.") from exc

    if not response.choices:
        raise VoiceServiceError("DeepSeek returned no reply.")

    content = response.choices[0].message.content
    reply = _clean_reply(content) if isinstance(content, str) else ""
    if not reply:
        raise VoiceServiceError("DeepSeek returned an empty reply.")
    return reply


def synthesize_speech(text: str) -> bytes:
    """Текст -> WAV. Голоса DeepSeek: stella (женский) и tide (мужской)."""
    try:
        response = httpx.post(
            f"{API_BASE}/v1/tools/tts",
            headers={"Authorization": f"Bearer {_api_key()}"},
            json={
                "text": text,
                "voice_id": settings.DEEPSEEK_TTS_VOICE,
                "format": "wav",
            },
            timeout=60.0,
        )
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise VoiceServiceError("Speech synthesis failed.") from exc

    if not response.content:
        raise VoiceServiceError("DeepSeek returned empty audio.")
    return response.content
