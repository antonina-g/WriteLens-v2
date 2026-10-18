from django.urls import path

from .views import CurrentAccountView, LoginView, LogoutView, RegisterView

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("login/", LoginView.as_view(), name="login"),
    path("me/", CurrentAccountView.as_view(), name="current-account"),
    path("logout/", LogoutView.as_view(), name="logout"),
]