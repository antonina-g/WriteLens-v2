from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase
from unittest.mock import patch
from .services import EvaluationServiceError

from .models import Essay, EssayEvaluation

User = get_user_model()


class EssayAPITests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="owner@example.com",
            email="owner@example.com",
            password="CobaltRiver!47",
        )
        token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

    def test_essay_creation_assigns_current_user(self):
        response = self.client.post(
            reverse("essay-list"),
            {"text": "This is my English essay."},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        essay = Essay.objects.get()
        self.assertEqual(essay.user, self.user)
        self.assertEqual(essay.text, "This is my English essay.")

    def test_user_sees_only_their_essays(self):
        own_essay = Essay.objects.create(
            user=self.user,
            text="My essay.",
        )
        other_user = User.objects.create_user(
            username="other@example.com",
            email="other@example.com",
            password="CobaltRiver!47",
        )
        Essay.objects.create(user=other_user, text="Someone else's essay.")

        response = self.client.get(reverse("essay-list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in response.data], [own_essay.id])

    def test_user_cannot_open_another_users_essay(self):
        other_user = User.objects.create_user(
            username="other@example.com",
            email="other@example.com",
            password="CobaltRiver!47",
        )
        essay = Essay.objects.create(user=other_user, text="Private essay.")

        response = self.client.get(
            reverse("essay-detail", kwargs={"pk": essay.id})
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_essay_endpoints_require_authentication(self):
        self.client.credentials()

        response = self.client.get(reverse("essay-list"))

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_user_can_patch_own_essay(self):
        essay = Essay.objects.create(user=self.user, text="Original essay.")

        response = self.client.patch(
            reverse("essay-detail", kwargs={"pk": essay.id}),
            {"text": "Updated essay."},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        essay.refresh_from_db()
        self.assertEqual(essay.text, "Updated essay.")

    def test_user_can_delete_own_essay(self):
        essay = Essay.objects.create(user=self.user, text="My essay.")

        response = self.client.delete(
            reverse("essay-detail", kwargs={"pk": essay.id})
        )

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Essay.objects.filter(pk=essay.id).exists())

    def test_user_cannot_patch_another_users_essay(self):
        other_user = User.objects.create_user(
            username="other@example.com",
            email="other@example.com",
            password="CobaltRiver!47",
        )
        essay = Essay.objects.create(user=other_user, text="Private essay.")

        response = self.client.patch(
            reverse("essay-detail", kwargs={"pk": essay.id}),
            {"text": "Changed essay."},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        essay.refresh_from_db()
        self.assertEqual(essay.text, "Private essay.")

    def test_user_cannot_delete_another_users_essay(self):
        other_user = User.objects.create_user(
            username="other@example.com",
            email="other@example.com",
            password="CobaltRiver!47",
        )
        essay = Essay.objects.create(user=other_user, text="Private essay.")

        response = self.client.delete(
            reverse("essay-detail", kwargs={"pk": essay.id})
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(Essay.objects.filter(pk=essay.id).exists())

    def test_essay_creation_saves_title_and_prompt(self):
        response = self.client.post(
            reverse("essay-list"),
            {
                "title": "My first essay",
                "prompt": "Describe your favorite book.",
                "text": "This is my English essay.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        essay = Essay.objects.get()
        self.assertEqual(essay.title, "My first essay")
        self.assertEqual(essay.prompt, "Describe your favorite book.")
        self.assertEqual(response.data["title"], "My first essay")
        self.assertEqual(
            response.data["prompt"],
            "Describe your favorite book.",
        )

    def test_essay_creation_allows_missing_title_and_prompt(self):
        response = self.client.post(
            reverse("essay-list"),
            {"text": "This is my English essay."},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        essay = Essay.objects.get()
        self.assertEqual(essay.title, "")
        self.assertEqual(essay.prompt, "")

    def test_user_can_list_own_essay_evaluations(self):
        essay = Essay.objects.create(user=self.user, text="My essay.")
        evaluation = EssayEvaluation.objects.create(essay=essay)

        response = self.client.get(
            reverse(
                "essay-evaluation-list",
                kwargs={"essay_pk": essay.id},
            )
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["id"], evaluation.id)

    def test_user_cannot_list_another_users_essay_evaluations(self):
        other_user = User.objects.create_user(
            username="other@example.com",
            email="other@example.com",
            password="CobaltRiver!47",
        )
        essay = Essay.objects.create(user=other_user, text="Private essay.")

        response = self.client.get(
            reverse(
                "essay-evaluation-list",
                kwargs={"essay_pk": essay.id},
            )
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_essay_creation_rejects_blank_text(self):
        response = self.client.post(
            reverse("essay-list"),
            {"text": "   "},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("text", response.data)
        self.assertEqual(Essay.objects.count(), 0)

    def test_user_cannot_update_essay_with_blank_text(self):
        essay = Essay.objects.create(user=self.user, text="Original essay.")

        response = self.client.patch(
            reverse("essay-detail", kwargs={"pk": essay.id}),
            {"text": "   "},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        essay.refresh_from_db()
        self.assertEqual(essay.text, "Original essay.")

    def valid_evaluation_result(self):
        return {
            "overall_level": "B2",
            "feedback": "Эссе хорошо раскрывает тему.",
            "criteria": [
                {
                    "name": "grammar",
                    "level": "B1",
                    "rationale": "Грамматика в целом понятна.",
                    "evidence": [
                        {
                            "quote": "I go to school every day.",
                            "analysis": "Предложение грамматически понятно.",
                            "suggestion": None,
                        }
                    ],
                },
                {
                    "name": "lexical_resource",
                    "level": "B2",
                    "rationale": "Лексика подходит теме.",
                    "evidence": [
                        {
                            "quote": "This is important.",
                            "analysis": "Смысл выражен понятными словами.",
                            "suggestion": None,
                        }
                    ],
                },
                {
                    "name": "coherence_cohesion",
                    "level": "B1",
                    "rationale": "Мысли связаны простым переходом.",
                    "evidence": [
                        {
                            "quote": "First, I learn new things.",
                            "analysis": "Связка обозначает последовательность.",
                            "suggestion": None,
                        }
                    ],
                },
            ],
        }

    def test_user_can_create_essay_evaluation(self):
        essay = Essay.objects.create(
            user=self.user,
            text=(
                "I go to school every day. "
                "This is important. "
                "First, I learn new things."
            ),
        )

        with patch(
            "essays.views.evaluate_essay_text",
            return_value=self.valid_evaluation_result(),
        ) as evaluate:
            response = self.client.post(
                reverse(
                    "essay-evaluation-list",
                    kwargs={"essay_pk": essay.id},
                ),
                {},
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        evaluation = EssayEvaluation.objects.get(essay=essay)
        self.assertEqual(
            evaluation.status,
            EssayEvaluation.Status.COMPLETED,
        )
        self.assertEqual(evaluation.overall_level, "B2")
        self.assertIsNotNone(evaluation.completed_at)
        evaluate.assert_called_once_with(
            essay_text=essay.text,
            prompt=essay.prompt,
        )

    def test_failed_provider_call_is_saved_as_failed_evaluation(self):
        essay = Essay.objects.create(user=self.user, text="My essay.")

        with patch(
            "essays.views.evaluate_essay_text",
            side_effect=EvaluationServiceError("private provider details"),
        ):
            response = self.client.post(
                reverse(
                    "essay-evaluation-list",
                    kwargs={"essay_pk": essay.id},
                ),
                {},
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_502_BAD_GATEWAY)
        evaluation = EssayEvaluation.objects.get(essay=essay)
        self.assertEqual(evaluation.status, EssayEvaluation.Status.FAILED)
        self.assertIsNotNone(evaluation.completed_at)
        self.assertNotIn("private provider details", str(response.data))

    def test_user_cannot_evaluate_another_users_essay(self):
        other_user = User.objects.create_user(
            username="other@example.com",
            email="other@example.com",
            password="CobaltRiver!47",
        )
        essay = Essay.objects.create(user=other_user, text="Private essay.")

        with patch("essays.views.evaluate_essay_text") as evaluate:
            response = self.client.post(
                reverse(
                    "essay-evaluation-list",
                    kwargs={"essay_pk": essay.id},
                ),
                {},
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(
            EssayEvaluation.objects.filter(essay=essay).exists()
        )
        evaluate.assert_not_called()