from django.db import models
from django.contrib.auth.models import User


class StudyPlan(models.Model):
    MODE_CHOICES = [
        ("notes", "Study Notes"),
        ("plan", "Study Plan"),
    ]
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="study_plans")
    subject = models.CharField(max_length=100)
    goal_topic = models.CharField(max_length=200)
    daily_minutes = models.PositiveIntegerField(default=30)
    mode = models.CharField(max_length=10, choices=MODE_CHOICES, default="notes")
    ai_plan_text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.username} - {self.subject}: {self.goal_topic} ({self.mode})"


class StudySession(models.Model):
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="study_sessions"
    )
    subject = models.CharField(max_length=100)
    duration_minutes = models.PositiveIntegerField()
    breaks_taken = models.PositiveIntegerField(default=0)
    completed_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.username} - {self.subject} ({self.duration_minutes} min)"


class QuizAttempt(models.Model):
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="quiz_attempts"
    )
    topic = models.CharField(max_length=200)
    score = models.PositiveIntegerField()
    total_questions = models.PositiveIntegerField(default=5)
    questions_json = models.JSONField(default=list, blank=True)
    user_answers_json = models.JSONField(default=list, blank=True)
    attempted_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return (
            f"{self.user.username} - {self.topic} ({self.score}/{self.total_questions})"
        )
