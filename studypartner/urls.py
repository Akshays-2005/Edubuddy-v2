from django.urls import path
from . import views
from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('api/plan/', views.api_create_plan, name='api_create_plan'),
    path('api/sessions/', views.api_log_session, name='api_log_session'),
    path('api/quiz/', views.api_generate_quiz, name='api_generate_quiz'),
    path('api/quiz/submit/', views.api_submit_quiz, name='api_submit_quiz'),
    path('api/ask/', views.api_ask_assistant, name='api_ask_assistant'),
]

urlpatterns = [
    path('admin/', admin.site.urls),
    path('', include('studypartner.urls')),
]

urlpatterns = [
    path('', views.dashboard, name='dashboard'),
    path('api/plan/', views.api_create_plan, name='api_create_plan'),
    path('api/sessions/', views.api_log_session, name='api_log_session'),
    path('api/quiz/', views.api_generate_quiz, name='api_generate_quiz'),
    path('api/quiz/submit/', views.api_submit_quiz, name='api_submit_quiz'),
    path('api/ask/', views.api_ask_assistant, name='api_ask_assistant'),
    path('api/analytics/', views.api_analytics, name='api_analytics'),
]