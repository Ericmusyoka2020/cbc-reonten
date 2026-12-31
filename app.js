const API_BASE = window.MARKBOOK_API_BASE || document.querySelector('meta[name="markbook-api-base"]')?.content || window.location.origin;
let token = localStorage.getItem("markbook_token");
const authView = document.getElementById("authView");
const appView = document.getElementById("appView");

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || "Request failed.");
  return data;
}

function showApp(show) {
  authView.classList.toggle("hidden", show);
  appView.classList.toggle("hidden", !show);
}

document.querySelectorAll("[data-auth-tab]").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll("[data-auth-tab]").forEach((item) => item.classList.remove("active"));
  button.classList.add("active");
  document.getElementById("loginForm").classList.toggle("hidden", button.dataset.authTab !== "login");
  document.getElementById("registerForm").classList.toggle("hidden", button.dataset.authTab !== "register");
}));

const authStatus = document.getElementById("authStatus");
document.getElementById("loginForm").addEventListener("submit", async (event) => {
  event.preventEvent?.();
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  authStatus.textContent = "Signing in...";
  try {
    const data = await api("/api/teacher/login", { method: "POST", body: JSON.stringify({ phone: form.get("phone"), password: form.get("password") }) });
    token = data.token;
    localStorage.setItem("markbook_token", token);
    await initializeApp();
  } catch (error) { authStatus.textContent = error.message; }
});

document.getElementById("registerForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  authStatus.textContent = "Creating account...";
  try {
    await api("/api/teacher/register", { method: "POST", body: JSON.stringify(Object.fromEntries(form)) });
    authStatus.textContent = "Account created. Sign in to start your trial.";
    document.querySelector('[data-auth-tab="login"]').click();
  } catch (error) { authStatus.textContent = error.message; }
});

function openView(name) {
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === name));
  const view = document.getElementById(`${name}View`);
  if (view) view.classList.add("active");
  document.querySelector(".sidebar").classList.remove("open");
}

document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => openView(button.dataset.view)));
document.querySelectorAll("[data-view-link]").forEach((button) => button.addEventListener("click", () => openView(button.dataset.viewLink)));
document.getElementById("quickSms").addEventListener("click", () => openView("sms"));

document.getElementById("menuBtn").addEventListener("click", () => document.querySelector(".sidebar").classList.toggle("open"));
document.getElementById("logoutBtn").addEventListener("click", async () => {
  try { await api("/api/auth/logout", { method: "POST", body: "{}" }); } catch {}
  token = null; localStorage.removeItem("markbook_token"); showApp(false);
});

async function loadDashboard() {
  const data = await api("/api/teacher/dashboard");
  document.getElementById("studentMetric").textContent = data.metrics.students;
  document.getElementById("classMetric").textContent = data.metrics.classes;
  document.getElementById("attendanceMetric").textContent = data.metrics.attendance_today;
  document.getElementById("smsMetric").textContent = data.metrics.sms_sent;
  const trialEnd = data.account.trial_end ? new Date(data.account.trial_end) : null;
  const remaining = trialEnd ? Math.max(0, Math.ceil((trialEnd - Date.now()) / 86400000)) : 0;
  document.getElementById("trialLabel").textContent = trialEnd ? `${remaining} trial days remaining` : data.account.status;
  document.getElementById("accountBadge").textContent = data.account.status === "trial" ? "Trial" : data.account.status;
  document.getElementById("accountStatus").innerHTML = `<strong>${data.account.status === "trial" ? "Free trial active" : data.account.status}</strong><p>${trialEnd ? `Expires ${trialEnd.toLocaleDateString()}` : "Account status"}</p>`;
}

async function loadStudents() {
  const data = await api("/api/teacher/students");
  const tbody = document.getElementById("studentsTable");
  document.getElementById("studentCount").textContent = `${data.items.length} record${data.items.length === 1 ? "" : "s"}`;
  tbody.innerHTML = data.items.length ? data.items.map((student) => `<tr><td>${student.admission_number || "-"}</td><td><strong>${escapeHtml(student.name)}</strong></td><td>${student.gender || "-"}</td><td>${escapeHtml(student.guardian_name || "-")}<br><small>${student.guardian_phone || ""}</small></td><td>${student.status}</td></tr>`).join("") : '<tr><td colspan="5" class="empty-row">No students found</td></tr>';
  document.getElementById("recentStudents").innerHTML = data.items.length ? data.items.slice(0, 5).map((student) => `<div class="attendance-row"><strong>${escapeHtml(student.name)}</strong><small>${student.admission_number || "No admission"}</small></div>`).join("") : '<p class="list-empty">No student records yet</p>';
}

