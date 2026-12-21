from datetime import timedelta

from django.conf import settings
from django.db import models
from django.db.models.functions import Lower
from django.utils import timezone

# Интервалы повторения по «коробкам» Лейтнера: 0 — учим сейчас, 5 — выучено надолго
REVIEW_INTERVALS_DAYS = (0, 1, 3, 7, 14, 30)
LEARNED_BOX = 4


class VocabWord(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="vocab_words",
    )
    term = models.CharField(max_length=120)
    translation = models.CharField(max_length=200, blank=True, default="")
    definition = models.CharField(max_length=300, blank=True, default="")
    example = models.CharField(max_length=400, blank=True, default="")
    part_of_speech = models.CharField(max_length=30, blank=True, default="")
    replaced = models.CharField(
        max_length=200,
        blank=True,
        default="",
        help_text="Что пользователь написал вместо этого слова",
    )
    source_essay = models.ForeignKey(
        "essays.Essay",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="vocab_words",
    )
    box = models.PositiveSmallIntegerField(default=0)
    due_at = models.DateTimeField(default=timezone.now)
    reviews = models.PositiveIntegerField(default=0)
    correct = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)
        constraints = [
            models.UniqueConstraint(
                Lower("term"),
                "user",
                name="vocab_unique_term_per_user",
            )
        ]

    def __str__(self):
        return self.term

    def register_review(self, known: bool):
        """Сдвигаем слово по коробкам и назначаем следующее повторение."""
        now = timezone.now()
        self.reviews += 1
        if known:
            self.correct += 1
            self.box = min(self.box + 1, len(REVIEW_INTERVALS_DAYS) - 1)
            self.due_at = now + timedelta(days=REVIEW_INTERVALS_DAYS[self.box])
        else:
            self.box = 0
            self.due_at = now
