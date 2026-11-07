from django.contrib import admin

from .models import Essay, EssayEvaluation


@admin.register(Essay)
class EssayAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "user", "created_at", "updated_at")
    list_filter = ("created_at", "updated_at")
    search_fields = ("title", "text", "user__email")
    readonly_fields = ("created_at", "updated_at")


@admin.register(EssayEvaluation)
class EssayEvaluationAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "essay",
        "status",
        "overall_level",
        "created_at",
        "completed_at",
    )
    list_filter = ("status", "overall_level", "created_at")
    search_fields = ("essay__title", "essay__user__email", "feedback")
    readonly_fields = ("created_at", "completed_at")