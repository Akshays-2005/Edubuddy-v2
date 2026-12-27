const csrftoken = document.querySelector('[name=csrfmiddlewaretoken]').value;
const chatBox = document.getElementById("chatBox");
const inputContainer = document.getElementById("inputContainer");
const questionInput = document.getElementById("questionInput");
const askButton = document.getElementById("askButton");

function addChatMessage(content, role) {
    const message = document.createElement("div");
    message.classList.add("chat-message", role);
    message.innerHTML = content;
    chatBox.appendChild(message);
    chatBox.scrollTop = chatBox.scrollHeight;
}

async function handleAskQuestion() {
    const question = questionInput.value.trim();
    if (!question) {
        alert("Please enter a question!");
        return;
    }

    if (chatBox.style.display === "none") {
        chatBox.style.display = "block";
        inputContainer.classList.add("move-input-bottom");
    }

    addChatMessage(`<strong>You:</strong> ${question}`, "user");
    questionInput.value = "";
    askButton.disabled = true;

    const thinkingMessage = document.createElement("div");
    thinkingMessage.classList.add("chat-message", "bot");
    thinkingMessage.innerText = "⏳ Thinking...";
    chatBox.appendChild(thinkingMessage);
    chatBox.scrollTop = chatBox.scrollHeight;

    try {
        const res = await fetch("/api/ask/", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": csrftoken,
            },
            body: JSON.stringify({ context: "Academic study", question }),
        });
        const data = await res.json();
        thinkingMessage.remove();
        if (!res.ok) throw new Error(data.error || "Request failed");
        const formattedAnswer = typeof marked !== "undefined"
            ? marked.parse(data.answer)
            : data.answer;
        addChatMessage(`<strong>EduBuddy:</strong><br>${formattedAnswer}`, "bot");

    } catch (err) {
        thinkingMessage.remove();
        addChatMessage(`<strong>EduBuddy:</strong> Error: ${err.message}`, "bot");
    }

    askButton.disabled = false;
}

askButton.addEventListener("click", handleAskQuestion);
questionInput.addEventListener("keypress", function (event) {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        handleAskQuestion();
    }
});
