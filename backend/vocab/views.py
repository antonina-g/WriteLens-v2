import logging

from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.authentication import TokenAuthentication
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from essays.models import Essay, EssayEvaluation

from .models import VocabWord
from .serializers import BulkWordSerializer, ReviewSerializer, VocabWordSerializer, clean_term
from .services import VocabServiceError, enrich_word, suggest_words

logger = logging.getLogger(__name__)
SERVICE_ERROR = "Не удалось подобрать слова. Попробуйте ещё раз."
MAX_BULK = 20


class AuthMixin:
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]


class VocabListCreateView(AuthMixin, generics.ListCreateAPIView):
    """GET — весь словарь, POST — добавить слово (пустые поля заполнит ИИ)."""

    serializer_class = VocabWordSerializer

    def get_queryset(self):
        return VocabWord.objects.filter(user=self.request.user).select_related("source_essay")

    def perform_create(self, serializer):
        data = serializer.validated_data
        extra = {}
        if not data.get("translation"):
            try:
                card = enrich_word(data["term"])
                extra = {key: value for key, value in card.items() if value and not data.get(key)}
            except VocabServiceError:
                # без ИИ слово всё равно сохраняем — перевод можно дописать позже
                logger.warning("Vocab enrichment failed for %r", data["term"], exc_info=True)
        serializer.save(user=self.request.user, **extra)


class VocabDetailView(AuthMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = VocabWordSerializer
    http_method_names = ["get", "patch", "delete"]

    def get_queryset(self):
        return VocabWord.objects.filter(user=self.request.user)


class VocabReviewView(AuthMixin, APIView):
    """Результат повторения: {"known": true|false}."""

    def post(self, request, pk):
        word = get_object_or_404(VocabWord, pk=pk, user=request.user)
        serializer = ReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        word.register_review(serializer.validated_data["known"])
        word.save(update_fields=("box", "due_at", "reviews", "correct"))
        return Response(VocabWordSerializer(word, context={"request": request}).data)


class VocabBulkCreateView(AuthMixin, APIView):
    """Добавить несколько слов из подборки: {"essay": id|null, "words": [...]}. Дубли пропускаются."""

    def post(self, request):
        essay = None
        essay_id = request.data.get("essay")
        if essay_id:
            if not str(essay_id).isdigit():
                return Response({"detail": "Неверное эссе."}, status=status.HTTP_400_BAD_REQUEST)
            essay = get_object_or_404(Essay, pk=int(essay_id), user=request.user)

        words = request.data.get("words")
        if not isinstance(words, list) or not words:
            return Response({"detail": "Нет слов для добавления."}, status=status.HTTP_400_BAD_REQUEST)

        existing = {
            term.casefold()
            for term in VocabWord.objects.filter(user=request.user).values_list("term", flat=True)
        }
        created = []
        for item in words[:MAX_BULK]:
            serializer = BulkWordSerializer(data=item)
            if not serializer.is_valid():
                continue
            data = dict(serializer.validated_data)
            data["term"] = clean_term(data["term"])
            data["replaced"] = data.get("replaced") or ""
            if not data["term"] or data["term"].casefold() in existing:
                continue
            try:
                with transaction.atomic():
                    word = VocabWord.objects.create(user=request.user, source_essay=essay, **data)
            except IntegrityError:
                continue
            existing.add(word.term.casefold())
            created.append(word)

        return Response(
            VocabWordSerializer(created, many=True, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class VocabSuggestView(AuthMixin, APIView):
    """Подобрать слова для изучения по эссе: {"essay": id}. Ничего не сохраняет."""

    def post(self, request):
        try:
            essay_id = int(request.data.get("essay"))
        except (TypeError, ValueError):
            return Response({"detail": "Укажите эссе."}, status=status.HTTP_400_BAD_REQUEST)
        essay = get_object_or_404(Essay, pk=essay_id, user=request.user)

        latest = (
            EssayEvaluation.objects.filter(essay=essay, status=EssayEvaluation.Status.COMPLETED)
            .order_by("-created_at")
            .first()
        )
        try:
            words = suggest_words(essay.text, latest.overall_level if latest else "")
        except VocabServiceError:
            logger.exception("Vocab suggestion failed")
            return Response({"detail": SERVICE_ERROR}, status=status.HTTP_502_BAD_GATEWAY)

        existing = {
            term.casefold()
            for term in VocabWord.objects.filter(user=request.user).values_list("term", flat=True)
        }
        for word in words:
            word["in_vocab"] = word["term"].casefold() in existing
        return Response({"words": words})
