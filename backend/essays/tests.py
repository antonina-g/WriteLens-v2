from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from .models import Essay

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