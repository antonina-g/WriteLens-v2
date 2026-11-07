from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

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