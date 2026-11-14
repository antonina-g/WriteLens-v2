import re

from rest_framework import serializers


CEFR_LEVELS = ("A1", "A2", "B1", "B2", "C1", "C2")
LANGUAGE_CRITERIA = (
    "grammar",
    "lexical_resource",
    "coherence_cohesion",
)
TASK_RESPONSE_RATINGS = (
    "fully_addressed",
    "mostly_addressed",
    "partly_addressed",
    "not_addressed",
)


class EvidenceSerializer(serializers.Serializer):
    quote = serializers.CharField()
    analysis = serializers.CharField()
    suggestion = serializers.CharField(allow_null=True, allow_blank=True)


class CriterionSerializer(serializers.Serializer):
    name = serializers.ChoiceField(
        choices=(*LANGUAGE_CRITERIA, "task_response")
    )
    level = serializers.ChoiceField(
        choices=CEFR_LEVELS,
        required=False,
    )
    rating = serializers.ChoiceField(
        choices=TASK_RESPONSE_RATINGS,
        required=False,
    )
    rationale = serializers.CharField()
    evidence = EvidenceSerializer(
        many=True,
        allow_empty=False,
        max_length=3,
    )

    def validate(self, data):
        if data["name"] == "task_response":
            if "rating" not in data or "level" in data:
                raise serializers.ValidationError(
                    "Task response must have a rating and no CEFR level."
                )
        elif "level" not in data or "rating" in data:
            raise serializers.ValidationError(
                "Language criteria must have a CEFR level and no task rating."
            )

        return data


class EvaluationResultSerializer(serializers.Serializer):
    overall_level = serializers.ChoiceField(choices=CEFR_LEVELS)
    feedback = serializers.CharField()
    criteria = CriterionSerializer(
        many=True,
        allow_empty=False,
        max_length=4,
    )


def validate_evaluation_result(data, essay_text, prompt=""):
    result = EvaluationResultSerializer(data=data)
    result.is_valid(raise_exception=True)
    validated = result.validated_data

    names = [criterion["name"] for criterion in validated["criteria"]]
    expected_names = set(LANGUAGE_CRITERIA)

    if prompt.strip():
        expected_names.add("task_response")

    if len(names) != len(set(names)) or set(names) != expected_names:
        raise serializers.ValidationError(
            {"criteria": "Missing, duplicate, or unexpected criteria."}
        )

    def normalize(text):
        return re.sub(r"\s+", " ", text).strip().casefold()

    normalized_essay = normalize(essay_text)

    for criterion in validated["criteria"]:
        for evidence in criterion["evidence"]:
            if normalize(evidence["quote"]) not in normalized_essay:
                raise serializers.ValidationError(
                    {
                        "criteria": (
                            "Evidence quotes must appear in the original essay."
                        )
                    }
                )

    return validated