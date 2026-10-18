from django.urls import path

from .views import EssayDetailView, EssayListCreateView

urlpatterns = [
    path("", EssayListCreateView.as_view(), name="essay-list"),
    path("<int:pk>/", EssayDetailView.as_view(), name="essay-detail"),
]