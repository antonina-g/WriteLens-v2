from django.contrib import admin

from .models import VocabWord


@admin.register(VocabWord)
class VocabWordAdmin(admin.ModelAdmin):
    list_display = ("term", "translation", "user", "box", "due_at", "created_at")
    list_filter = ("box", "created_at")
    search_fields = ("term", "translation", "user__email")
