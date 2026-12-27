# EduBuddy v2 — AI-Powered Personal Study Assistant

![Python](https://img.shields.io/badge/Python-3.10+-3776AB?style=flat-square&logo=python&logoColor=white)
![Django](https://img.shields.io/badge/Django-4.x%2F5.x-092E20?style=flat-square&logo=django&logoColor=white)
![Gemini AI](https://img.shields.io/badge/Google%20Gemini-3.5%20Flash--Lite-4285F4?style=flat-square&logo=google&logoColor=white)
![SQLite](https://img.shields.io/badge/Database-SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)
![Chart.js](https://img.shields.io/badge/Charts-Chart.js-FF6384?style=flat-square&logo=chartdotjs&logoColor=white)

A full-stack AI study companion built with **Django**, **SQLite**, and the **Google GenAI SDK (`gemini-3.5-flash-lite`)**. Originally conceived during the JSS Navotthana 24-Hour Hackathon and rebuilt from scratch as **v2** to feature a clean modular architecture, secure server-side AI integration, honest quiz grading, and real-time progress analytics.

---

## Demo & Links

- **Live Demo Video (60–90s):** _[Paste your unlisted YouTube / Google Drive link here]_
- **Source Code:** _[https://github.com/Akshays-2005/EduBuddy-Study-Assistant](https://github.com/Akshays-2005/EduBuddy-Study-Assistant)_

---

## Key Features

- **AI Study Material Generator (`/sm/`)**
  - Generates structured, day-by-day micro-learning plans powered by Gemini AI.
  - Renders Markdown cleanly via `Marked.js` and supports downloadable, ASCII-sanitized PDF notes (`jsPDF`) free of garbled characters.
- **Real-Time Q&A Assistant (`/qa/`)**
  - Interactive chat interface for instant academic explanations.
  - Formats responses with bold headings, lists, and clean typography using `Marked.js`.
- **Dynamic AI Quiz Generator (`/quiz/`)**
  - Creates custom-length multiple-choice quizzes (**1–20 questions**) on any topic.
  - Stores the answer key in the **server-side Django session** so answers are never exposed to the client, grades submissions honestly on the backend, and returns per-question explanations.
- **Focus Timer, Tasks & Smart Break Cycle (`/dashboard/`)**
  - Countdown timer with automatic `POST /api/sessions/` logging to SQLite upon completion (plus a manual **Log Session Now** button).
  - Reminder alarm, task checklist, and guided eye-exercise break popups.
- **Progress Analytics & Profile Stats (`/dashboard/` & `/profile/`)**
  - Live `Chart.js` visualizations: **Study Minutes by Subject** (bar chart) and **Recent Quiz Scores %** (line chart).
  - Profile page displaying aggregated user stats (total study minutes, quizzes completed, and average quiz score) alongside account update controls.

---

## What Changed from v1 → v2

| Area | v1 (Original Hackathon Build) | v2 (Rebuilt Architecture) |
| :--- | :--- | :--- |
| **API Security** | Gemini API keys hardcoded in frontend JS | Keys stored in `.env` and called server-side via a dedicated Django service layer |
| **Quiz Integrity** | Client-side parsing and grading | Structured JSON output + server-side session storage and grading |
| **Architecture** | Mixed logic across scripts | Modular Django app with separated views, ORM models, and `services/gemini_service.py` |
| **Analytics** | No persistent tracking | Relational SQLite models (`StudyPlan`, `StudySession`, `QuizAttempt`) + Chart.js |
| **PDF Export** | Broken emojis & LaTeX symbols in Helvetica | Sanitized ASCII output via `sanitizeForPDF()` for crisp PDFs |
| **UI & UX** | Overlapping profile CSS & raw Markdown | Modern landing page, clean responsive profile layout, and `Marked.js` rendering |

---

## Tech Stack

- **Backend:** Python, Django, SQLite
- **AI Integration:** Google GenAI SDK (`gemini-3.5-flash-lite`) via `studypartner/services/gemini_service.py`
- **Frontend:** HTML5, CSS3, Vanilla JavaScript, Chart.js, Marked.js, jsPDF
- **Security & Auth:** Django Built-in Authentication, CSRF Protection (`X-CSRFToken`), `python-dotenv`

---

## Project Structure

```text
edubuddy-v2/
├── edubuddy_project/          # Django project settings & root URLs
│   ├── settings.py
│   └── urls.py
├── studypartner/              # Core application
│   ├── services/
│   │   └── gemini_service.py  # Dedicated AI service layer (plans, quizzes, Q&A)
│   ├── static/
│   │   ├── css/               # Custom stylesheets
│   │   ├── images/            # Team & UI images
│   │   └── js/                # dashboard.js, qa.js, quiz.js, sm.js
│   ├── templates/
│   │   ├── components/        # msg.html
│   │   ├── dashItems/         # qa.html, quiz.html, sm.html
│   │   ├── main/              # index.html, dashboard.html, profile.html
│   │   └── registration/      # login.html, register.html
│   ├── models.py              # StudyPlan, StudySession, QuizAttempt
│   ├── urls.py                # Page & REST API routes
│   └── views.py               # Auth, pages & REST API endpoints
├── .env.example               # Template for required environment variables
├── .gitignore                 # Excludes .env, db.sqlite3, venv/, __pycache__/
├── manage.py
├── README.md
└── requirements.txt

```
---

## REST API Endpoints

All `/api/*` endpoints require an authenticated session (`@login_required`) and include Django CSRF token protection (`X-CSRFToken`) for `POST` requests.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/plan/` | Generates and saves a study plan via Gemini AI |
| `POST` | `/api/sessions/` | Logs a completed focus study session to SQLite |
| `POST` | `/api/quiz/` | Generates a dynamic MCQ quiz (1–20 questions) and strips answers from response |
| `POST` | `/api/quiz/submit/` | Grades submitted answers server-side and saves a `QuizAttempt` |
| `POST` | `/api/ask/` | Returns a concise academic explanation for live Q&A |
| `GET` | `/api/analytics/` | Returns aggregated study minutes per subject and recent quiz scores |

---

## Database Models

All models link to Django's built-in `User` model via `ForeignKey` with `on_delete=models.CASCADE`:

- **`StudyPlan`** — Stores generated study topics, daily minutes, and AI-generated plan text.
- **`StudySession`** — Logs subject name, duration (minutes), breaks taken, and timestamp.
- **`QuizAttempt`** — Records quiz topic, score, total questions, and completion timestamp.

---

## Local Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/Akshays-2005/EduBuddy-Study-Assistant.git
   cd EduBuddy-Study-Assistant
   ```

2. **Create and activate a virtual environment**
   ```bash
   python -m venv venv
   source venv/bin/activate        # macOS / Linux
   venv\Scripts\activate           # Windows
   ```

3. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

4. **Configure environment variables**
   Create a `.env` file in the project root:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   SECRET_KEY=your_django_secret_key
   DEBUG=True
   ```

5. **Run database migrations & start the server**
   ```bash
   python manage.py migrate
   python manage.py runserver
   ```
   Open **`[http://127.0.0.1:8000/](http://127.0.0.1:8000/)`** in your browser.
---

## Team

- **Bhuvan A** — Backend Developer
- **Sushanth Rai** — AI Developer
- **Akshay S** — Full-Stack / Frontend Developer
