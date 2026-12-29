from django.urls import path
from . import views

urlpatterns = [
    # Pages & Auth
    path("", views.home, name="home"),
    path("register/", views.register_view, name="register"),
    path("login/", views.do_login, name="doLogin"),
    path("logout/", views.logout_view, name="logout"),
    path("dashboard/", views.dashboard, name="dashboard"),
    path("sm/", views.sm_page, name="sm"),
    path("qa/", views.qa_page, name="qa"),
    path("quiz/", views.quiz_page, name="quiz"),
    path("profile/", views.profile_page, name="profile"),
    path("profile/update/", views.profile_update, name="profile_update"),
    # REST API Endpoints
    path("api/plan/", views.api_create_plan, name="api_create_plan"),
    path("api/plan/latest/", views.api_get_latest_plan, name="api_get_latest_plan"),
    path("api/sessions/", views.api_log_session, name="api_log_session"),
    path("api/quiz/", views.api_generate_quiz, name="api_generate_quiz"),
    path("api/quiz/submit/", views.api_submit_quiz, name="api_submit_quiz"),
    path(
        "api/quiz/attempt/<int:attempt_id>/",
        views.api_get_quiz_attempt,
        name="api_get_quiz_attempt",
    ),
    path("api/ask/", views.api_ask_assistant, name="api_ask_assistant"),
    path("api/analytics/", views.api_analytics, name="api_analytics"),
]
