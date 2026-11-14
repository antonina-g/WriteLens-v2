from copy import deepcopy

from django.test import SimpleTestCase
from rest_framework.exceptions import ValidationError

from .evaluation_schema import validate_evaluation_result


class EvaluationResultValidationTests(SimpleTestCase):
    def setUp(self):
        self.essay_text = (
            "I go to school every day. "
            "This is important. "
            "First, I learn new things."
        )
        self.payload = {
            "overall_level": "B2",
            "feedback": "Общий отзыв об эссе.",
            "criteria": [
                {
                    "name": "grammar",
                    "level": "B1",
                    "rationale": "Объяснение уровня грамматики.",
                    "evidence": [
                        {
                            "quote": "I go to school every day.",
                            "analysis": "Пример грамматической конструкции.",
                            "suggestion": None,
                        }
                    ],
                },
                {
                    "name": "lexical_resource",
                    "level": "B2",
                    "rationale": "Объяснение уровня лексики.",
                    "evidence": [
                        {
                            "quote": "This is important.",
                            "analysis": "Пример использования лексики.",
                            "suggestion": None,
                        }
                    ],
                },
                {
                    "name": "coherence_cohesion",
                    "level": "B1",
                    "rationale": "Объяснение связности.",
                    "evidence": [
                        {
                            "quote": "First, I learn new things.",
                            "analysis": "Пример связи между идеями.",
                            "suggestion": None,
                        }
                    ],
                },
            ],
        }

    def test_accepts_valid_result_without_prompt(self):
        result = validate_evaluation_result(
            self.payload,
            essay_text=self.essay_text,
        )

        self.assertEqual(result["overall_level"], "B2")
        self.assertEqual(len(result["criteria"]), 3)

    def test_requires_task_response_when_prompt_is_provided(self):
        with self.assertRaises(ValidationError):
            validate_evaluation_result(
                self.payload,
                essay_text=self.essay_text,
                prompt="Describe your school.",
            )

    def test_accepts_task_response_when_prompt_is_provided(self):
        payload = deepcopy(self.payload)
        payload["criteria"].append(
            {
                "name": "task_response",
                "rating": "mostly_addressed",
                "rationale": "Задание раскрыто в основном.",
                "evidence": [
                    {
                        "quote": "I go to school every day.",
                        "analysis": "Фрагмент относится к теме задания.",
                        "suggestion": None,
                    }
                ],
            }
        )

        result = validate_evaluation_result(
            payload,
            essay_text=self.essay_text,
            prompt="Describe your school.",
        )

        self.assertEqual(len(result["criteria"]), 4)

    def test_rejects_quote_not_found_in_essay(self):
        payload = deepcopy(self.payload)
        payload["criteria"][0]["evidence"][0]["quote"] = (
            "This sentence is not in the essay."
        )

        with self.assertRaises(ValidationError):
            validate_evaluation_result(
                payload,
                essay_text=self.essay_text,
            )

    def test_rejects_unsupported_cefr_level(self):
        payload = deepcopy(self.payload)
        payload["overall_level"] = "D1"

        with self.assertRaises(ValidationError):
            validate_evaluation_result(
                payload,
                essay_text=self.essay_text,
            )