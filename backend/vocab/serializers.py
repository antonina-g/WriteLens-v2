import re

from rest_framework import serializers

from essays.models import Essay

from .models import LEARNED_BOX, VocabWord


def clean_term(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


class VocabWordSerializer(serializers.ModelSerializer):
    source_essay = serializers.PrimaryKeyRelatedField(
        queryset=Essay.objects.none(), required=False, allow_null=True
    )
    source_essay_title = serializers.SerializerMethodField()
    learned = serializers.SerializerMethodField()

    class Meta:
        model = VocabWord
        fields = (
            "id",
            "term",
            "translation",
            "definition",
            "example",
            "part_of_speech",
            "replaced",
            "source_essay",
            "source_essay_title",
            "box",
            "learned",
            "due_at",
            "reviews",
            "correct",
            "created_at",
        )
        read_only_fields = ("box", "due_at", "reviews", "correct", "created_at")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request is not None and request.user.is_authenticated:
            # привязать слово можно только к своему эссе
            self.fields["source_essay"].queryset = Essay.objects.filter(user=request.user)

    def get_source_essay_title(self, word):
        if not word.source_essay:
            return ""
        return word.source_essay.title or word.source_essay.text[:40]

    def get_learned(self, word):
        return word.box >= LEARNED_BOX

    def validate_term(self, value):
        term = clean_term(value)
        if not term:
            raise serializers.ValidationError("Введите слово.")
        user = self.context["request"].user
        duplicates = VocabWord.objects.filter(user=user, term__iexact=term)
        if self.instance is not None:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise serializers.ValidationError("Это слово уже есть в словаре.")
        return term


class BulkWordSerializer(serializers.Serializer):
    term = serializers.CharField(max_length=120)
    translation = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    definition = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    example = serializers.CharField(max_length=400, required=False, allow_blank=True, default="")
    part_of_speech = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    replaced = serializers.CharField(max_length=200, required=False, allow_blank=True, allow_null=True, default="")


class ReviewSerializer(serializers.Serializer):
    known = serializers.BooleanField()
