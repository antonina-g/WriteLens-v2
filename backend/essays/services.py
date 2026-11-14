import json
from .evaluation_prompts import SYSTEM_PROMPT

from django.conf import settings
from openai import OpenAI, OpenAIError
from rest_framework.exceptions import ValidationError

from .evaluation_schema import validate_evaluation_result


class EvaluationServiceError(Exception):
    """Base error for essay evaluation."""


class EvaluationProviderError(EvaluationServiceError):
    """DeepSeek request failed."""


class EvaluationResponseError(EvaluationServiceError):
    """DeepSeek returned an unusable evaluation."""


def evaluate_essay_text(essay_text, prompt=""):
    if not settings.DEEPSEEK_API_KEY:
        raise EvaluationServiceError("DeepSeek API key is not configured.")

    client = OpenAI(
        api_key=settings.DEEPSEEK_API_KEY,
        base_url="https://api.deepseek.com",
        timeout=60.0,
        max_retries=0,
    )

    task_prompt = prompt.strip() or "[No task prompt supplied]"
    user_message = (
        f"TASK PROMPT:\n{task_prompt}\n\n"
        f"ESSAY:\n{essay_text}"
    )

    try:
        response = client.chat.completions.create(
            model=settings.DEEPSEEK_MODEL,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_message},
            ],
            response_format={"type": "json_object"},
            reasoning_effort="high",
            extra_body={"thinking": {"type": "enabled"}},
            max_tokens=8192,
        )
    except OpenAIError as exc:
        raise EvaluationProviderError(
            "DeepSeek could not complete the evaluation."
        ) from exc

    if not response.choices:
        raise EvaluationResponseError("DeepSeek returned no result.")

    choice = response.choices[0]

    if choice.finish_reason == "length":
        raise EvaluationResponseError(
            "DeepSeek response was truncated."
        )

    content = choice.message.content

    if not isinstance(content, str) or not content.strip():
        raise EvaluationResponseError(
            "DeepSeek returned an empty result."
        )

    try:
        data = json.loads(content)
    except json.JSONDecodeError as exc:
        raise EvaluationResponseError(
            "DeepSeek returned invalid JSON."
        ) from exc

    try:
        return validate_evaluation_result(
            data,
            essay_text=essay_text,
            prompt=prompt,
        )
    except ValidationError as exc:
        raise EvaluationResponseError(
            "DeepSeek result did not match the evaluation schema."
        ) from exc