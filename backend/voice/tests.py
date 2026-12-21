import json
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from .services import VoiceServiceError

User = get_user_model()


class VoiceAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="voice@example.com",
            email="voice@example.com",
            password="CobaltRiver!47",
        )
        token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

    def test_endpoints_require_authentication(self):
        self.client.credentials()
        self.assertEqual(
            self.client.post(reverse("voice-turn"), {}).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            self.client.post(reverse("voice-tts"), {"text": "Hi"}, format="json").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    @patch("voice.views.generate_reply", return_value="Hi! Where did you travel last?")
    def test_opening_turn_without_audio(self, reply):
        response = self.client.post(reverse("voice-turn"), {"topic": "Travel"})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["reply"], "Hi! Where did you travel last?")
        self.assertEqual(response.data["user_text"], "")
        reply.assert_called_once_with("Travel", [])

    @patch("voice.views.generate_reply", return_value="Nice! Why Italy?")
    @patch("voice.views.transcribe_audio", return_value="I went to Italy")
    def test_audio_turn_transcribes_and_replies(self, transcribe, reply):
        history = [{"role": "assistant", "content": "Where did you travel last?"}]
        audio = SimpleUploadedFile("speech.wav", b"RIFF....WAVE", content_type="audio/wav")

        response = self.client.post(
            reverse("voice-turn"),
            {"topic": "Travel", "history": json.dumps(history), "audio": audio},
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user_text"], "I went to Italy")
        transcribe.assert_called_once()
        sent_history = reply.call_args.args[1]
        self.assertEqual(sent_history[-1], {"role": "user", "content": "I went to Italy"})

    @patch("voice.views.generate_reply")
    @patch("voice.views.transcribe_audio", return_value="")
    def test_silence_returns_empty_without_reply(self, transcribe, reply):
        audio = SimpleUploadedFile("speech.wav", b"RIFF....WAVE", content_type="audio/wav")
        response = self.client.post(
            reverse("voice-turn"),
            {"topic": "Travel", "history": "[]", "audio": audio},
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {"user_text": "", "reply": ""})
        reply.assert_not_called()

    def test_invalid_history_is_rejected(self):
        response = self.client.post(
            reverse("voice-turn"),
            {"topic": "Travel", "history": json.dumps([{"role": "system", "content": "x"}]), "text": "hi"},
            format="multipart",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    @patch("voice.views.generate_reply", side_effect=VoiceServiceError("secret details"))
    def test_provider_error_returns_502_without_details(self, reply):
        response = self.client.post(reverse("voice-turn"), {"topic": "Travel", "text": "Hello"})

        self.assertEqual(response.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertNotIn("secret details", str(response.data))

    @patch("voice.views.synthesize_speech", return_value=b"RIFFfakeWAVE")
    def test_tts_returns_wav(self, synthesize):
        response = self.client.post(reverse("voice-tts"), {"text": "Hello there"}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "audio/wav")
        self.assertEqual(response.content, b"RIFFfakeWAVE")

    def test_tts_rejects_empty_and_long_text(self):
        empty = self.client.post(reverse("voice-tts"), {"text": "  "}, format="json")
        long = self.client.post(reverse("voice-tts"), {"text": "a" * 900}, format="json")
        self.assertEqual(empty.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(long.status_code, status.HTTP_400_BAD_REQUEST)
