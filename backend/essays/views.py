from rest_framework import generics, mixins
from rest_framework.authentication import TokenAuthentication
from rest_framework.permissions import IsAuthenticated

from .models import Essay, EssayEvaluation
from .serializers import EssayEvaluationSerializer, EssaySerializer
from django.shortcuts import get_object_or_404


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

    def get_queryset(self):
        essay = get_object_or_404(
            Essay.objects.filter(user=self.request.user),
            pk=self.kwargs["essay_pk"],
        )
        return EssayEvaluation.objects.filter(essay=essay)