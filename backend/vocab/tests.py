from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from essays.models import Essay

from .models import VocabWord
from .services import VocabServiceError

User = get_user_model()

CARD = {
    "translation": "возможность",
    "definition": "a chance to do something",
    "example": "Online courses give everyone an opportunity to learn.",
    "part_of_speech": "noun",
}


class VocabAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="words@example.com", email="words@example.com", password="CobaltRiver!47"
        )
        token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        self.essay = Essay.objects.create(
            user=self.user, title="Tech", text="Online courses give a possibility to learn."
        )

    def other_user(self):
        return User.objects.create_user(
            username="other@example.com", email="other@example.com", password="CobaltRiver!47"
        )

    def test_requires_authentication(self):
        self.client.credentials()
        response = self.client.get(reverse("vocab-list"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    @patch("vocab.views.enrich_word", return_value=CARD)
    def test_create_fills_empty_fields_with_ai(self, enrich):
        response = self.client.post(reverse("vocab-list"), {"term": "  opportunity "}, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        word = VocabWord.objects.get()
        self.assertEqual(word.term, "opportunity")
        self.assertEqual(word.translation, "возможность")
        enrich.assert_called_once_with("opportunity")

    @patch("vocab.views.enrich_word")
    def test_create_with_translation_skips_ai(self, enrich):
        response = self.client.post(
            reverse("vocab-list"), {"term": "thrive", "translation": "процветать"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        enrich.assert_not_called()

    @patch("vocab.views.enrich_word", side_effect=VocabServiceError("down"))
    def test_create_still_saves_when_ai_fails(self, enrich):
        response = self.client.post(reverse("vocab-list"), {"term": "resilient"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(VocabWord.objects.get().translation, "")

    def test_duplicate_term_is_rejected_case_insensitive(self):
        VocabWord.objects.create(user=self.user, term="Opportunity", translation="возможность")
        response = self.client.post(
            reverse("vocab-list"), {"term": "opportunity", "translation": "x"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_user_sees_only_own_words(self):
        VocabWord.objects.create(user=self.user, term="mine", translation="моё")
        VocabWord.objects.create(user=self.other_user(), term="theirs", translation="их")

        response = self.client.get(reverse("vocab-list"))

        self.assertEqual([w["term"] for w in response.data], ["mine"])

    def test_cannot_attach_word_to_foreign_essay(self):
        foreign = Essay.objects.create(user=self.other_user(), text="Private.")
        response = self.client.post(
            reverse("vocab-list"),
            {"term": "thrive", "translation": "процветать", "source_essay": foreign.id},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_review_moves_word_between_boxes(self):
        word = VocabWord.objects.create(user=self.user, term="thrive", translation="процветать")

        known = self.client.post(reverse("vocab-review", args=[word.id]), {"known": True}, format="json")
        word.refresh_from_db()
        self.assertEqual(known.status_code, status.HTTP_200_OK)
        self.assertEqual(word.box, 1)
        self.assertGreater(word.due_at, timezone.now() + timedelta(hours=23))

        self.client.post(reverse("vocab-review", args=[word.id]), {"known": False}, format="json")
        word.refresh_from_db()
        self.assertEqual(word.box, 0)
        self.assertEqual(word.reviews, 2)
        self.assertEqual(word.correct, 1)

    def test_user_cannot_review_foreign_word(self):
        word = VocabWord.objects.create(user=self.other_user(), term="x", translation="x")
        response = self.client.post(reverse("vocab-review", args=[word.id]), {"known": True}, format="json")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_bulk_create_skips_duplicates(self):
        VocabWord.objects.create(user=self.user, term="opportunity", translation="возможность")
        response = self.client.post(
            reverse("vocab-bulk"),
            {
                "essay": self.essay.id,
                "words": [
                    {"term": "Opportunity", "translation": "возможность"},
                    {"term": "thrive", "translation": "процветать"},
                    {"translation": "без слова"},
                ],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual([w["term"] for w in response.data], ["thrive"])
        self.assertEqual(VocabWord.objects.get(term="thrive").source_essay, self.essay)

    @patch(
        "vocab.views.suggest_words",
        return_value=[{"term": "opportunity", **CARD, "replaced": "a possibility"}],
    )
    def test_suggest_marks_words_already_in_vocab(self, suggest):
        VocabWord.objects.create(user=self.user, term="Opportunity", translation="возможность")

        response = self.client.post(reverse("vocab-suggest"), {"essay": self.essay.id}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["words"][0]["in_vocab"])
        suggest.assert_called_once_with(self.essay.text, "")

    def test_suggest_for_foreign_essay_is_404(self):
        foreign = Essay.objects.create(user=self.other_user(), text="Private.")
        response = self.client.post(reverse("vocab-suggest"), {"essay": foreign.id}, format="json")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    @patch("vocab.views.suggest_words", side_effect=VocabServiceError("secret"))
    def test_suggest_error_returns_502(self, suggest):
        response = self.client.post(reverse("vocab-suggest"), {"essay": self.essay.id}, format="json")
        self.assertEqual(response.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertNotIn("secret", str(response.data))
