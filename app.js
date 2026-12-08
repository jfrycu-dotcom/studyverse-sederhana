// ===== DATA (disimpan di localStorage browser) =====
const KEY = "studyverse-sederhana";
const defaults = {
  tasks: [], xp: 0, streak: 0, lastDay: "",
  sessions: 0, focusSec: 0,
  correctIds: [],   // soal yang sudah pernah dijawab benar (XP hanya sekali)
  results: [],      // riwayat semua pengerjaan
  theme: "dark", sound: true,
};
let data = load();

function load() {
  try { return { ...structuredClone(defaults), ...JSON.parse(localStorage.getItem(KEY)) }; }
  catch { return structuredClone(defaults); }
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(data));
  renderStats();
}

// ===== UTILITAS =====
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (sec) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2000);
}

// Rentetan: bertambah jika ada aktivitas hari ini (mulai dari 0)
function touchStreak() {
  const today = new Date().toDateString();
  if (data.lastDay === today) return;
  const yesterday = new Date(Date.now() - 86400000).toDateString();
  data.streak = data.lastDay === yesterday ? data.streak + 1 : 1;
  data.lastDay = today;
}

// Suara sederhana dengan Web Audio API
let audio = null;
function beep(freqs, step, type) {
  if (!data.sound) return;
  audio = audio || new (window.AudioContext || window.webkitAudioContext)();
  const t0 = audio.currentTime;
  freqs.forEach((f, i) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + i * step);
    g.gain.exponentialRampToValueAtTime(0.12, t0 + i * step + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * step + step);
    o.connect(g).connect(audio.destination);
    o.start(t0 + i * step); o.stop(t0 + i * step + step + 0.02);
  });
}
const sounds = {
  click: () => beep([760], 0.06, "triangle"),
  correct: () => beep([523, 659, 784], 0.11, "sine"),
  wrong: () => beep([247, 196], 0.18, "sawtooth"),
  complete: () => beep([523, 659, 784, 1047], 0.16, "sine"),
};

// ===== NAVIGASI =====
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => showPage(btn.dataset.page));
});
function showPage(name) {
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.page === name));
  document.querySelectorAll(".page").forEach((p) => p.classList.toggle("active", p.id === "page-" + name));
  if (name === "board") renderBoard();
  if (name === "quiz") resetQuizView();
  sounds.click();
}

// ===== TUGAS =====
function renderTasks() {
  $("#taskList").innerHTML = data.tasks.length
    ? data.tasks.map((t) => `
      <li class="${t.done ? "done" : ""}">
        <label><input type="checkbox" data-check="${t.id}" ${t.done ? "checked" : ""}>
          <span>${esc(t.title)}</span> <small class="muted">· ${esc(t.prio)}</small></label>
        <button data-del="${t.id}">Hapus</button>
      </li>`).join("")
    : `<li class="muted">Belum ada tugas.</li>`;
}

$("#taskForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = $("#taskInput").value.trim();
  if (!title) return toast("Tulis tugas dulu.");
  data.tasks.unshift({ id: Date.now(), title, prio: $("#prioInput").value, done: false, xpGiven: false });
  $("#taskInput").value = "";
  save(); renderTasks(); sounds.click();
});

$("#taskList").addEventListener("change", (e) => {
  const id = Number(e.target.dataset.check);
  const task = data.tasks.find((t) => t.id === id);
  if (!task) return;
  task.done = e.target.checked;
  if (task.done) {
    touchStreak();
    if (!task.xpGiven) { task.xpGiven = true; data.xp += 25; toast("Tugas selesai! +25 XP"); }
  }
  save(); renderTasks(); sounds.click();
});

$("#taskList").addEventListener("click", (e) => {
  if (!e.target.dataset.del) return;
  data.tasks = data.tasks.filter((t) => t.id !== Number(e.target.dataset.del));
  save(); renderTasks();
});

// ===== MODE FOKUS =====
const FOCUS_SEC = 25 * 60;
let remaining = FOCUS_SEC, timer = null, sessionLen = 0;

