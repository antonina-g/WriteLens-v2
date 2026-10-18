from rest_framework import generics
from rest_framework.authentication import TokenAuthentication
from rest_framework.permissions import IsAuthenticated

from .models import Essay
from .serializers import EssaySerializer


class EssayListCreateView(generics.ListCreateAPIView):
    serializer_class = EssaySerializer
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Essay.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class EssayDetailView(generics.RetrieveAPIView):
    serializer_class = EssaySerializer
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Essay.objects.filter(user=self.request.user)