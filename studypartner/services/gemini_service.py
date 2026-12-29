import json
from django.conf import settings
from google import genai
from google.genai import types


def _get_client():
    if not settings.GEMINI_API_KEY:
        raise ValueError("GEMINI_API_KEY is not configured in .env")
    return genai.Client(api_key=settings.GEMINI_API_KEY)


def generate_study_plan(subject: str, goal_topic: str, daily_minutes: int) -> str:
    client = _get_client()
    prompt = f"""
    Create a practical, focused study plan for a student.
    Subject: {subject}
    Goal / Topic: {goal_topic}
    Available time per day: {daily_minutes} minutes

    Requirements:
    - Break the session into focused study blocks with built-in short break reminders (e.g., Pomodoro-style).
    - Give clear, actionable steps for what to read, practice, and review.
    - Keep the formatting clean and easy to scan with headings and bullet points.
    """
    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
    )
    return response.text


def generate_study_notes(topic: str) -> str:
    client = _get_client()
    prompt = f"""
    Write clear, comprehensive, exam-ready study material (actual notes, NOT a study schedule) on the topic: "{topic}".

    Structure the notes cleanly in Markdown using these sections:
    1. **Overview** — 2–3 sentences defining the topic and why it matters.
    2. **Core Concepts** — Clear explanations broken down with subheadings and bullet points.
    3. **Key Examples / Formulas / Code** — Include 1–2 concrete worked examples (use code blocks or simple notation if relevant).
    4. **Common Pitfalls & Exam Tips** — Mistakes students often make and how to avoid them.
    5. **Quick Revision Summary** — 4–6 crisp bullet points for last-minute review.

    Keep the tone clear, concise, and easy to export as a PDF.
    """
    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
    )
    return response.text


def generate_quiz(topic: str, num_questions: int = 5) -> list:
    client = _get_client()
    prompt = f"""
    Generate exactly {num_questions} multiple-choice questions (MCQs) on the topic: "{topic}".
    Return ONLY a JSON array of objects with this exact schema:
    [
      {{
        "question": "Question text here?",
        "options": ["Option A", "Option B", "Option C", "Option D"],
        "correct_index": 0,
        "explanation": "Brief explanation of why this option is correct."
      }}
    ]
    """
    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    return json.loads(response.text)


def ask_study_assistant(context: str, question: str) -> str:
    client = _get_client()
    prompt = f"""
    You are EduBuddy, a concise and helpful AI study tutor.
    Active study context/topic: {context or 'General study'}
    Student question: {question}

    Answer clearly in 2-5 short sentences or bullet points.
    """
    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
    )
    return response.text
