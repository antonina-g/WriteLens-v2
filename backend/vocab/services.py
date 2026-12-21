"""Подбор слов из эссе и автозаполнение карточек через быструю модель DeepSeek."""

import json
import re

from django.conf import settings
from openai import OpenAI, OpenAIError
from rest_framework import serializers

from .prompts import ENRICH_PROMPT, SUGGEST_PROMPT


class VocabServiceError(Exception):
    """DeepSeek недоступен или вернул неподходящий ответ."""


class SuggestionSerializer(serializers.Serializer):
    term = serializers.CharField(max_length=120)
    part_of_speech = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    translation = serializers.CharField(max_length=200)
    definition = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    example = serializers.CharField(max_length=400, required=False, allow_blank=True, default="")
    replaced = serializers.CharField(
        max_length=200, required=False, allow_blank=True, allow_null=True, default=""
    )


class EnrichmentSerializer(serializers.Serializer):
    translation = serializers.CharField(max_length=200, allow_blank=True)
    definition = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    example = serializers.CharField(max_length=400, required=False, allow_blank=True, default="")
    part_of_speech = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")


def _ask_json(system_prompt: str, user_message: str, max_tokens: int) -> dict:
    if not settings.DEEPSEEK_API_KEY:
        raise VocabServiceError("DeepSeek API key is not configured.")

    client = OpenAI(
        api_key=settings.DEEPSEEK_API_KEY,
        base_url="https://api.deepseek.com",
        timeout=45.0,
        max_retries=1,
    )
    try:
        response = client.chat.completions.create(
            model=getattr(settings, "DEEPSEEK_FAST_MODEL", "deepseek-flash"),
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_message},
            ],
            response_format={"type": "json_object"},
            max_tokens=max_tokens,
            extra_body={"thinking": {"type": "disabled"}},
        )
    except OpenAIError as exc:
        raise VocabServiceError("DeepSeek request failed.") from exc

    if not response.choices or not isinstance(response.choices[0].message.content, str):
        raise VocabServiceError("DeepSeek returned no content.")
    try:
        data = json.loads(response.choices[0].message.content)
    except json.JSONDecodeError as exc:
        raise VocabServiceError("DeepSeek returned invalid JSON.") from exc
    if not isinstance(data, dict):
        raise VocabServiceError("DeepSeek returned unexpected JSON.")
    return data


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().casefold()


def suggest_words(essay_text: str, level: str = "") -> list[dict]:
    """6–8 слов для изучения по конкретному эссе."""
    level_line = f"LEARNER LEVEL: {level}\n\n" if level else ""
    data = _ask_json(SUGGEST_PROMPT, f"{level_line}ESSAY:\n{essay_text}", max_tokens=1600)

    raw_words = data.get("words")
    if not isinstance(raw_words, list):
        raise VocabServiceError("DeepSeek returned no words.")

    essay_normalized = _normalize(essay_text)
    result, seen = [], set()
    for item in raw_words[:10]:
        serializer = SuggestionSerializer(data=item)
        if not serializer.is_valid():
            continue  # битый элемент просто пропускаем
        word = dict(serializer.validated_data)
        word["term"] = re.sub(r"\s+", " ", word["term"]).strip()
        replaced = (word.get("replaced") or "").strip()
        # «заменяет» показываем, только если эти слова правда есть в эссе
        word["replaced"] = replaced if replaced and _normalize(replaced) in essay_normalized else ""
        key = word["term"].casefold()
        if word["term"] and key not in seen:
            seen.add(key)
            result.append(word)
    return result


def enrich_word(term: str) -> dict:
    """Перевод, значение и пример для слова, которое пользователь добавил сам."""
    data = _ask_json(ENRICH_PROMPT, f"WORD OR PHRASE: {term}", max_tokens=400)
    serializer = EnrichmentSerializer(data=data)
    if not serializer.is_valid():
        raise VocabServiceError("DeepSeek returned an unexpected card.")
    return dict(serializer.validated_data)
