from django.urls import path

from .views import VoiceSpeechView, VoiceTurnView

urlpatterns = [
    path("turn/", VoiceTurnView.as_view(), name="voice-turn"),
    path("tts/", VoiceSpeechView.as_view(), name="voice-tts"),
]
