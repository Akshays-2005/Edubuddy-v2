const csrftoken = document.querySelector('[name=csrfmiddlewaretoken]').value;

function sanitizeForPDF(text) {
    return text
        // Convert common LaTeX / Unicode symbols to plain ASCII
        .replace(/\$\\rightarrow\$|\\rightarrow|→/g, "->")
        .replace(/\$\\leftarrow\$|\\leftarrow|←/g, "<-")
        .replace(/•/g, "-")
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/[–—]/g, "-")
        // Strip remaining emojis and non-ASCII characters unsupported by Helvetica
        .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "")
        // Clean up extra spaces left behind
        .replace(/[ \t]{2,}/g, " ")
        .trim();
}

document.getElementById("downloadBtn").addEventListener("click", () => {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });

    const rawText = document.getElementById("studyContent").innerText;
    const studyText = sanitizeForPDF(rawText);
    const topic = sanitizeForPDF(document.getElementById("topicInput").value.trim()) || "Study_Material";

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(`Study Material: ${topic}`, 12, 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);

    const splitText = doc.splitTextToSize(studyText, 185);
    let y = 24;
    splitText.forEach((line) => {
        if (y + 7 > 282) {
            doc.addPage();
            y = 14;
        }
        doc.text(line, 12, y);
        y += 6.5;
    });

    doc.save(`${topic}_Study_Material.pdf`);
});


async function generateStudyMaterial() {
    const topic = document.getElementById("topicInput").value.trim();
    const mode = document.getElementById("materialMode")?.value || "notes";
    const outputSection = document.getElementById("outputSection");
    const studyContent = document.getElementById("studyContent");
    const loadingMessage = document.getElementById("loadingMessage");
    const downloadBtn = document.getElementById("downloadBtn");
    const savedBadge = document.getElementById("savedBadge");

    if (!topic) {
        alert("Please enter a topic!");
        return;
    }

    loadingMessage.style.display = "block";
    outputSection.style.display = "none";
    studyContent.innerHTML = "";
    downloadBtn.style.display = "none";
    if (savedBadge) savedBadge.style.display = "none";

    try {
        const res = await fetch("/api/plan/", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": csrftoken,
            },
            body: JSON.stringify({ subject: topic, goal_topic: topic, daily_minutes: 30, mode }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to generate material");

        studyContent.innerHTML = typeof marked !== "undefined"
            ? marked.parse(data.ai_plan_text)
            : data.ai_plan_text;

        outputSection.style.display = "block";
        downloadBtn.style.display = "inline-block";
    } catch (error) {
        studyContent.innerHTML = `Error generating content: ${error.message}`;
        outputSection.style.display = "block";
    } finally {
        loadingMessage.style.display = "none";
    }
}

document.getElementById("generateBtn").addEventListener("click", generateStudyMaterial);

// Auto-load saved notes on "Quick Review" link from dashboard
const smUrlTopic = new URLSearchParams(window.location.search).get("topic");
if (smUrlTopic) {
    const topicInput = document.getElementById("topicInput");
    if (topicInput) topicInput.value = smUrlTopic;

    (async () => {
        try {
            const res = await fetch(`/api/plan/latest/?topic=${encodeURIComponent(smUrlTopic)}`);
            const data = await res.json();
            if (data.found) {
                const studyContent = document.getElementById("studyContent");
                const outputSection = document.getElementById("outputSection");
                const downloadBtn = document.getElementById("downloadBtn");
                const savedBadge = document.getElementById("savedBadge");
                const modeSelect = document.getElementById("materialMode");
                if (modeSelect && data.mode) modeSelect.value = data.mode;
                studyContent.innerHTML = typeof marked !== "undefined"
                    ? marked.parse(data.ai_plan_text)
                    : data.ai_plan_text;
                outputSection.style.display = "block";
                downloadBtn.style.display = "inline-block";
                if (savedBadge) savedBadge.style.display = "inline-block";
            }
        } catch (err) {
            console.error("Could not load saved notes:", err);
        }
    })();
}