function renderTimer() {
  $("#timer").textContent = fmt(remaining);
  $("#startBtn").textContent = timer ? "❚❚ Jeda" : "▶ Mulai";
}
$("#startBtn").addEventListener("click", () => {
  sounds.click();
  if (timer) { clearInterval(timer); timer = null; return renderTimer(); }
  if (remaining <= 0) remaining = FOCUS_SEC;
  if (remaining === FOCUS_SEC) sessionLen = FOCUS_SEC;
  timer = setInterval(() => {
    remaining--;
    renderTimer();
    if (remaining <= 0) {
      clearInterval(timer); timer = null;
      data.sessions++; data.focusSec += sessionLen; data.xp += 50;
      touchStreak(); save(); renderFocusStats();
      sounds.complete(); toast("Sesi fokus selesai! +50 XP");
    }
  }, 1000);
  renderTimer();
});
$("#resetBtn").addEventListener("click", () => {
  clearInterval(timer); timer = null; remaining = FOCUS_SEC; sounds.click(); renderTimer();
});
function renderFocusStats() {
  $("#sessions").textContent = data.sessions;
  $("#focusTime").textContent = `${Math.floor(data.focusSec / 60)}m`;
}

// ===== KUIS =====
const bank = [
  { id: 1, q: "Apa fungsi variabel dalam pemrograman?", a: ["Menyimpan data yang nilainya dapat diubah", "Menjalankan perintah tanpa batas", "Menghapus data otomatis", "Menampilkan gambar"], c: 0, x: "Variabel menyimpan data yang bisa berubah selama program berjalan." },
  { id: 2, q: "Tipe data untuk bilangan bulat adalah...", a: ["Teks", "Boolean", "Integer", "Float"], c: 2, x: "Integer menyimpan bilangan bulat, misalnya 7 atau -20." },
  { id: 3, q: "Berapa hasil dari 7 % 3?", a: ["1", "2", "3", "0"], c: 0, x: "% menghasilkan sisa pembagian. 7 dibagi 3 bersisa 1." },
  { id: 4, q: "Struktur untuk mengambil keputusan berdasarkan kondisi adalah...", a: ["Perulangan", "Percabangan (if-else)", "Variabel", "Fungsi"], c: 1, x: "Percabangan memilih jalur berdasarkan kondisi benar atau salah." },
  { id: 5, q: "Perulangan yang cocok jika jumlah putaran sudah pasti adalah...", a: ["for", "while", "if", "switch"], c: 0, x: "for biasa dipakai saat jumlah putaran sudah diketahui." },
  { id: 6, q: "Apa yang dimaksud dengan algoritma?", a: ["Bahasa pemrograman", "Langkah logis untuk menyelesaikan masalah", "Jenis komputer", "Nama aplikasi"], c: 1, x: "Algoritma adalah urutan langkah yang jelas untuk menyelesaikan masalah." },
  { id: 7, q: "Kumpulan data sejenis dalam satu nama yang diakses lewat indeks disebut...", a: ["Array", "Fungsi", "Komentar", "Operator"], c: 0, x: "Array menyimpan banyak nilai, setiap nilai punya nomor indeks." },
  { id: 8, q: "Kegunaan utama sebuah fungsi adalah...", a: ["Membungkus kode yang bisa dipanggil berulang kali", "Menyimpan data permanen", "Mengganti tipe data", "Memperbaiki error"], c: 0, x: "Fungsi memudahkan penggunaan ulang kode." },
  { id: 9, q: "Hasil dari 5 > 3 adalah...", a: ["False", "True", "5", "3"], c: 1, x: "5 memang lebih besar dari 3, jadi hasilnya True." },
  { id: 10, q: "Kesalahan logika yang membuat hasil program tidak sesuai disebut...", a: ["Bug", "Input", "Output", "Compiler"], c: 0, x: "Bug adalah kesalahan dalam program." },
];

let qOrder = [], qIndex = 0, qScore = 0, qSelected = -1, qAnswered = false, qStart = 0, qCorrectNow = [], pName = "";

function resetQuizView() {
  $("#quizStart").classList.remove("hidden");
  $("#quizBox").classList.add("hidden");
  $("#quizResult").classList.add("hidden");
}

$("#beginQuiz").addEventListener("click", () => {
  pName = $("#playerName").value.trim();
  if (!pName) return toast("Masukkan nama dulu.");
  qOrder = [...bank].sort(() => Math.random() - 0.5).slice(0, 10);
  qIndex = 0; qScore = 0; qSelected = -1; qAnswered = false; qCorrectNow = [];
  qStart = Date.now();
  $("#quizStart").classList.add("hidden");
  $("#quizResult").classList.add("hidden");
  $("#quizBox").classList.remove("hidden");
  renderQuestion(); sounds.click();
});

