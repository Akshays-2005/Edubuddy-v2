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

function cleanPdfText(text) {
    return text
        .replace(/\$\$([\s\S]*?)\$\$/g, (_, eq) => eq.trim())
        .replace(/\$([^$]+)\$/g, "$1")
        .replace(/\\hat\{([^}]+)\}/g, "$1^")
        .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "($1)/($2)")
        .replace(/\\sum_\{([^}]+)\}\^\{([^}]+)\}/g, "sum($1 to $2)")
        .replace(/\\rightarrow|→/g, "->")
        .replace(/\\leftarrow|←/g, "<-")
        .replace(/\\times/g, "x")
        .replace(/•/g, "-")
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/[–—]/g, "-")
        .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "")
        .replace(/[ \t]{2,}/g, " ")
        .trim();
}

document.getElementById("downloadBtn").addEventListener("click", () => {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
    const contentEl = document.getElementById("studyContent");
    const topic = cleanPdfText(document.getElementById("topicInput").value.trim()) || "Study_Material";
    const mode = document.getElementById("materialMode")?.value || "notes";
    const label = mode === "plan" ? "Study Plan" : "Study Notes";

    const pageWidth = 210;
    const marginX = 14;
    const maxWidth = pageWidth - marginX * 2;
    const bottomLimit = 282;
    let y = 18;

    const ensureSpace = (needed = 8) => {
        if (y + needed > bottomLimit) {
            doc.addPage();
            y = 16;
        }
    };

    const writeWrapped = (text, { size = 10.5, style = "normal", font = "helvetica", color = [30, 41, 59], indent = 0, lineHeight = 5.6, spaceAfter = 2.5 } = {}) => {
        const cleaned = cleanPdfText(text);
        if (!cleaned) return;
        doc.setFont(font, style);
        doc.setFontSize(size);
        doc.setTextColor(color[0], color[1], color[2]);

        const lines = doc.splitTextToSize(cleaned, maxWidth - indent);
        lines.forEach((line) => {
            ensureSpace(lineHeight + 1);
            doc.text(line, marginX + indent, y);
            y += lineHeight;
        });
        y += spaceAfter;
    };

    // Title Banner
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text(`${label}: ${topic}`, marginX, y);
    y += 4;
    doc.setDrawColor(14, 165, 233);
    doc.setLineWidth(0.7);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 8;

    // Render each block element with proper hierarchy
    const renderNode = (node) => {
        const tag = node.tagName?.toLowerCase();
        if (!tag) return;

        if (tag === "h1") {
            y += 3;
            writeWrapped(node.innerText, { size: 15, style: "bold", color: [15, 23, 42], lineHeight: 7, spaceAfter: 3 });
        } else if (tag === "h2") {
            y += 3;
            writeWrapped(node.innerText, { size: 13, style: "bold", color: [15, 23, 42], lineHeight: 6.5, spaceAfter: 2.5 });
        } else if (tag === "h3" || tag === "h4") {
            y += 2;
            writeWrapped(node.innerText, { size: 11.5, style: "bold", color: [3, 105, 161], lineHeight: 6, spaceAfter: 2 });
        } else if (tag === "p") {
            const strong = node.querySelector("strong");
            const fullText = node.innerText.trim();
            if (strong && fullText.startsWith(strong.innerText.trim()) && fullText.length > strong.innerText.length) {
                const lead = cleanPdfText(strong.innerText.trim());
                const rest = cleanPdfText(fullText.slice(strong.innerText.length).trim());
                writeWrapped(`${lead} ${rest}`, { size: 10.5, style: "normal", lineHeight: 5.5, spaceAfter: 2.5 });
            } else {
                writeWrapped(fullText, { size: 10.5, style: "normal", lineHeight: 5.5, spaceAfter: 2.5 });
            }
        } else if (tag === "ul" || tag === "ol") {
            const items = Array.from(node.children).filter((c) => c.tagName?.toLowerCase() === "li");
            items.forEach((li, idx) => {
                const bullet = tag === "ol" ? `${idx + 1}.` : "-";
                writeWrapped(`${bullet} ${li.innerText.trim()}`, {
                    size: 10.2,
                    style: "normal",
                    indent: 4,
                    lineHeight: 5.4,
                    spaceAfter: 1.8,
                });
            });
            y += 1.5;
        } else if (tag === "pre") {
            const codeText = (node.innerText || "").replace(/\t/g, "    ").split("\n");
            doc.setFont("courier", "normal");
            doc.setFontSize(9);
            doc.setTextColor(15, 23, 42);
            const wrappedLines = [];
            codeText.forEach((rawLine) => {
                const cleanedLine = rawLine.replace(/[^\x20-\x7E]/g, "");
                const split = doc.splitTextToSize(cleanedLine || " ", maxWidth - 8);
                wrappedLines.push(...split);
            });
            const blockHeight = wrappedLines.length * 4.5 + 6;
            ensureSpace(Math.min(blockHeight, 40));
            doc.setFillColor(241, 245, 249);
            doc.setDrawColor(226, 232, 240);
            doc.roundedRect(marginX, y - 3.5, maxWidth, blockHeight, 2, 2, "FD");
            wrappedLines.forEach((line) => {
                ensureSpace(5);
                doc.text(line, marginX + 4, y + 1);
                y += 4.5;
            });
            y += 6;
        } else if (tag === "hr") {
            ensureSpace(5);
            doc.setDrawColor(226, 232, 240);
            doc.setLineWidth(0.3);
            doc.line(marginX, y, pageWidth - marginX, y);
            y += 4;
        } else {
            Array.from(node.children).forEach(renderNode);
        }
    };

    Array.from(contentEl.children).forEach(renderNode);

    const safeFileName = topic.replace(/[^a-zA-Z0-9_-]+/g, "_");
    doc.save(`${safeFileName}_${mode === "plan" ? "Study_Plan" : "Study_Notes"}.pdf`);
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

// Auto-load saved material (or auto-generate if none exists) on Quick Review
const smParams = new URLSearchParams(window.location.search);
const smUrlTopic = smParams.get("topic");
const smUrlMode = smParams.get("mode");

if (smUrlMode) {
    const modeSelect = document.getElementById("materialMode");
    if (modeSelect) modeSelect.value = smUrlMode;
}

if (smUrlTopic) {
    const topicInput = document.getElementById("topicInput");
    if (topicInput) topicInput.value = smUrlTopic;

    (async () => {
        try {
            const modeSelect = document.getElementById("materialMode");
            const activeMode = modeSelect ? modeSelect.value : "notes";
            const res = await fetch(
                `/api/plan/latest/?topic=${encodeURIComponent(smUrlTopic)}&mode=${encodeURIComponent(activeMode)}`
            );
            const data = await res.json();

            if (data.found) {
                const studyContent = document.getElementById("studyContent");
                const outputSection = document.getElementById("outputSection");
                const downloadBtn = document.getElementById("downloadBtn");
                const savedBadge = document.getElementById("savedBadge");
                if (modeSelect && data.mode) modeSelect.value = data.mode;
                studyContent.innerHTML = typeof marked !== "undefined"
                    ? marked.parse(data.ai_plan_text)
                    : data.ai_plan_text;
                outputSection.style.display = "block";
                downloadBtn.style.display = "inline-block";
                if (savedBadge) savedBadge.style.display = "inline-block";
            } else {
                // No saved notes/plan for this topic yet — generate automatically
                generateStudyMaterial();
            }
        } catch (err) {
            console.error("Could not load saved material:", err);
        }
    })();
}
