from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, mixins, status
from rest_framework.authentication import TokenAuthentication
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response


from .models import Essay, EssayEvaluation
from .serializers import EssayEvaluationSerializer, EssaySerializer
from .services import EvaluationServiceError, evaluate_essay_text


class EssayListCreateView(generics.ListCreateAPIView):
    serializer_class = EssaySerializer
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Essay.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class EssayDetailView(generics.RetrieveDestroyAPIView, mixins.UpdateModelMixin):
    serializer_class = EssaySerializer
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Essay.objects.filter(user=self.request.user)

    def patch(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

class EssayEvaluationListView(generics.ListAPIView):
    serializer_class = EssayEvaluationSerializer
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get_essay(self):
        return get_object_or_404(
            Essay.objects.filter(user=self.request.user),
            pk=self.kwargs["essay_pk"],
        )

    def get_queryset(self):
        essay = self.get_essay()
        return EssayEvaluation.objects.filter(essay=essay)

    def post(self, request, *args, **kwargs):
        essay = self.get_essay()

        if not essay.text.strip():
            return Response(
                {"detail": "Нельзя оценить пустое эссе."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        evaluation = EssayEvaluation.objects.create(
            essay=essay,
            status=EssayEvaluation.Status.PENDING,
        )

        try:
            result = evaluate_essay_text(
                essay_text=essay.text,
                prompt=essay.prompt,
            )
        except EvaluationServiceError:
            evaluation.status = EssayEvaluation.Status.FAILED
            evaluation.completed_at = timezone.now()
            evaluation.save(update_fields=("status", "completed_at"))

            return Response(
                {
                    "detail": "Не удалось оценить эссе. Попробуйте позже.",
                    "evaluation_id": evaluation.id,
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        evaluation.status = EssayEvaluation.Status.COMPLETED
        evaluation.overall_level = result["overall_level"]
        evaluation.criteria = result["criteria"]
        evaluation.feedback = result["feedback"]
        evaluation.completed_at = timezone.now()
        evaluation.save(
            update_fields=(
                "status",
                "overall_level",
                "criteria",
                "feedback",
                "completed_at",
            )
        )

        return Response(
            self.get_serializer(evaluation).data,
            status=status.HTTP_201_CREATED,
        )