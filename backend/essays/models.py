from django.conf import settings
from django.db import models


class Essay(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="essays",
    )
    text = models.TextField()
    title = models.CharField(max_length=200, blank=True, default="")
    prompt = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)

    def __str__(self):
        return f"Essay {self.pk}"

class EssayEvaluation(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Ожидает оценки"
        COMPLETED = "completed", "Оценка готова"
        FAILED = "failed", "Ошибка оценки"

    class CEFRLevel(models.TextChoices):
        A1 = "A1", "A1"
        A2 = "A2", "A2"
        B1 = "B1", "B1"
        B2 = "B2", "B2"
        C1 = "C1", "C1"
        C2 = "C2", "C2"

    essay = models.ForeignKey(
        Essay,
        on_delete=models.CASCADE,
        related_name="evaluations",
    )
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )
    overall_level = models.CharField(
        max_length=2,
        choices=CEFRLevel.choices,
        blank=True,
        default="",
    )
    criteria = models.JSONField(default=list)
    feedback = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at",)

    def __str__(self):
        return f"Evaluation {self.pk} for essay {self.essay_id}"