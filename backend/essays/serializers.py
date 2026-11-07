from rest_framework import serializers

from .models import Essay, EssayEvaluation


class EssaySerializer(serializers.ModelSerializer):
    class Meta:
        model = Essay
        fields = ("id", "title", "prompt", "text", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")

    def validate_text(self, value):
        if not value.strip():
            raise serializers.ValidationError(
                "Essay text cannot be empty."
            )
        return value

class EssayEvaluationSerializer(serializers.ModelSerializer):
    class Meta:
        model = EssayEvaluation
        fields = (
            "id",
            "essay",
            "status",
            "overall_level",
            "criteria",
            "feedback",
            "created_at",
            "completed_at",
        )
        read_only_fields = fields