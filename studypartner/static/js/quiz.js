const csrftoken = document.querySelector('[name=csrfmiddlewaretoken]').value;
let currentQuestions = [];

async function generateQuiz() {
    const topic = document.getElementById("quizTopic").value.trim();
    const numQuestions = parseInt(document.getElementById("numQuestions").value, 10) || 5;

    if (!topic) {
        alert("Enter a topic to generate a quiz!");
        return;
    }
    if (numQuestions < 1 || numQuestions > 20) {
        alert("Enter a number of questions between 1 and 20.");
        return;
    }

    const btn = document.getElementById("generateQuizBtn");
    const quizSection = document.getElementById("quizSection");
    const quizResult = document.getElementById("quizResult");

    btn.disabled = true;
    quizResult.style.display = "none";
    quizSection.style.display = "block";
    quizSection.innerHTML = "⏳ Generating quiz...";

    try {
        const res = await fetch("/api/quiz/", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": csrftoken,
            },
            body: JSON.stringify({ topic, num_questions: numQuestions }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to generate quiz");
        currentQuestions = data.questions;
        displayQuiz(currentQuestions);
    } catch (error) {
        quizSection.innerHTML = `Error generating quiz: ${error.message}`;
    } finally {
        btn.disabled = false;
    }
}

function displayQuiz(questions) {
    const quizContainer = document.getElementById("quizSection");
    quizContainer.innerHTML = "";

    questions.forEach((q) => {
        const questionBlock = document.createElement("div");
        questionBlock.classList.add("question-block");
        const optionsHTML = q.options.map((option, i) => `
            <label class="option-label">
                <input type="radio" name="question-${q.index}" value="${i}">
                ${option}
            </label>`).join("");

        questionBlock.innerHTML = `
            <h3>${q.index + 1}. ${q.question}</h3>
            ${optionsHTML}
            <p id="feedback-${q.index}" style="margin-top: 8px; font-size: 14px;"></p>
        `;
        quizContainer.appendChild(questionBlock);
    });

    const submitBtn = document.createElement("button");
    submitBtn.classList.add("submit-btn");
    submitBtn.innerText = "Submit Quiz";
    submitBtn.addEventListener("click", handleSubmitQuiz);
    quizContainer.appendChild(submitBtn);
}

async function handleSubmitQuiz() {
    const answers = currentQuestions.map((q) => {
        const selected = document.querySelector(`input[name="question-${q.index}"]:checked`);
        return selected ? parseInt(selected.value, 10) : -1;
    });

    try {
        const res = await fetch("/api/quiz/submit/", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": csrftoken,
            },
            body: JSON.stringify({ answers }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Submit failed");

        const resultBox = document.getElementById("quizResult");
        resultBox.innerHTML = `🎉 Your Score: ${data.score} / ${data.total_questions}`;
        resultBox.style.display = "block";

        data.feedback.forEach((f) => {
            const el = document.getElementById(`feedback-${f.index}`);
            el.style.color = f.is_correct ? "green" : "red";
            el.textContent = (f.is_correct ? "✅ Correct! " : "❌ Incorrect. ") + f.explanation;
        });
    } catch (err) {
        alert("Error grading quiz: " + err.message);
    }
}

document.getElementById("generateQuizBtn").addEventListener("click", generateQuiz);
document.getElementById("quizTopic").addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
        e.preventDefault();
        generateQuiz();
    }
});

function displayReviewQuiz(data) {
    const quizContainer = document.getElementById("quizSection");
    const resultBox = document.getElementById("quizResult");
    quizContainer.style.display = "block";
    quizContainer.innerHTML = "";

    resultBox.style.display = "block";
    resultBox.innerHTML = `📝 Reviewing attempt from ${data.attempted_at} — Score: ${data.score} / ${data.total_questions}`;

    data.questions.forEach((q) => {
        const block = document.createElement("div");
        block.classList.add("question-card");

        const optionsHTML = q.options.map((opt, i) => {
            const isCorrectOpt = i === q.correct_index;
            const isSelected = i === q.selected;
            let bg = "#ffffff";
            let border = "#e2e8f0";
            let tag = "";
            if (isCorrectOpt) {
                bg = "#dcfce7";
                border = "#22c55e";
                tag = " ✅ Correct Answer";
            } else if (isSelected && !isCorrectOpt) {
                bg = "#fee2e2";
                border = "#ef4444";
                tag = " ❌ Your Answer";
            }
            return `<div style="padding: 9px 12px; margin-top: 6px; border-radius: 8px; border: 1px solid ${border}; background: ${bg}; font-size: 14px;">
                ${opt}${tag}
            </div>`;
        }).join("");

        block.innerHTML = `
            <h3 style="margin-bottom: 8px; font-size: 15px;">${q.index + 1}. ${q.question}</h3>
            ${optionsHTML}
            <p style="margin-top: 10px; font-size: 13.5px; color: #334155;"><strong>Explanation:</strong> ${q.explanation}</p>
        `;
        quizContainer.appendChild(block);
    });

    const retakeBtn = document.createElement("button");
    retakeBtn.classList.add("btn");
    retakeBtn.style.marginTop = "16px";
    retakeBtn.innerText = "🔁 Retake This Exact Quiz";
    retakeBtn.addEventListener("click", () => {
        window.location.href = `/quiz/?retake=${data.attempt_id}&topic=${encodeURIComponent(data.topic)}`;
    });
    quizContainer.appendChild(retakeBtn);
}

const urlParams = new URLSearchParams(window.location.search);
const reviewId = urlParams.get("review");
const retakeId = urlParams.get("retake");
const quizUrlTopic = urlParams.get("topic");

if (quizUrlTopic) {
    const quizTopic = document.getElementById("quizTopic");
    if (quizTopic) quizTopic.value = quizUrlTopic;
}

if (reviewId) {
    const genControls = document.getElementById("generatorControls");
    if (genControls) genControls.style.display = "none";
    const historyCard = document.getElementById("quizHistoryCard");
    if (historyCard) historyCard.style.display = "none";


    fetch(`/api/quiz/attempt/${reviewId}/?mode=review`)
        .then((r) => r.json())
        .then((data) => {
            if (data.error) throw new Error(data.error);
            displayReviewQuiz(data);
        })
        .catch((err) => {
            const quizSection = document.getElementById("quizSection");
            quizSection.style.display = "block";
            quizSection.innerHTML = `Could not load review: ${err.message}`;
        });
} else if (retakeId) {
    const genControls = document.getElementById("generatorControls");
    if (genControls) genControls.style.display = "none";

    fetch(`/api/quiz/attempt/${retakeId}/?mode=retake`)
        .then((r) => r.json())
        .then((data) => {
            if (data.error) throw new Error(data.error);
            currentQuestions = data.questions;
            const quizSection = document.getElementById("quizSection");
            const quizResult = document.getElementById("quizResult");
            quizResult.style.display = "block";
            quizResult.innerHTML = `🔁 Retaking your previous quiz (Last score: ${data.previous_score} / ${data.total_questions})`;
            quizSection.style.display = "block";
            displayQuiz(currentQuestions);
        })
        .catch((err) => {
            const quizSection = document.getElementById("quizSection");
            quizSection.style.display = "block";
            quizSection.innerHTML = `Could not load retake quiz: ${err.message}`;
        });
}

