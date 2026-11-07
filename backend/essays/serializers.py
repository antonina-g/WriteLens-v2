from rest_framework import serializers

from .models import Essay


class EssaySerializer(serializers.ModelSerializer):
    class Meta:
        model = Essay
        fields = ("id", "title", "prompt", "text", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")