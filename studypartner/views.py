import json
from django.http import JsonResponse
from django.views.decorators.http import require_POST
from django.contrib.auth.decorators import login_required

from .models import StudyPlan, StudySession, QuizAttempt
from .services.gemini_service import (
    generate_study_plan,
    generate_quiz,
    ask_study_assistant,
)
from django.shortcuts import render
from django.db.models import Sum
from django.shortcuts import render, redirect
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.contrib import messages
from datetime import timedelta
from django.utils import timezone
from .services.gemini_service import (
    generate_study_plan,
    generate_study_notes,
    generate_quiz,
    ask_study_assistant,
)


def _parse_json(request):
    try:
        return json.loads(request.body.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None


@require_POST
@login_required
def api_create_plan(request):
    data = _parse_json(request)
    if not data:
        return JsonResponse({"error": "Invalid JSON payload"}, status=400)

    subject = (data.get("subject") or "").strip()
    goal_topic = (data.get("goal_topic") or subject).strip()
    mode = (data.get("mode") or "notes").strip().lower()
    if mode not in ("notes", "plan"):
        mode = "notes"
    daily_minutes = data.get("daily_minutes", 30)

    if not subject:
        return JsonResponse({"error": "topic is required"}, status=400)

    try:
        daily_minutes = int(daily_minutes)
        if daily_minutes <= 0:
            daily_minutes = 30
    except (ValueError, TypeError):
        daily_minutes = 30

    try:
        if mode == "notes":
            ai_plan_text = generate_study_notes(goal_topic)
        else:
            ai_plan_text = generate_study_plan(subject, goal_topic, daily_minutes)
    except Exception as e:
        return JsonResponse({"error": f"AI service error: {str(e)}"}, status=502)

    plan = StudyPlan.objects.create(
        user=request.user,
        subject=subject,
        goal_topic=goal_topic,
        daily_minutes=daily_minutes,
        mode=mode,
        ai_plan_text=ai_plan_text,
    )

    return JsonResponse(
        {
            "id": plan.id,
            "subject": plan.subject,
            "goal_topic": plan.goal_topic,
            "daily_minutes": plan.daily_minutes,
            "mode": plan.mode,
            "ai_plan_text": plan.ai_plan_text,
            "created_at": plan.created_at.isoformat(),
        },
        status=201,
    )


@login_required
def api_get_latest_plan(request):
    topic = (request.GET.get("topic") or "").strip()
    mode = (request.GET.get("mode") or "").strip().lower()
    if not topic:
        return JsonResponse({"error": "topic is required"}, status=400)

    qs = StudyPlan.objects.filter(user=request.user, goal_topic__iexact=topic)
    if mode in ("notes", "plan"):
        plan = (
            qs.filter(mode=mode).order_by("-created_at").first()
            or qs.order_by("-created_at").first()
        )
    else:
        plan = qs.order_by("-created_at").first()

    if not plan:
        return JsonResponse({"found": False})

    return JsonResponse(
        {
            "found": True,
            "id": plan.id,
            "subject": plan.subject,
            "goal_topic": plan.goal_topic,
            "mode": plan.mode,
            "ai_plan_text": plan.ai_plan_text,
            "created_at": plan.created_at.isoformat(),
        }
    )


@require_POST
@login_required
def api_log_session(request):
    data = _parse_json(request)
    if not data:
        return JsonResponse({"error": "Invalid JSON payload"}, status=400)

    subject = (data.get("subject") or "").strip()
    duration_minutes = data.get("duration_minutes")
    breaks_taken = data.get("breaks_taken", 0)

    if not subject or duration_minutes is None:
        return JsonResponse(
            {"error": "subject and duration_minutes are required"},
            status=400,
        )

    try:
        duration_minutes = int(duration_minutes)
        breaks_taken = int(breaks_taken)
        if duration_minutes <= 0 or breaks_taken < 0:
            raise ValueError
    except ValueError:
        return JsonResponse(
            {"error": "duration_minutes must be > 0 and breaks_taken >= 0"},
            status=400,
        )

    session = StudySession.objects.create(
        user=request.user,
        subject=subject,
        duration_minutes=duration_minutes,
        breaks_taken=breaks_taken,
    )

    return JsonResponse(
        {
            "id": session.id,
            "subject": session.subject,
            "duration_minutes": session.duration_minutes,
            "breaks_taken": session.breaks_taken,
            "completed_at": session.completed_at.isoformat(),
        },
        status=201,
    )


@require_POST
@login_required
def api_generate_quiz(request):
    data = _parse_json(request)
    if not data:
        return JsonResponse({"error": "Invalid JSON payload"}, status=400)

    topic = (data.get("topic") or "").strip()
    if not topic:
        return JsonResponse({"error": "topic is required"}, status=400)

    num_questions = data.get("num_questions", 5)
    print("DEBUG num_questions received:", repr(num_questions), "| full payload:", data)

    try:
        num_questions = int(num_questions)
        if num_questions < 1 or num_questions > 20:
            raise ValueError
    except (ValueError, TypeError):
        return JsonResponse(
            {"error": "num_questions must be between 1 and 20"}, status=400
        )

    try:
        questions = generate_quiz(topic, num_questions=num_questions)
    except Exception as e:
        return JsonResponse({"error": f"AI service error: {str(e)}"}, status=502)

    # Save full quiz (including answers) in server-side session for honest grading
    request.session["active_quiz"] = {
        "topic": topic,
        "questions": questions,
    }

    # Strip answers before sending to frontend
    public_questions = [
        {"index": idx, "question": q["question"], "options": q["options"]}
        for idx, q in enumerate(questions)
    ]

    return JsonResponse({"topic": topic, "questions": public_questions})


@require_POST
@login_required
def api_submit_quiz(request):
    data = _parse_json(request)
    if not data:
        return JsonResponse({"error": "Invalid JSON payload"}, status=400)

    active_quiz = request.session.get("active_quiz")
    if not active_quiz:
        return JsonResponse(
            {"error": "No active quiz found. Generate a quiz first."}, status=404
        )

    answers = data.get("answers")  # list of selected indices, e.g. [0, 2, 1, 3, 0]
    questions = active_quiz["questions"]
    if not isinstance(answers, list) or len(answers) != len(questions):
        return JsonResponse(
            {"error": "answers must match the number of questions"}, status=400
        )

    score = 0
    feedback = []
    for idx, q in enumerate(questions):
        selected = answers[idx]
        correct = q["correct_index"]
        is_correct = selected == correct
        if is_correct:
            score += 1
        feedback.append(
            {
                "index": idx,
                "selected": selected,
                "correct_index": correct,
                "is_correct": is_correct,
                "explanation": q.get("explanation", ""),
            }
        )

    attempt = QuizAttempt.objects.create(
        user=request.user,
        topic=active_quiz["topic"],
        score=score,
        total_questions=len(questions),
        questions_json=questions,
        user_answers_json=answers,
    )

    # Clear active quiz so it can't be resubmitted
    del request.session["active_quiz"]

    return JsonResponse(
        {
            "attempt_id": attempt.id,
            "topic": attempt.topic,
            "score": score,
            "total_questions": len(questions),
            "feedback": feedback,
        }
    )


@login_required
def api_get_quiz_attempt(request, attempt_id):
    attempt = QuizAttempt.objects.filter(id=attempt_id, user=request.user).first()
    if not attempt or not attempt.questions_json:
        return JsonResponse(
            {"error": "Saved quiz questions not found for this attempt."}, status=404
        )

    mode = (request.GET.get("mode") or "review").strip().lower()
    questions = attempt.questions_json

    if mode == "retake":
        # Load exact same questions into server-side session for honest grading
        request.session["active_quiz"] = {
            "topic": attempt.topic,
            "questions": questions,
        }
        public_questions = [
            {"index": idx, "question": q["question"], "options": q["options"]}
            for idx, q in enumerate(questions)
        ]
        return JsonResponse(
            {
                "mode": "retake",
                "attempt_id": attempt.id,
                "topic": attempt.topic,
                "previous_score": attempt.score,
                "total_questions": attempt.total_questions,
                "questions": public_questions,
            }
        )

    # Review mode: include user's saved selections, correct answer, and explanation
    user_answers = attempt.user_answers_json or []
    review_items = []
    for idx, q in enumerate(questions):
        selected = user_answers[idx] if idx < len(user_answers) else -1
        correct = q["correct_index"]
        review_items.append(
            {
                "index": idx,
                "question": q["question"],
                "options": q["options"],
                "selected": selected,
                "correct_index": correct,
                "is_correct": selected == correct,
                "explanation": q.get("explanation", ""),
            }
        )

    return JsonResponse(
        {
            "mode": "review",
            "attempt_id": attempt.id,
            "topic": attempt.topic,
            "score": attempt.score,
            "total_questions": attempt.total_questions,
            "attempted_at": attempt.attempted_at.strftime("%b %d, %Y"),
            "questions": review_items,
        }
    )


@require_POST
@login_required
def api_ask_assistant(request):
    data = _parse_json(request)
    if not data:
        return JsonResponse({"error": "Invalid JSON payload"}, status=400)

    question = (data.get("question") or "").strip()
    context = (data.get("context") or "").strip()
    if not question:
        return JsonResponse({"error": "question is required"}, status=400)

    try:
        answer = ask_study_assistant(context, question)
    except Exception as e:
        return JsonResponse({"error": f"AI service error: {str(e)}"}, status=502)

    return JsonResponse({"answer": answer})


@login_required
def dashboard(request):
    today = timezone.now().date()

    # 1. Calculate Study Streak from StudySession + QuizAttempt dates
    session_dates = set(
        StudySession.objects.filter(user=request.user).values_list(
            "completed_at__date", flat=True
        )
    )
    quiz_dates = set(
        QuizAttempt.objects.filter(user=request.user).values_list(
            "attempted_at__date", flat=True
        )
    )
    active_dates = session_dates | quiz_dates

    streak = 0
    check_day = today
    if check_day not in active_dates and (today - timedelta(days=1)) in active_dates:
        check_day = today - timedelta(days=1)
    while check_day in active_dates:
        streak += 1
        check_day -= timedelta(days=1)

    # 2. Group QuizAttempts by topic (case-insensitive)
    attempts = QuizAttempt.objects.filter(user=request.user).order_by("-attempted_at")
    topic_stats = {}
    for q in attempts:
        key = q.topic.strip().lower()
        if key not in topic_stats:
            topic_stats[key] = {
                "topic": q.topic.strip(),
                "correct": 0,
                "total": 0,
                "attempts": 0,
                "last_date": q.attempted_at.date(),
                "latest_attempt_id": q.id,
            }
        topic_stats[key]["correct"] += q.score
        topic_stats[key]["total"] += q.total_questions
        topic_stats[key]["attempts"] += 1

    # 3. Compute Mastery Score with time decay (-2% per day inactive, max -20%)
    weak_topics = []
    for stat in topic_stats.values():
        raw_pct = (stat["correct"] / stat["total"]) * 100 if stat["total"] else 0
        days_ago = (today - stat["last_date"]).days
        decay = min(days_ago * 2, 20)
        mastery = max(0, round(raw_pct - decay))
        weak_topics.append(
            {
                "topic": stat["topic"],
                "mastery": mastery,
                "raw_pct": round(raw_pct),
                "attempts": stat["attempts"],
                "days_ago": days_ago,
                "latest_attempt_id": stat["latest_attempt_id"],
            }
        )

    weak_topics.sort(key=lambda x: x["mastery"])
    top_weak_topics = weak_topics[:3]

    return render(
        request,
        "main/dashboard.html",
        {
            "streak": streak,
            "weak_topics": top_weak_topics,
        },
    )


@login_required
def api_analytics(request):
    # Aggregate study minutes per subject using Django ORM
    sessions = (
        StudySession.objects.filter(user=request.user)
        .values("subject")
        .annotate(total_minutes=Sum("duration_minutes"))
        .order_by("-total_minutes")
    )
    quizzes = QuizAttempt.objects.filter(user=request.user).order_by("-attempted_at")[
        :7
    ]

    return JsonResponse(
        {
            "sessions": list(sessions),
            "quizzes": [
                {
                    "topic": q.topic,
                    "score": q.score,
                    "total": q.total_questions,
                    "percent": (
                        round((q.score / q.total_questions) * 100)
                        if q.total_questions
                        else 0
                    ),
                }
                for q in reversed(quizzes)
            ],
        }
    )


def home(request):
    return render(request, "main/index.html")


def register_view(request):
    if request.method == "POST":
        name = (request.POST.get("name") or "").strip()
        email = (request.POST.get("email") or "").strip().lower()
        password = request.POST.get("password") or ""
        if not email or not password:
            messages.error(request, "Email and password are required.")
            return redirect("register")
        if User.objects.filter(username=email).exists():
            messages.warning(request, "An account with this email already exists.")
            return redirect("register")
        user = User.objects.create_user(
            username=email, email=email, password=password, first_name=name
        )
        login(request, user)
        return redirect("dashboard")
    return render(request, "registration/register.html")


def do_login(request):
    if request.method == "POST":
        email = (request.POST.get("email") or "").strip().lower()
        password = request.POST.get("password") or ""
        user = authenticate(request, username=email, password=password)
        if user is not None:
            login(request, user)
            return redirect("dashboard")
        messages.error(request, "Invalid email or password.")
        return redirect("register")
    return render(request, "registration/login.html")


def logout_view(request):
    logout(request)
    return redirect("home")


@login_required
def qa_page(request):
    return render(request, "dashItems/qa.html")


@login_required
def quiz_page(request):
    return render(request, "dashItems/quiz.html")


@login_required
def sm_page(request):
    return render(request, "dashItems/sm.html")


@login_required
def profile_page(request):
    total_minutes = (
        StudySession.objects.filter(user=request.user).aggregate(
            total=Sum("duration_minutes")
        )["total"]
        or 0
    )
    quizzes = QuizAttempt.objects.filter(user=request.user)
    quiz_count = quizzes.count()
    avg_score = (
        round(
            sum(
                (q.score / q.total_questions) * 100
                for q in quizzes
                if q.total_questions
            )
            / quiz_count
        )
        if quiz_count > 0
        else 0
    )
    return render(
        request,
        "main/profile.html",
        {
            "total_minutes": total_minutes,
            "quiz_count": quiz_count,
            "avg_score": avg_score,
        },
    )


@login_required
def profile_update(request):
    if request.method == "POST":
        user = request.user
        user.first_name = (request.POST.get("first_name") or "").strip()
        user.last_name = (request.POST.get("last_name") or "").strip()
        new_password = request.POST.get("password") or ""
        if new_password:
            user.set_password(new_password)
        user.save()
        if new_password:
            login(request, user)
        messages.success(request, "Profile updated successfully!")
    return redirect("profile")


@login_required
def quiz_page(request):
    prefill_topic = (request.GET.get("topic") or "").strip()
    return render(
        request,
        "dashItems/quiz.html",
        {
            "prefill_topic": prefill_topic,
        },
    )


@login_required
def sm_page(request):
    prefill_topic = (request.GET.get("topic") or "").strip()
    return render(
        request,
        "dashItems/sm.html",
        {
            "prefill_topic": prefill_topic,
        },
    )
