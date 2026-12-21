from django.urls import path

from .views import (
    VocabBulkCreateView,
    VocabDetailView,
    VocabListCreateView,
    VocabReviewView,
    VocabSuggestView,
)

urlpatterns = [
    path("words/", VocabListCreateView.as_view(), name="vocab-list"),
    path("words/bulk/", VocabBulkCreateView.as_view(), name="vocab-bulk"),
    path("words/<int:pk>/", VocabDetailView.as_view(), name="vocab-detail"),
    path("words/<int:pk>/review/", VocabReviewView.as_view(), name="vocab-review"),
    path("suggest/", VocabSuggestView.as_view(), name="vocab-suggest"),
]