async function loadClasses() {
  const data = await api("/api/teacher/classes");
  const grid = document.getElementById("classGrid");
  grid.innerHTML = data.items.length ? data.items.map((item) => `<article class="class-card"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.stream || "Main stream")}</span></article>`).join("") : '<article class="panel"><p class="list-empty">No classes configured</p></article>';
  const options = data.items.map((item) => `<option value="${item.id}">${escapeHtml(item.name)}${item.stream ? ` - ${escapeHtml(item.stream)}` : ""}</option>`).join("");
  document.getElementById("attendanceClass").innerHTML = '<option value="">Select class</option>' + options;
  document.getElementById("studentClass").innerHTML = '<option value="">Select class</option>' + options;
}

function escapeHtml(value) { const span = document.createElement("span"); span.textContent = value; return span.innerHTML; }

document.getElementById("studentSearch").addEventListener("input", async (event) => {
  const value = event.target.value.trim();
  const data = await api(value ? `/api/teacher/students?search=${encodeURIComponent(value)}` : "/api/teacher/students");
  document.getElementById("studentsTable").innerHTML = data.items.length ? data.items.map((student) => `<tr><td>${student.admission_number || "-"}</td><td><strong>${escapeHtml(student.name)}</strong></td><td>${student.gender || "-"}</td><td>${escapeHtml(student.guardian_name || "-")}</td><td>${student.status}</td></tr>`).join("") : '<tr><td colspan="5" class="empty-row">No students found</td></tr>';
});

document.getElementById("addStudentBtn").addEventListener("click", () => document.getElementById("studentDialog").showModal());
document.getElementById("studentForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try { await api("/api/teacher/students", { method: "POST", body: JSON.stringify(Object.fromEntries(form)) }); document.getElementById("studentDialog").close(); event.currentTarget.reset(); await loadStudents(); await loadDashboard(); } catch (error) { alert(error.message); }
});

document.getElementById("addClassBtn").addEventListener("click", () => document.getElementById("classDialog").showModal());
document.getElementById("classForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const streams = String(form.get("streams") || "").split(/[,\n;]/).map((value) => value.trim()).filter(Boolean);
  try { await api("/api/teacher/classes", { method: "POST", body: JSON.stringify({ name: form.get("name"), streams }) }); document.getElementById("classDialog").close(); event.currentTarget.reset(); await loadClasses(); await loadDashboard(); } catch (error) { alert(error.message); }
});

document.getElementById("attendanceDate").value = new Date().toISOString().slice(0, 10);
document.getElementById("attendanceClass").addEventListener("change", async (event) => {
  if (!event.target.value) { document.getElementById("attendanceRows").innerHTML = ""; return; }
  const data = await api("/api/teacher/students");
  const students = data.items.filter((student) => String(student.class_id || "") === event.target.value);
  document.getElementById("attendanceRows").innerHTML = students.length ? students.map((student) => `<div class="attendance-row" data-student="${student.id}"><strong>${escapeHtml(student.name)}</strong><div class="attendance-actions"><button type="button" data-status="present">Present</button><button type="button" data-status="absent">Absent</button></div></div>`).join("") : '<p class="list-empty">No students in this class</p>';
});

document.getElementById("attendanceRows").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-status]");
  if (!button) return;
  button.parentElement.querySelectorAll("button").forEach((item) => item.classList.remove("selected", "present", "absent"));
  button.classList.add("selected", button.dataset.status);
});

document.getElementById("saveAttendanceBtn").addEventListener("click", async () => {
  const classId = document.getElementById("attendanceClass").value;
  const date = document.getElementById("attendanceDate").value;
  const records = [...document.querySelectorAll(".attendance-row[data-student]")].map((row) => ({ student_id: Number(row.dataset.student), status: row.querySelector("button.selected")?.dataset.status })).filter((record) => record.status);
  if (!classId || !date) return alert("Select a class and date.");
  try { const data = await api("/api/teacher/attendance", { method: "POST", body: JSON.stringify({ class_id: Number(classId), attendance_date: date, records }) }); alert(`${data.saved} attendance record(s) saved.`); await loadDashboard(); } catch (error) { alert(error.message); }
});

