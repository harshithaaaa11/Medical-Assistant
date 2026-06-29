// =================== ENSURE VALID LOCALSTORAGE FOR MEDICINES ===================
(function() {
  try {
    let raw = localStorage.getItem("medicines");
    if (!raw || typeof raw !== "string" || raw.trim() === "" || raw.trim().startsWith("<") || raw.trim() === "undefined") {
      localStorage.removeItem("medicines");
      localStorage.setItem("medicines", "[]");
      return;
    }
    let parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localStorage.removeItem("medicines");
      localStorage.setItem("medicines", "[]");
    }
  } catch {
    localStorage.removeItem("medicines");
    localStorage.setItem("medicines", "[]");
  }
})();

// =================== REGISTER ===================
const registerForm = document.getElementById("registerForm");
if (registerForm) {
  registerForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    const name = document.getElementById("name").value;
    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    try {
      const res = await fetch("http://localhost:3000/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password })
      });

      const data = await res.json();
      if (!res.ok) return alert("❌ " + data.message);
      alert("✅ Registration successful!");
      window.location.href = "login.html";
    } catch (err) {
      console.error("Registration error:", err);
      alert("Registration failed. Try again.");
    }
  });
}

// =================== LOGIN ===================
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value;
    const password = document.getElementById("loginPassword").value;

    try {
      const res = await fetch("http://localhost:3000/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();
      if (!res.ok) return alert("❌ " + data.message);

      localStorage.setItem("token", data.token);
      const payload = JSON.parse(atob(data.token.split(".")[1]));
      localStorage.setItem("user", JSON.stringify({ name: payload.name, email: payload.email }));

      alert("✅ Login successful!");
      window.location.href = "dashboard.html";
    } catch (err) {
      console.error("Login error:", err);
      alert("Login failed. Please try again.");
    }
  });
}

// =================== SHOW USER ON DASHBOARD ===================
if (document.getElementById("userName")) {
  const user = JSON.parse(localStorage.getItem("user"));
  if (!user) return (window.location.href = "login.html");
  document.getElementById("userName").textContent = user.name;
}

function logout() {
  localStorage.clear();
  window.location.href = "login.html";
}

// =================== DISPLAY MEDICINES + SEND EMAIL ===================
if (document.getElementById("reminderList")) {
  const list = document.getElementById("reminderList");
  let meds = [];
  try {
    meds = JSON.parse(localStorage.getItem("medicines")) || [];
    if (!Array.isArray(meds)) meds = [];
  } catch (e) { meds = []; }

  if (!meds.length) {
    list.innerHTML = "<p>No reminders yet.</p>";
  } else {
    list.innerHTML = meds.map((m, index) =>
      `<div class="medicine-card" data-index="${index}" onclick="openMedicine(${index})">
        <strong>${m.name}</strong><br>
        🕑 ${m.time}
        <button onclick="event.stopPropagation(); editMedicine(${index})">Edit</button>
        <button onclick="event.stopPropagation(); deleteMedicine(${index})">Delete</button>
      </div>`).join("");

    const emailBtn = document.getElementById("sendEmail");
    if (emailBtn) {
      emailBtn.onclick = async () => {
        const user = JSON.parse(localStorage.getItem("user"));
        if (!user || !user.email) return alert("User not logged in");
        try {
          const res = await fetch("http://localhost:3000/send-reminders", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${localStorage.getItem("token")}`
            },
            body: JSON.stringify({ email: user.email, reminders: meds })
          });
          const result = await res.json();
          if (!res.ok) return alert("❌ " + result.message);
          alert("📧 Reminder email sent!");
        } catch (err) {
          console.error("Send email failed:", err);
          alert("❌ Failed to send email");
        }
      };
    }
  }
}

function openMedicine(index) {
  localStorage.setItem("viewIndex", index);
  window.location.href = "medicine.html";
}

function deleteMedicine(index) {
  const meds = JSON.parse(localStorage.getItem("medicines")) || [];
  meds.splice(index, 1);
  localStorage.setItem("medicines", JSON.stringify(meds));
  location.reload();
}

function editMedicine(index) {
  localStorage.setItem("editIndex", index);
  window.location.href = "add.html";
}

// =================== CALENDAR ===================
function generateCalendar() {
  const calendar = document.getElementById("calendar");
  if (!calendar) return;

  const today = new Date();
  const currentDay = today.getDay();
  const week = [];

  for (let i = 0; i < 7; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() - currentDay + i);
    const dayName = date.toLocaleDateString("en-US", { weekday: "short" });
    const isToday = date.toDateString() === today.toDateString();

    week.push(`<div class="day ${isToday ? "selected" : ""}">${dayName}<br><span>${date.getDate()}</span></div>`);
  }

  calendar.innerHTML = week.join("");
}

// =================== ALARMS ===================
function checkAlarms() {
  const alarms = JSON.parse(localStorage.getItem("alarms")) || [];
  const now = new Date();
  const currentTime = now.toTimeString().slice(0, 5);

  alarms.forEach((alarm, index) => {
    if (alarm.time === currentTime && !alarm.triggered) {
      playAlarm(alarm.med, index);
    }
  });
}

function playAlarm(medName, index) {
  const audio = new Audio("alarm.mp3");
  audio.play().catch(() => {
    alert(`🔇 Alarm blocked. Time for ${medName}`);
  });
  if (navigator.vibrate) navigator.vibrate([300, 100, 300]);

  const snooze = confirm(`⏰ It's time for ${medName}!\nClick OK to Snooze 5 min.`);
  const alarms = JSON.parse(localStorage.getItem("alarms")) || [];

  if (snooze) {
    let [hh, mm] = alarms[index].time.split(":").map(Number);
    const snoozed = new Date();
    snoozed.setHours(hh);
    snoozed.setMinutes(mm + 5);
    alarms[index].time = snoozed.toTimeString().slice(0, 5);
    alarms[index].triggered = false;
  } else {
    alarms[index].triggered = true;
  }
  localStorage.setItem("alarms", JSON.stringify(alarms));
}

function playTestSound() {
  const audio = new Audio("alarm.mp3");
  audio.play().catch(() => alert("🔇 Sound blocked. Click page and retry."));
  if (navigator.vibrate) navigator.vibrate([300, 100, 300]);
}

setInterval(checkAlarms, 60000);
generateCalendar();
checkAlarms();
