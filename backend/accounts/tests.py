from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

User = get_user_model()


class AccountAPITests(APITestCase):
    def test_registration_creates_user_and_token(self):
        email = "test@example.com"
        response = self.client.post(
            reverse("register"),
            {
                "email": email,
                "password": "CobaltRiver!47",
                "first_name": "Тест",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(email=email)
        self.assertTrue(user.check_password("CobaltRiver!47"))
        self.assertEqual(response.data["token"], Token.objects.get(user=user).key)
        self.assertEqual(response.data["user"]["email"], email)

    def test_registration_rejects_duplicate_email(self):
        payload = {
            "email": "test@example.com",
            "password": "CobaltRiver!47",
        }
        first_response = self.client.post(
            reverse("register"), payload, format="json"
        )
        second_response = self.client.post(
            reverse("register"), payload, format="json"
        )

        self.assertEqual(first_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_login_returns_token(self):
        email = "test@example.com"
        password = "CobaltRiver!47"
        User.objects.create_user(
            username=email,
            email=email,
            password=password,
        )

        response = self.client.post(
            reverse("login"),
            {"email": email, "password": password},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["token"])

    def test_profile_requires_token_and_logout_revokes_it(self):
        email = "test@example.com"
        user = User.objects.create_user(
            username=email,
            email=email,
            password="CobaltRiver!47",
        )
        token = Token.objects.create(user=user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

        profile_response = self.client.get(reverse("current-account"))
        logout_response = self.client.post(reverse("logout"))
        profile_after_logout = self.client.get(reverse("current-account"))

        self.assertEqual(profile_response.status_code, status.HTTP_200_OK)
        self.assertEqual(profile_response.data["email"], email)
        self.assertEqual(logout_response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(profile_after_logout.status_code, status.HTTP_401_UNAUTHORIZED)