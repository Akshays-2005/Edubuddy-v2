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