let smsStudents = [];
function smsSegmentInfo(message) {
  const value = [...message];
  const gsmBasic = "@£$¥èéùìòÇ\\nØø\\rÅåΔ_ΦΓΛΩΠΨΣΘΞ ÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const gsmExtended = "^{}\\\\[~]|€";
  let gsm = true;
  let units = 0;
  for (const char of value) {
    if (gsmBasic.includes(char)) units += 1;
    else if (gsmExtended.includes(char)) units += 2;
    else { gsm = false; break; }
  }
  if (!gsm) return { gsm7: false, segments: value.length <= 70 ? 1 : Math.ceil(value.length / 67) };
  return { gsm7: true, segments: units <= 160 ? 1 : Math.ceil(units / 153) };
}
async function loadSms() {
  const [students, wallet] = await Promise.all([api("/api/teacher/students"), api("/api/teacher/sms/wallet")]);
  smsStudents = students.items;
  document.getElementById("smsBalanceBadge").textContent = `Balance: ${wallet.balance}`;
  renderSmsStudents("");
}
function renderSmsStudents(search) {
  const needle = search.toLowerCase();
  const filtered = smsStudents.filter((student) => `${student.name} ${student.admission_number || ""}`.toLowerCase().includes(needle));
  document.getElementById("smsStudent").innerHTML = '<option value="">Select registered student</option>' + filtered.map((student) => `<option value="${student.id}">${escapeHtml(student.name)} - ${escapeHtml(student.guardian_phone || "No phone")}</option>`).join("");
  document.getElementById("smsStudentList").innerHTML = filtered.length ? filtered.map((student) => `<label class="sms-student"><input type="checkbox" value="${student.id}" ${student.guardian_phone ? "" : "disabled"}> <span><strong>${escapeHtml(student.name)}</strong><small>${escapeHtml(student.guardian_phone || "No guardian phone")}</small></span></label>`).join("") : '<p class="list-empty">No registered students found</p>';
}
document.getElementById("smsSearch")?.addEventListener("input", (event) => renderSmsStudents(event.target.value));
document.getElementById("smsMessage")?.addEventListener("input", (event) => {
  const message = event.target.value;
  const info = smsSegmentInfo(message);
  document.getElementById("smsEncoding").textContent = info.gsm7 ? "GSM-7" : "Unicode";
  document.getElementById("smsSegments").textContent = `${info.segments} segment${info.segments === 1 ? "" : "s"}`;
  document.getElementById("smsCharCount").textContent = `${message.length} / 480`;
});
document.getElementById("sendSmsBtn")?.addEventListener("click", async () => {
  const message = document.getElementById("smsMessage").value.trim();
  const status = document.getElementById("smsStatus");
  if (!message) { status.textContent = "Write a message first."; return; }
  try {
    const mode = document.getElementById("smsMode").value;
    if (mode === "individual") {
      const studentId = Number(document.getElementById("smsStudent").value);
      if (!studentId) { status.textContent = "Select a registered student."; return; }
      const result = await api("/api/send-sms", { method: "POST", body: JSON.stringify({ student_id: studentId, message }) });
      status.textContent = `Sent to ${result.student}. Remaining balance: ${result.balance}.`;
    } else {
      const studentIds = [...document.querySelectorAll("#smsStudentList input:checked")].map((input) => Number(input.value));
      if (!studentIds.length) { status.textContent = "Select at least one registered student."; return; }
      const result = await api("/api/send-sms/bulk", { method: "POST", body: JSON.stringify({ student_ids: studentIds, message }) });
      status.textContent = `Sent ${result.sent} message(s); ${result.failed} failed. Remaining balance: ${result.balance}.`;
    }
    document.getElementById("smsMessage").value = "";
    await loadSms();
  } catch (error) { status.textContent = error.message; }
});

async function initializeApp() {
  try {
    const me = await api("/api/teacher/me");
    document.getElementById("schoolName").textContent = me.user.school_name || "My School";
    showApp(true);
    await Promise.all([loadDashboard(), loadStudents(), loadClasses(), loadSms()]);
    document.getElementById("paymentFrame").src = `${API_BASE}/pay.html`;
  } catch { token = null; localStorage.removeItem("markbook_token"); showApp(false); }
}

if (token) initializeApp(); else showApp(false);