function renderQuestion() {
  const q = qOrder[qIndex];
  $("#qProgress").textContent = `Soal ${qIndex + 1} / ${qOrder.length} · Skor: ${qScore}`;
  $("#qText").textContent = q.q;
  $("#qOptions").innerHTML = q.a.map((opt, i) => {
    let cls = i === qSelected ? "selected" : "";
    if (qAnswered) cls = i === q.c ? "correct" : (i === qSelected ? "wrong" : "");
    return `<button data-opt="${i}" class="${cls}" ${qAnswered ? "disabled" : ""}>${String.fromCharCode(65 + i)}. ${esc(opt)}</button>`;
  }).join("");
  $("#qFeedback").textContent = qAnswered ? `${qSelected === q.c ? "✔ Benar!" : "✘ Belum tepat."} ${q.x}` : "";
  $("#qNext").textContent = qAnswered ? (qIndex === qOrder.length - 1 ? "Lihat Hasil" : "Pertanyaan Berikutnya") : "Periksa Jawaban";
}

$("#qOptions").addEventListener("click", (e) => {
  if (qAnswered || !e.target.dataset.opt) return;
  qSelected = Number(e.target.dataset.opt);
  sounds.click(); renderQuestion();
});

$("#qNext").addEventListener("click", () => {
  if (!qAnswered) {
    if (qSelected < 0) return toast("Pilih jawaban dulu.");
    qAnswered = true;
    const q = qOrder[qIndex];
    if (qSelected === q.c) {
      qScore++;
      qCorrectNow.push(q.id);
      if (!data.correctIds.includes(q.id)) { data.correctIds.push(q.id); data.xp += 50; }
      sounds.correct();
    } else sounds.wrong();
    return renderQuestion();
  }
  if (qIndex < qOrder.length - 1) {
    qIndex++; qSelected = -1; qAnswered = false; return renderQuestion();
  }
  finishQuiz();
});

function finishQuiz() {
  const seconds = Math.round((Date.now() - qStart) / 1000);
  data.results.unshift({ name: pName, score: qScore, total: qOrder.length, seconds, date: new Date().toLocaleString("id-ID") });
  touchStreak(); save(); sounds.complete();
  $("#quizBox").classList.add("hidden");
  $("#quizResult").classList.remove("hidden");
  $("#resScore").textContent = `${qScore}/${qOrder.length}`;
  $("#resText").textContent = `${pName}, waktumu ${fmt(seconds)}. Nilai sudah masuk papan peringkat.`;
}
$("#restartQuiz").addEventListener("click", () => { sounds.click(); resetQuizView(); $("#playerName").value = pName; });

// ===== PAPAN PERINGKAT =====
function renderBoard() {
  // Satu nilai terbaru per pemain untuk papan peringkat
  const latest = new Map();
  data.results.forEach((r) => { if (!latest.has(r.name)) latest.set(r.name, r); });
  const board = [...latest.values()]
    .sort((a, b) => b.score - a.score || a.seconds - b.seconds)
    .slice(0, 10);

  $("#leaderboard").innerHTML = board.length
    ? board.map((r, i) => `<li><span>${["🥇", "🥈", "🥉"][i] || "#" + (i + 1)} ${esc(r.name)}</span><span>${r.score}/${r.total} · ⏱ ${fmt(r.seconds)}</span></li>`).join("")
    : `<li class="muted">Belum ada hasil kuis.</li>`;

  $("#history").innerHTML = data.results.length
    ? data.results.map((r) => `<li><span>${esc(r.name)}</span><span>${r.score}/${r.total} · ⏱ ${fmt(r.seconds)} · ${esc(r.date)}</span></li>`).join("")
    : `<li class="muted">Belum ada riwayat.</li>`;
}

// ===== PENGATURAN =====
$("#themeToggle").addEventListener("change", (e) => {
  data.theme = e.target.checked ? "light" : "dark";
  applyTheme(); save();
});

$("#soundToggle").addEventListener("change", (e) => {
  data.sound = e.target.checked; save();
  if (data.sound) sounds.click();
});

$("#resetAll").addEventListener("click", () => {
  if (!confirm("Hapus semua data (tugas, XP, riwayat, dan papan peringkat)?")) return;
  data = structuredClone(defaults);
  clearInterval(timer); timer = null; remaining = FOCUS_SEC;
  save(); renderAll(); toast("Semua data dihapus.");
});

function applyTheme() {
  document.body.classList.toggle("light", data.theme === "light");
  $("#themeToggle").checked = data.theme === "light";
}
function renderStats() {
  $("#xp").textContent = data.xp;
  $("#streak").textContent = data.streak;
}
function renderAll() {
  applyTheme(); renderStats(); renderTasks(); renderFocusStats(); renderTimer();
  $("#soundToggle").checked = data.sound;
}

renderAll();
