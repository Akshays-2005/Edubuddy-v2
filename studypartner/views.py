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


def _parse_json(request):
    try:
        return json.loads(request.body.decode('utf-8'))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None


@require_POST
@login_required
def api_create_plan(request):
    data = _parse_json(request)
    if not data:
        return JsonResponse({'error': 'Invalid JSON payload'}, status=400)

    subject = (data.get('subject') or '').strip()
    goal_topic = (data.get('goal_topic') or '').strip()
    daily_minutes = data.get('daily_minutes')

    if not subject or not goal_topic or not daily_minutes:
        return JsonResponse(
            {'error': 'subject, goal_topic, and daily_minutes are required'},
            status=400,
        )

    try:
        daily_minutes = int(daily_minutes)
        if daily_minutes <= 0:
            raise ValueError
    except ValueError:
        return JsonResponse({'error': 'daily_minutes must be a positive integer'}, status=400)

    try:
        ai_plan_text = generate_study_plan(subject, goal_topic, daily_minutes)
    except Exception as e:
        return JsonResponse({'error': f'AI service error: {str(e)}'}, status=502)

    plan = StudyPlan.objects.create(
        user=request.user,
        subject=subject,
        goal_topic=goal_topic,
        daily_minutes=daily_minutes,
        ai_plan_text=ai_plan_text,
    )

    return JsonResponse({
        'id': plan.id,
        'subject': plan.subject,
        'goal_topic': plan.goal_topic,
        'daily_minutes': plan.daily_minutes,
        'ai_plan_text': plan.ai_plan_text,
        'created_at': plan.created_at.isoformat(),
    }, status=201)


@require_POST
@login_required
def api_log_session(request):
    data = _parse_json(request)
    if not data:
        return JsonResponse({'error': 'Invalid JSON payload'}, status=400)

    subject = (data.get('subject') or '').strip()
    duration_minutes = data.get('duration_minutes')
    breaks_taken = data.get('breaks_taken', 0)

    if not subject or duration_minutes is None:
        return JsonResponse(
            {'error': 'subject and duration_minutes are required'},
            status=400,
        )

    try:
        duration_minutes = int(duration_minutes)
        breaks_taken = int(breaks_taken)
        if duration_minutes <= 0 or breaks_taken < 0:
            raise ValueError
    except ValueError:
        return JsonResponse(
            {'error': 'duration_minutes must be > 0 and breaks_taken >= 0'},
            status=400,
        )

    session = StudySession.objects.create(
        user=request.user,
        subject=subject,
        duration_minutes=duration_minutes,
        breaks_taken=breaks_taken,
    )

    return JsonResponse({
        'id': session.id,
        'subject': session.subject,
        'duration_minutes': session.duration_minutes,
        'breaks_taken': session.breaks_taken,
        'completed_at': session.completed_at.isoformat(),
    }, status=201)


@require_POST
@login_required
def api_generate_quiz(request):
    data = _parse_json(request)
    if not data:
        return JsonResponse({'error': 'Invalid JSON payload'}, status=400)

    topic = (data.get('topic') or '').strip()
    if not topic:
        return JsonResponse({'error': 'topic is required'}, status=400)

    try:
        questions = generate_quiz(topic, num_questions=5)
    except Exception as e:
        return JsonResponse({'error': f'AI service error: {str(e)}'}, status=502)

    # Save full quiz (including answers) in server-side session for honest grading
    request.session['active_quiz'] = {
        'topic': topic,
        'questions': questions,
    }

    # Strip answers before sending to frontend
    public_questions = [
        {'index': idx, 'question': q['question'], 'options': q['options']}
        for idx, q in enumerate(questions)
    ]

    return JsonResponse({'topic': topic, 'questions': public_questions})


@require_POST
@login_required
def api_submit_quiz(request):
    data = _parse_json(request)
    if not data:
        return JsonResponse({'error': 'Invalid JSON payload'}, status=400)

    active_quiz = request.session.get('active_quiz')
    if not active_quiz:
        return JsonResponse({'error': 'No active quiz found. Generate a quiz first.'}, status=404)

    answers = data.get('answers')  # list of selected indices, e.g. [0, 2, 1, 3, 0]
    questions = active_quiz['questions']
    if not isinstance(answers, list) or len(answers) != len(questions):
        return JsonResponse({'error': 'answers must match the number of questions'}, status=400)

    score = 0
    feedback = []
    for idx, q in enumerate(questions):
        selected = answers[idx]
        correct = q['correct_index']
        is_correct = (selected == correct)
        if is_correct:
            score += 1
        feedback.append({
            'index': idx,
            'selected': selected,
            'correct_index': correct,
            'is_correct': is_correct,
            'explanation': q.get('explanation', ''),
        })

    attempt = QuizAttempt.objects.create(
        user=request.user,
        topic=active_quiz['topic'],
        score=score,
        total_questions=len(questions),
    )

    # Clear active quiz so it can't be resubmitted
    del request.session['active_quiz']

    return JsonResponse({
        'attempt_id': attempt.id,
        'topic': attempt.topic,
        'score': score,
        'total_questions': len(questions),
        'feedback': feedback,
    })


@require_POST
@login_required
def api_ask_assistant(request):
    data = _parse_json(request)
    if not data:
        return JsonResponse({'error': 'Invalid JSON payload'}, status=400)

    question = (data.get('question') or '').strip()
    context = (data.get('context') or '').strip()
    if not question:
        return JsonResponse({'error': 'question is required'}, status=400)

    try:
        answer = ask_study_assistant(context, question)
    except Exception as e:
        return JsonResponse({'error': f'AI service error: {str(e)}'}, status=502)

    return JsonResponse({'answer': answer})


@login_required
def dashboard(request):
    return render(request, 'studypartner/dashboard.html')


@login_required
def api_analytics(request):
    # Aggregate study minutes per subject using Django ORM
    sessions = (
        StudySession.objects.filter(user=request.user)
        .values('subject')
        .annotate(total_minutes=Sum('duration_minutes'))
        .order_by('-total_minutes')
    )
    quizzes = (
        QuizAttempt.objects.filter(user=request.user)
        .order_by('-attempted_at')[:7]
    )

    return JsonResponse({
        'sessions': list(sessions),
        'quizzes': [
            {
                'topic': q.topic,
                'score': q.score,
                'total': q.total_questions,
                'percent': round((q.score / q.total_questions) * 100) if q.total_questions else 0,
            }
            for q in reversed(quizzes)
        ],
    })
