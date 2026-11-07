from django.urls import path

from .views import EssayDetailView, EssayEvaluationListView, EssayListCreateView

urlpatterns = [
    path("", EssayListCreateView.as_view(), name="essay-list"),
    path("<int:pk>/", EssayDetailView.as_view(), name="essay-detail"),
    path(
    "<int:essay_pk>/evaluations/",
    EssayEvaluationListView.as_view(),
    name="essay-evaluation-list",
),
]