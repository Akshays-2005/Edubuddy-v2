from django.contrib import admin
from .models import StudyPlan, StudySession, QuizAttempt

admin.site.register(StudyPlan)
admin.site.register(StudySession)
admin.site.register(QuizAttempt)
    