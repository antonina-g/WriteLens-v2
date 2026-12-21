import json
import logging

from django.http import HttpResponse
from rest_framework import status
from rest_framework.authentication import TokenAuthentication
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .services import (
    VoiceServiceError,
    generate_reply,
    synthesize_speech,
    transcribe_audio,
)

logger = logging.getLogger(__name__)

MAX_AUDIO_BYTES = 8 * 1024 * 1024  # лимит DeepSeek ASR
MAX_HISTORY = 24
MAX_MESSAGE_CHARS = 1500
MAX_TTS_CHARS = 800
SERVICE_ERROR = "Голосовой сервис временно недоступен. Попробуйте ещё раз."


def parse_history(raw) -> list[dict]:
    """История диалога от фронта: JSON-строка (multipart) или список (JSON)."""
    if raw in (None, ""):
        return []
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise ValueError("История диалога должна быть JSON-массивом.") from exc
    if not isinstance(raw, list):
        raise ValueError("История диалога должна быть JSON-массивом.")

    history = []
    for item in raw[-MAX_HISTORY:]:
        if not isinstance(item, dict):
            raise ValueError("Неверный формат истории диалога.")
        role = item.get("role")
        content = item.get("content")
        if role not in ("user", "assistant") or not isinstance(content, str):
            raise ValueError("Неверный формат истории диалога.")
        content = content.strip()[:MAX_MESSAGE_CHARS]
        if content:
            history.append({"role": role, "content": content})
    return history


class VoiceTurnView(APIView):
    """
    Один ход разговора.
    multipart: topic, history (JSON), audio (WAV) — или text вместо audio.
    Без audio и text при пустой истории — собеседник начинает разговор сам.
    Ответ: {"user_text": "...", "reply": "..."}
    """

    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        topic = str(request.data.get("topic", "")).strip()[:80] or "Free conversation"

        try:
            history = parse_history(request.data.get("history"))
        except ValueError as error:
            return Response({"detail": str(error)}, status=status.HTTP_400_BAD_REQUEST)

        audio = request.FILES.get("audio")
        typed = str(request.data.get("text", "")).strip()[:MAX_MESSAGE_CHARS]

        try:
            if audio is not None:
                if audio.size > MAX_AUDIO_BYTES:
                    return Response(
                        {"detail": "Слишком длинная запись. Говорите короче."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                user_text = transcribe_audio(
                    audio.read(),
                    audio.name or "speech.wav",
                    audio.content_type or "audio/wav",
                )
                if not user_text:
                    # тишина или неразборчиво — фронт попросит повторить
                    return Response({"user_text": "", "reply": ""})
            elif typed:
                user_text = typed
            elif not history:
                user_text = ""
            else:
                return Response(
                    {"detail": "Нужна запись голоса или текст."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if user_text:
                history.append({"role": "user", "content": user_text})

            reply = generate_reply(topic, history)
        except VoiceServiceError:
            logger.exception("Voice turn failed")
            return Response({"detail": SERVICE_ERROR}, status=status.HTTP_502_BAD_GATEWAY)

        return Response({"user_text": user_text, "reply": reply})


class VoiceSpeechView(APIView):
    """Озвучка реплики. JSON {"text": "..."} -> audio/wav."""

    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        text = request.data.get("text")
        if not isinstance(text, str) or not text.strip():
            return Response({"detail": "Нет текста для озвучки."}, status=status.HTTP_400_BAD_REQUEST)
        if len(text) > MAX_TTS_CHARS:
            return Response({"detail": "Слишком длинный текст."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            audio = synthesize_speech(text.strip())
        except VoiceServiceError:
            logger.exception("Voice TTS failed")
            return Response({"detail": SERVICE_ERROR}, status=status.HTTP_502_BAD_GATEWAY)

        response = HttpResponse(audio, content_type="audio/wav")
        response["Cache-Control"] = "no-store"
        return response
