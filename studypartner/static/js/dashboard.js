document.addEventListener("DOMContentLoaded", function () {
    const csrftoken = document.querySelector("[name=csrfmiddlewaretoken]")?.value || "";
    const timerElement = document.getElementById("timer");
    const countdownDisplay = document.getElementById("minuteCountdown");
    const reminderDisplay = document.getElementById("countdown");

    let studyTimeout, breakTimeout, reminderInterval, countdownInterval;
    let exerciseIndex = 0;
    let breaksTaken = 0;
    let sessionsChartObj = null;
    let quizChartObj = null;

    const studyDuration = 25; // minutes
    const breakDuration = 5;  // minutes

    const exercises = [
        { instruction: "👀 Look far away (20 feet) for 20 seconds.", gif: "https://www.lenstore.co.uk/research/eye-yoga/img/card3.gif" },
        { instruction: "🔄 Slowly roll your eyes in a circular motion (5 times each direction).", gif: "https://d2pmylrgugb0ux.cloudfront.net/uploads/2019/08/eye_roll_right.gif" },
        { instruction: "👁 Blink quickly for 10 seconds to refresh your eyes.", gif: "https://www.lenstore.co.uk/research/eye-yoga/img/card2.gif" },
        { instruction: "😌 Close your eyes and relax for 10 seconds.", gif: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT1xyZjZiE0wRAU7dSzm-hD25ijOjqmnV_a-Q&s" }
    ];

    async function loadAnalytics() {
        try {
            const res = await fetch("/api/analytics/");
            if (!res.ok) return;
            const data = await res.json();

            const sCtx = document.getElementById("sessionsChart").getContext("2d");
            if (sessionsChartObj) sessionsChartObj.destroy();
            sessionsChartObj = new Chart(sCtx, {
                type: "bar",
                data: {
                    labels: data.sessions.map((s) => s.subject),
                    datasets: [{
                        label: "Minutes",
                        data: data.sessions.map((s) => s.total_minutes),
                        backgroundColor: "#54d0e8",
                        borderRadius: 6,
                    }],
                },
                options: { responsive: true, plugins: { legend: { display: false } } },
            });

            const qCtx = document.getElementById("quizChart").getContext("2d");
            if (quizChartObj) quizChartObj.destroy();
            quizChartObj = new Chart(qCtx, {
                type: "line",
                data: {
                    labels: data.quizzes.map((q) => q.topic),
                    datasets: [{
                        label: "Score (%)",
                        data: data.quizzes.map((q) => q.percent),
                        borderColor: "#34495e",
                        backgroundColor: "rgba(84, 208, 232, 0.25)",
                        fill: true,
                        tension: 0.3,
                    }],
                },
                options: {
                    responsive: true,
                    scales: { y: { min: 0, max: 100 } },
                    plugins: { legend: { display: false } },
                },
            });
        } catch (err) {
            console.warn("Analytics load failed:", err);
        }
    }

    async function logStudySession() {
        const subject = document.getElementById("sessionSubject").value.trim() || "General Study";
        const duration = parseInt(document.getElementById("minutesInput").value || "25", 10);
        if (duration <= 0) {
            countdownDisplay.innerText = "⛔ Enter a valid duration!";
            return;
        }
        try {
            const res = await fetch("/api/sessions/", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRFToken": csrftoken,
                },
                body: JSON.stringify({
                    subject,
                    duration_minutes: duration,
                    breaks_taken: breaksTaken,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to log session");
            countdownDisplay.innerText = `✅ Logged ${duration} min for "${subject}"!`;
            loadAnalytics();
        } catch (err) {
            countdownDisplay.innerText = `❌ Error: ${err.message}`;
        }
    }

    function startStudyTimer() {
        if (!timerElement) return;
        timerElement.innerText = `⏳ Studying for ${studyDuration} minutes...`;
        clearTimeout(studyTimeout);
        clearTimeout(breakTimeout);
        studyTimeout = setTimeout(() => takeBreakOrExercise(), studyDuration * 60 * 1000);
    }

    function takeBreakOrExercise() {
        breaksTaken++;
        const choice = confirm("⏳ Time to take a break!\n\nDo you want to do an eye exercise?");
        if (choice) {
            exerciseIndex = 0;
            document.getElementById("exercisePopup").style.display = "block";
            showExerciseStep();
        } else {
            alert("🛑 Take a 5-minute break! Walk around, stretch, and relax.");
            startBreakTimer();
        }
    }

    function showExerciseStep() {
        if (exerciseIndex < exercises.length) {
            document.getElementById("exerciseInstruction").innerText = exercises[exerciseIndex].instruction;
            document.getElementById("exerciseGif").src = exercises[exerciseIndex].gif;
        } else {
            document.getElementById("exercisePopup").style.display = "none";
            alert("✅ Eye exercises completed! Now, take a short break.");
            startBreakTimer();
        }
    }

    function nextInstruction() {
        exerciseIndex++;
        showExerciseStep();
    }

    function startBreakTimer() {
        if (!timerElement) return;
        timerElement.innerText = `🛑 Taking a break for ${breakDuration} minutes...`;
        breakTimeout = setTimeout(() => {
            alert("✅ Break over! Time to get back to studying!");
            startStudyTimer();
        }, breakDuration * 60 * 1000);
    }

    function setReminderTime() {
        if (!reminderDisplay) return;
        clearInterval(reminderInterval);
        const timeValue = document.getElementById("timeInput").value;
        if (!timeValue) {
            reminderDisplay.innerText = "⛔ Please select a valid time!";
            return;
        }
        const selectedTime = new Date();
        const [hours, minutes] = timeValue.split(":");
        selectedTime.setHours(hours, minutes, 0, 0);
        if (selectedTime < new Date()) {
            reminderDisplay.innerText = "⛔ Time must be in the future!";
            return;
        }
        reminderDisplay.innerText = `⏰ Reminder set for ${timeValue}`;
        reminderInterval = setInterval(() => {
            if (new Date() >= selectedTime) {
                clearInterval(reminderInterval);
                reminderDisplay.innerText = "⏰ Time's up!";
                playAlarmSound();
                alert("🔔 Reminder Alert: Your time is up!");
            }
        }, 1000);
    }

    function startCountdownTimer() {
        if (!countdownDisplay) return;
        clearInterval(countdownInterval);
        const minutes = parseInt(document.getElementById("minutesInput").value, 10);
        if (!minutes || minutes <= 0) {
            countdownDisplay.innerText = "⛔ Please enter a valid time!";
            return;
        }
        const targetTime = Date.now() + minutes * 60000;
        countdownInterval = setInterval(() => {
            const timeDiff = targetTime - Date.now();
            if (timeDiff <= 0) {
                clearInterval(countdownInterval);
                countdownDisplay.innerText = "⏰ Time's up! Logging session...";
                playAlarmSound();
                breaksTaken++;
                logStudySession();
                return;
            }
            const mins = Math.floor(timeDiff / 60000);
            const secs = Math.floor((timeDiff % 60000) / 1000);
            countdownDisplay.innerText = `⏳ ${mins}m ${secs}s remaining`;
        }, 1000);
    }

    function addTask() {
        const input = document.getElementById("taskInput");
        const taskText = input.value.trim();
        if (!taskText) return;
        const li = document.createElement("li");
        li.innerHTML = `
            <input type="checkbox" onclick="removeTask(this)">
            <span>${taskText}</span>
            <button class="delete-btn" onclick="deleteTask(this)">X</button>
        `;
        document.getElementById("taskList").appendChild(li);
        input.value = "";
    }

    function deleteTask(button) { button.parentElement.remove(); }
    function removeTask(checkbox) { setTimeout(() => checkbox.parentElement.remove(), 300); }
    function playAlarmSound() {
        const alarm = document.getElementById("alarmSound");
        if (alarm) alarm.play().catch(() => { });
    }

    window.startStudyTimer = startStudyTimer;
    window.nextInstruction = nextInstruction;
    window.setReminderTime = setReminderTime;
    window.startCountdownTimer = startCountdownTimer;
    window.logStudySession = logStudySession;
    window.addTask = addTask;
    window.deleteTask = deleteTask;
    window.removeTask = removeTask;

    loadAnalytics();
});
