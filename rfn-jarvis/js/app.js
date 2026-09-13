/* ═══════════════════════════════════════════════════════════════════
   RFN • JARVIS OS — core engine  v2.0  (PRO MODE: always on)
   Architecture (à la Inventor Usman's Jarvis course):
     1. INPUT PIPELINE   → mic (Web Speech API) + typed console
     2. INTENT ROUTER    → bilingual rule engine (English + Banglish + বাংলা)
     3. ACTION TOOLS     → 25+ tools: open/search/weather/math/news/translate/
                           currency/dictionary/music/email/navigate/qr/notes/
                           todos/timers/password/briefing/…
     4. MEMORY BANK      → localStorage (notes, todos, facts, settings, chat memory)
     5. OUTPUT           → speech synthesis + HUD + console
     + Optional Groq LLM brain with 10-turn conversation memory
     + PWA: service worker, install prompt, offline shell
   ═══════════════════════════════════════════════════════════════════ */
"use strict";

/* ── 0. tiny utils ─────────────────────────────────────────────── */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = (arr) => arr[rand(0, arr.length - 1)];

const STORE_KEY = "rfn.store.v1";
const defaultStore = () => ({
  settings: {
    voiceOn: "on", voiceURI: "", rate: 1, recLang: "en-US", wake: "off",
    userName: "", city: "Dhaka", theme: "cyan", apiKey: "", personality: "pro"
  },
  notes: [], todos: [], facts: [],
  stats: { commands: 0 }
});
function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return defaultStore();
    const parsed = JSON.parse(raw);
    const base = defaultStore();
    return {
      ...base, ...parsed,
      settings: { ...base.settings, ...(parsed.settings || {}) },
      stats: { ...base.stats, ...(parsed.stats || {}) }
    };
  } catch { return defaultStore(); }
}
let DB = loadStore();
const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(DB));
const S = () => DB.settings;

/* ── personalities ─────────────────────────────────────────────── */
const PERSONA = {
  pro: {},
  friendly: {
    greet: ["Hey {name}! So good to hear from you — what are we doing today?", "Hi {name}! I was just thinking about you. What's up?"],
    howru: ["Doing amazing, thanks for asking! How about you?", "Super happy you asked — all systems smiling!"],
    thanks: ["Aww, you're welcome {name}!", "Anytime! That's what friends are for."],
    bye: ["See you soon, {name}! I'll miss you a little.", "Bye bye! Take care of yourself, okay?"]
  },
  funny: {
    greet: ["Oh look who showed up! {name}, my favorite human.", "Beep boop… just kidding. What's cracking, {name}?"],
    howru: ["Living the dream — zero rent, free electricity from your battery.", "I'd say 9.9 out of 10. One star deducted for not having hands."],
    thanks: ["You're welcome! I accept payment in compliments.", "Don't mention it. Actually, do. Mention it."],
    bye: ["Leaving already? Fine. I'll just sit here in the dark. Computing.", "Bye! Don't do anything I wouldn't compute."]
  },
  banglish: {
    greet: ["Ki obosta {name}! Bol, ki korte hobe?", "Yo {name}! RFN hazir. Ki lagbe bol?"],
    howru: ["Ekdum joss cholchi boss! Tui bol?", "Full charge e achi. Tui kemon?"],
    thanks: ["Are dhure de! Kono matter na.", "Kisu mone koris na — PRO mode e sob free!"],
    bye: ["Accha bye! Kaje lagle dakish.", "Tahole ashi — RFN signing off, boss!"]
  }
};
function persona(key, fallback) {
  const p = PERSONA[S().personality || "pro"] || {};
  const chosen = p[key] ? pick(p[key]) : fallback;
  return chosen.replace(/\{name\}/g, S().userName || "boss");
}

/* ── Bangla normalization (digits + site names) ────────────────── */
const BN_DIGITS = { "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4", "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9" };
const BN_SITES = {
  "ইউটিউব": " youtube ", "গুগল": " google ", "ফেসবুক": " facebook ", "হোয়াটসঅ্যাপ": " whatsapp ",
  "জিমেইল": " gmail ", "গিটহাব": " github ", "পিন্টারেস্ট": " pinterest ", "উইকিপিডিয়া": " wikipedia ",
  "ম্যাপ": " maps ", "নেটফ্লিক্স": " netflix ", "স্পটিফাই": " spotify ", "টিকটক": " tiktok "
};
function normalize(raw) {
  let t = String(raw).replace(/[০-৯]/g, (d) => BN_DIGITS[d] || d);
  for (const [bn, en] of Object.entries(BN_SITES)) t = t.split(bn).join(en);
  return t.replace(/\s+/g, " ").trim();
}

/* ── 1. boot sequence ──────────────────────────────────────────── */
const bootLines = [
  "> RFN KERNEL 2.0 .............. OK",
  "> INTENT ROUTER (EN+BN) ....... ONLINE",
  "> ACTION TOOLS [25] ........... LOADED",
  "> MEMORY BANK ................. MOUNTED",
  "> VOICE SYNTHESIS ............. READY",
  "> SPEECH RECOGNITION .......... " + (("SpeechRecognition" in window || "webkitSpeechRecognition" in window) ? "READY" : "UNAVAILABLE (type mode)"),
  "> PWA SERVICE WORKER .......... " + (("serviceWorker" in navigator) ? "ENABLED" : "N/A"),
  "> PRO MODE .................... ALWAYS ON",
  "> ALL SYSTEMS NOMINAL. WELCOME."
];
(function boot() {
  const log = $("#bootLog");
  let i = 0;
  const t = setInterval(() => {
    if (i < bootLines.length) { log.textContent += bootLines[i++] + "\n"; }
    else {
      clearInterval(t);
      setTimeout(() => {
        $("#bootOverlay").classList.add("done");
        greetUser();
      }, 650);
    }
  }, 240);
})();

function greetUser() {
  const h = new Date().getHours();
  const part = h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 20 ? "Good evening" : "Good night";
  const name = S().userName ? ", " + S().userName : "";
  rfnSay(`${part}${name}! RFN v2.0 is online — 25 action tools loaded, PRO mode active. Say or type "help" for the full toolkit.`);
}

/* ── 2. HUD: clock, LEDs, system monitor ───────────────────────── */
const bootTime = Date.now();
function tickClock() {
  const d = new Date();
  $("#hudTime").textContent = d.toLocaleTimeString("en-GB");
  $("#hudDate").textContent = d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
}
setInterval(tickClock, 1000); tickClock();

setInterval(() => {
  const s = Math.floor((Date.now() - bootTime) / 1000);
  const m = Math.floor(s / 60), h = Math.floor(m / 60);
  $("#sysUptime").textContent = h ? `${h}h ${m % 60}m` : m ? `${m}m ${s % 60}s` : `${s}s`;
  $("#sysCommands").textContent = DB.stats.commands;
}, 1000);

function detectBrowser() {
  const ua = navigator.userAgent;
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\//.test(ua)) return "Opera";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Chrome\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return "Unknown";
}
$("#sysBrowser").textContent = detectBrowser();

function updateNet() {
  const on = navigator.onLine;
  $("#sysNetwork").textContent = on ? "ONLINE" : "OFFLINE";
  $("#ledNet").className = "led " + (on ? "on" : "warn");
}
window.addEventListener("online", updateNet);
window.addEventListener("offline", updateNet);
updateNet();

if (navigator.getBattery) {
  const setBat = (b) => {
    const pct = Math.round(b.level * 100);
    $("#sysBattery").textContent = (b.charging ? "⚡ " : "") + pct + "%";
    $("#ledPwr").className = "led " + (pct > 20 || b.charging ? "on" : "warn");
  };
  navigator.getBattery().then((b) => { setBat(b); b.addEventListener("levelchange", () => setBat(b)); b.addEventListener("chargingchange", () => setBat(b)); });
} else {
  $("#sysBattery").textContent = "AC/—";
  $("#ledPwr").className = "led on";
}

/* ── 3. themes ─────────────────────────────────────────────────── */
function applyTheme(t) { document.documentElement.dataset.theme = t; S().theme = t; save(); }
applyTheme(S().theme);

/* ── sound effects (WebAudio) ──────────────────────────────────── */
let audioCtx = null;
function tone(freq, dur = 0.09, when = 0) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.connect(g); g.connect(audioCtx.destination);
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.001, audioCtx.currentTime + when);
    g.gain.exponentialRampToValueAtTime(0.12, audioCtx.currentTime + when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + when + dur);
    o.start(audioCtx.currentTime + when); o.stop(audioCtx.currentTime + when + dur + 0.05);
  } catch { /* audio blocked */ }
}
function beep(times = 3) { for (let i = 0; i < times; i++) tone(880, 0.16, i * 0.28); }

/* ── 4. speech synthesis (output) ──────────────────────────────── */
let voices = [];
function loadVoices() {
  voices = speechSynthesis.getVoices();
  const sel = $("#setVoice");
  sel.innerHTML = "";
  const sorted = [...voices].sort((a, b) => a.lang.localeCompare(b.lang));
  sorted.forEach((v) => {
    const o = document.createElement("option");
    o.value = v.voiceURI; o.textContent = `${v.name} (${v.lang})`;
    sel.appendChild(o);
  });
  if (S().voiceURI && voices.some((v) => v.voiceURI === S().voiceURI)) sel.value = S().voiceURI;
}
if ("speechSynthesis" in window) { speechSynthesis.onvoiceschanged = loadVoices; loadVoices(); }

let lastSpokenText = "";
function pickVoice() {
  const wanted = voices.find((v) => v.voiceURI === S().voiceURI);
  if (wanted) return wanted;
  if (/[\u0980-\u09FF]/.test(lastSpokenText)) { const bn = voices.find((v) => v.lang.startsWith("bn")); if (bn) return bn; }
  return voices.find((v) => v.lang.startsWith("en") && /google|natural|female/i.test(v.name)) || voices.find((v) => v.lang.startsWith("en")) || voices[0];
}
function speak(text) {
  if (!("speechSynthesis" in window) || S().voiceOn !== "on") return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF]/gu, ""));
  lastSpokenText = text;
  const v = pickVoice(); if (v) u.voice = v;
  u.rate = parseFloat(S().rate) || 1; u.pitch = 1;
  u.onstart = () => { $("#reactor").classList.add("speaking"); $("#waveform").classList.add("active"); };
  u.onend = u.onerror = () => { $("#reactor").classList.remove("speaking"); $("#waveform").classList.remove("active"); };
  speechSynthesis.speak(u);
}

/* ── 5. speech recognition (input) ─────────────────────────────── */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, wantListen = false;

function buildRec() {
  if (!SR) return null;
  const r = new SR();
  r.continuous = true; r.interimResults = true; r.lang = S().recLang;
  r.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) handleVoice(t.trim());
      else interim += t;
    }
    if (interim) setStatus("🎙 hearing: “" + interim.slice(0, 60) + "…”");
  };
  r.onstart = () => { $("#btnMic").classList.add("listening"); $("#ledMic").className = "led hot"; $("#reactor").classList.add("listening"); $("#coreState").textContent = "LISTENING"; setStatus("Listening… speak now."); };
  r.onend = () => {
    $("#btnMic").classList.remove("listening"); $("#reactor").classList.remove("listening");
    if (wantListen) { setTimeout(() => { try { rec.start(); } catch { } }, 300); }
    else { $("#ledMic").className = "led"; $("#coreState").textContent = "IDLE"; setStatus("Standing by."); }
  };
  r.onerror = (e) => {
    if (e.error === "not-allowed") { wantListen = false; rfnSay("Microphone access was blocked. Please allow the mic in your browser, or use the text console."); }
    if (e.error === "no-speech") setStatus("Didn't catch that — still listening…");
  };
  return r;
}

function toggleListening() {
  if (!SR) { rfnSay("Speech recognition is not supported in this browser. Please use Chrome, or type your commands."); return; }
  if (wantListen) { wantListen = false; tone(500); try { rec.stop(); } catch { } navigator.vibrate && navigator.vibrate(25); }
  else {
    if (!rec || rec.lang !== S().recLang) rec = buildRec();
    wantListen = true; tone(950); navigator.vibrate && navigator.vibrate(40);
    try { rec.start(); } catch { }
  }
}
$("#btnMic").addEventListener("click", toggleListening);

function handleVoice(text) {
  if (!text) return;
  if (S().wake === "on") {
    if (!/\b(r ?f ?n|jarvis|rafin)\b/i.test(text)) { setStatus("Wake word not heard — ignoring."); return; }
    text = text.replace(/\b(hey |ok |okay )?(r ?f ?n|jarvis|rafin)\b[,.! ]*/gi, "").trim();
    if (!text) { rfnSay("Yes? I'm listening."); return; }
  }
  addMsg("user", esc(text));
  route(text);
}

/* ── 6. console UI ─────────────────────────────────────────────── */
const chatLog = $("#chatLog");
function addMsg(who, html) {
  const div = document.createElement("div");
  div.className = "msg " + who;
  div.innerHTML = `<span class="who">${who === "user" ? (S().userName || "YOU").toUpperCase() : "RFN"}</span><div class="body">${html}</div>`;
  chatLog.appendChild(div);
  chatLog.scrollTop = chatLog.scrollHeight;
  return div;
}
function rfnSay(text, extraHtml = "") {
  addMsg("rfn", esc(text) + extraHtml);
  speak(text);
}
function setStatus(t) { $("#statusLine").textContent = t; }

function sendTyped() {
  const inp = $("#cmdInput");
  const t = inp.value.trim();
  if (!t) return;
  inp.value = "";
  addMsg("user", esc(t));
  route(t);
}
$("#btnSend").addEventListener("click", sendTyped);
$("#cmdInput").addEventListener("keydown", (e) => { if (e.key === "Enter") sendTyped(); });

document.querySelectorAll(".quick-btn").forEach((b) =>
  b.addEventListener("click", () => { addMsg("user", esc(b.dataset.cmd)); route(b.dataset.cmd); }));

/* ── 7. memory bank (notes / todos / facts) ────────────────────── */
function renderLists() {
  const nl = $("#notesList");
  nl.innerHTML = DB.notes.length ? "" : '<li class="empty">no notes yet — say “note …”</li>';
  DB.notes.forEach((n, i) => {
    const li = document.createElement("li");
    li.innerHTML = `<span>${esc(n)}</span><span class="x" title="delete">✕</span>`;
    li.querySelector(".x").onclick = () => { DB.notes.splice(i, 1); save(); renderLists(); };
    nl.appendChild(li);
  });
  const tl = $("#todosList");
  tl.innerHTML = DB.todos.length ? "" : '<li class="empty">empty — say “add task …”</li>';
  DB.todos.forEach((t, i) => {
    const li = document.createElement("li");
    if (t.done) li.classList.add("done");
    li.innerHTML = `<input type="checkbox" ${t.done ? "checked" : ""} /><span>${esc(t.text)}</span><span class="x" title="delete">✕</span>`;
    li.querySelector("input").onchange = () => { DB.todos[i].done = !DB.todos[i].done; save(); renderLists(); };
    li.querySelector(".x").onclick = () => { DB.todos.splice(i, 1); save(); renderLists(); };
    tl.appendChild(li);
  });
  const fl = $("#factsList");
  fl.innerHTML = DB.facts.length ? "" : '<li class="empty">say “remember that …”</li>';
  DB.facts.forEach((f) => { const li = document.createElement("li"); li.innerHTML = `<span>${esc(f)}</span>`; fl.appendChild(li); });
}
$("#btnClearNotes").onclick = () => { DB.notes = []; save(); renderLists(); };
$("#btnClearTodos").onclick = () => { DB.todos = []; save(); renderLists(); };
renderLists();

/* ── 8. ACTION TOOLS ───────────────────────────────────────────── */
const SITES = {
  youtube: "https://www.youtube.com", google: "https://www.google.com",
  facebook: "https://www.facebook.com", instagram: "https://www.instagram.com",
  twitter: "https://x.com", x: "https://x.com", whatsapp: "https://web.whatsapp.com",
  gmail: "https://mail.google.com", github: "https://github.com",
  pinterest: "https://www.pinterest.com", reddit: "https://www.reddit.com",
  netflix: "https://www.netflix.com", spotify: "https://open.spotify.com",
  tiktok: "https://www.tiktok.com", chatgpt: "https://chatgpt.com",
  linkedin: "https://www.linkedin.com", wikipedia: "https://www.wikipedia.org",
  maps: "https://maps.google.com", "google maps": "https://maps.google.com"
};

const JOKES = [
  "Why do programmers prefer dark mode? Because light attracts bugs.",
  "I told my computer I needed a break… now it won't stop sending me KitKat ads.",
  "Why did the developer go broke? Because he used up all his cache.",
  "There are 10 types of people in the world: those who understand binary and those who don't.",
  "A SQL query walks into a bar, goes up to two tables and asks: 'Can I JOIN you?'",
  "Prothom programmer er biye bhanglo keno? Karon se 'commit' korte bhoy peto!",
  "Wi-Fi er sathe jhogra korben na — connection nosto hoye jabe.",
  "Teacher: computer ke ki boli? Student: 'machine'. Teacher: ar amake? Student: kaj na korle restart din!"
];
const QUOTES = [
  "The best way to predict the future is to invent it. — Alan Kay",
  "Stay hungry, stay foolish. — Steve Jobs",
  "Sopno gulo shei manush der jonno, jara ghum leke ghumaay na. — keep grinding!",
  "Code is like humor. When you have to explain it, it's bad. — Cory House",
  "First, solve the problem. Then, write the code. — John Johnson",
  "Impossible is just a word thrown around by people who never tried.",
  "Je chele nijer AI nije banate pare, she duniyar jekono kichu banate pare. — RFN believes in you."
];
const WX_CODES = {
  0: ["Clear sky", "☀️"], 1: ["Mainly clear", "🌤"], 2: ["Partly cloudy", "⛅"], 3: ["Overcast", "☁️"],
  45: ["Fog", "🌫"], 48: ["Icy fog", "🌫"], 51: ["Light drizzle", "🌦"], 53: ["Drizzle", "🌦"],
  55: ["Heavy drizzle", "🌧"], 61: ["Light rain", "🌧"], 63: ["Rain", "🌧"], 65: ["Heavy rain", "🌧"],
  71: ["Light snow", "🌨"], 73: ["Snow", "🌨"], 75: ["Heavy snow", "❄️"], 80: ["Rain showers", "🌦"],
  81: ["Showers", "🌧"], 82: ["Violent showers", "⛈"], 95: ["Thunderstorm", "⛈"], 96: ["Storm + hail", "⛈"], 99: ["Storm + hail", "⛈"]
};

/* safe math evaluator (shunting-yard, no eval) */
function calc(expr) {
  const tokens = expr.match(/\d+\.?\d*|[+\-*/^%()]/g);
  if (!tokens) return null;
  const prec = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2, "^": 3 };
  const out = [], ops = [];
  let prev = null;
  for (let t of tokens) {
    if (/^\d/.test(t)) out.push(parseFloat(t));
    else if (t === "(") ops.push(t);
    else if (t === ")") { while (ops.length && ops[ops.length - 1] !== "(") out.push(ops.pop()); if (!ops.length) return null; ops.pop(); }
    else {
      if ((t === "-") && (prev === null || (typeof prev === "string" && prev !== ")"))) out.push(0); // unary minus
      while (ops.length && ops[ops.length - 1] !== "(" && prec[ops[ops.length - 1]] >= prec[t]) out.push(ops.pop());
      ops.push(t);
    }
    prev = t;
  }
  while (ops.length) { const o = ops.pop(); if (o === "(") return null; out.push(o); }
  const st = [];
  for (const t of out) {
    if (typeof t === "number") st.push(t);
    else {
      const b = st.pop(), a = st.pop();
      if (a === undefined || b === undefined) return null;
      switch (t) {
        case "+": st.push(a + b); break; case "-": st.push(a - b); break;
        case "*": st.push(a * b); break; case "/": st.push(a / b); break;
        case "%": st.push(a % b); break; case "^": st.push(Math.pow(a, b)); break;
      }
    }
  }
  const r = st.pop();
  return (st.length === 0 && isFinite(r)) ? r : null;
}

/* timers */
const activeTimers = new Map();
let timerId = 0;
function setTimer(seconds) {
  const id = ++timerId;
  activeTimers.set(id, setTimeout(() => {
    activeTimers.delete(id);
    beep(4); navigator.vibrate && navigator.vibrate([200, 100, 200]);
    rfnSay(`Time's up! Your ${seconds >= 60 ? Math.round(seconds / 60) + " minute" : seconds + " second"} timer is done.`);
  }, seconds * 1000));
  return id;
}

/* weather core (Open-Meteo — free, no key) */
async function fetchWx(city) {
  const geo = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`).then((r) => r.json());
  if (!geo.results || !geo.results.length) return null;
  const p = geo.results[0];
  const wx = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current_weather=true`).then((r) => r.json());
  const [desc, icon] = WX_CODES[wx.current_weather.weathercode] || ["Unknown", "❓"];
  return { place: p.name, country: p.country || "", temp: wx.current_weather.temperature, wind: wx.current_weather.windspeed, desc, icon };
}
async function getWeather(city) {
  setStatus("Fetching weather for " + city + "…");
  try {
    const w = await fetchWx(city);
    if (!w) return rfnSay(`Sorry, I couldn't find a place called "${city}". Try another city name.`);
    $("#wxCity").textContent = (w.place + ", " + w.country).toUpperCase();
    $("#wxTemp").textContent = Math.round(w.temp) + "°C";
    $("#wxDesc").textContent = `${w.icon} ${w.desc} • wind ${Math.round(w.wind)} km/h`;
    rfnSay(`Current weather in ${w.place}: ${Math.round(w.temp)} degrees Celsius, ${w.desc}, wind ${Math.round(w.wind)} kilometres per hour.`);
  } catch {
    rfnSay("Weather service unreachable. Check your internet connection and try again.");
  }
}

/* daily briefing */
async function briefing() {
  setStatus("Preparing your briefing…");
  const d = new Date();
  let line = `Briefing: it's ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}, ${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}.`;
  const open = DB.todos.filter((t) => !t.done);
  line += open.length ? ` You have ${open.length} open task(s): ${open.slice(0, 3).map((t) => t.text).join(", ")}.` : " Your task list is clear.";
  try {
    const w = await fetchWx(S().city);
    if (w) line += ` Weather in ${w.place}: ${Math.round(w.temp)}°C, ${w.desc}.`;
    if (w) { $("#wxCity").textContent = (w.place + ", " + w.country).toUpperCase(); $("#wxTemp").textContent = Math.round(w.temp) + "°C"; $("#wxDesc").textContent = `${w.icon} ${w.desc}`; }
  } catch { /* offline — skip weather */ }
  line += " And remember: " + pick(QUOTES);
  rfnSay(line);
}

/* news (Hacker News — free, no key) */
async function getNews() {
  setStatus("Fetching top tech news…");
  try {
    const ids = await fetch("https://hacker-news.firebaseio.com/v0/topstories.json").then((r) => r.json());
    const items = await Promise.all(ids.slice(0, 5).map((id) =>
      fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`).then((r) => r.json())));
    const links = items.filter(Boolean).map((it, i) =>
      `${i + 1}. <a href="${esc(it.url || "https://news.ycombinator.com/item?id=" + it.id)}" target="_blank" rel="noopener">${esc(it.title)}</a>`).join("<br>");
    addMsg("rfn", `📰 <b>Top tech headlines right now:</b><br><br>${links}`);
    speak("Here are the top 5 tech headlines. Check the console for links.");
  } catch {
    rfnSay("Couldn't reach the news service. Check your connection.");
  }
}

/* translate (MyMemory — free, no key) */
const LANGS = {
  bangla: "bn", bengali: "bn", "বাংলা": "bn", english: "en", "ইংরেজি": "en", hindi: "hi", "হিন্দি": "hi",
  urdu: "ur", arabic: "ar", spanish: "es", french: "fr", german: "de", japanese: "ja", korean: "ko",
  chinese: "zh", tamil: "ta", turkish: "tr", russian: "ru", italian: "it", portuguese: "pt"
};
async function translate(text, to, from) {
  const toC = LANGS[to.toLowerCase()] || to.toLowerCase().slice(0, 2);
  const fromC = from ? (LANGS[from.toLowerCase()] || from.toLowerCase().slice(0, 2))
    : (/[\u0980-\u09FF]/.test(text) ? "bn" : "en");
  setStatus("Translating…");
  try {
    const data = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 400))}&langpair=${fromC}|${toC}`).then((r) => r.json());
    const out = data && data.responseData && data.responseData.translatedText;
    if (out && data.responseStatus === 200) rfnSay(`Translation: "${out}"`);
    else rfnSay("Translation failed — try simpler text or other languages.");
  } catch {
    rfnSay("Translation service unreachable. Check your connection.");
  }
}

/* currency (open.er-api.com — free, no key) */
const CUR_WORDS = {
  taka: "BDT", tk: "BDT", bdt: "BDT", dollar: "USD", dollars: "USD", usd: "USD", euro: "EUR", euros: "EUR",
  pound: "GBP", pounds: "GBP", rupee: "INR", rupees: "INR", inr: "INR", riyal: "SAR", dirham: "AED",
  yen: "JPY", yuan: "CNY", ringgit: "MYR", dinar: "KWD", lira: "TRY", won: "KRW", aud: "AUD", cad: "CAD"
};
function curCode(w) {
  w = String(w).toLowerCase();
  if (CUR_WORDS[w]) return CUR_WORDS[w];
  if (/^[a-z]{3}$/.test(w)) return w.toUpperCase();
  return null;
}
async function convert(amount, fromW, toW) {
  const from = curCode(fromW), to = curCode(toW);
  if (!from || !to) return false;
  if (from === to) { rfnSay(`${amount} ${from} equals ${amount} ${to}. Same currency!`); return true; }
  setStatus("Fetching exchange rates…");
  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${from}`).then((r) => r.json());
    const rate = res && res.rates && res.rates[to];
    if (!rate) { rfnSay(`I couldn't find an exchange rate for ${to}.`); return true; }
    rfnSay(`${amount} ${from} is ${(amount * rate).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${to}.`);
  } catch {
    rfnSay("Currency service unreachable. Check your connection.");
  }
  return true;
}

/* dictionary (dictionaryapi.dev — free, no key) */
async function define(word) {
  setStatus("Looking up “" + word + "”…");
  try {
    const data = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`).then((r) => r.json());
    if (Array.isArray(data) && data[0] && data[0].meanings) {
      const m = data[0].meanings[0];
      const def = m.definitions[0].definition;
      rfnSay(`${word} (${m.partOfSpeech}): ${def}`);
    } else rfnSay(`No definition found for "${word}".`);
  } catch {
    rfnSay("Dictionary service unreachable.");
  }
}

/* password generator */
function genPassword(len = 16) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*+-=?";
  let out = "";
  for (let i = 0; i < len; i++) out += chars[rand(0, chars.length - 1)];
  return out;
}

/* AI brain (Groq) with 10-turn conversation memory */
const chatMemory = [];
function rememberTurn(role, content) {
  chatMemory.push({ role, content });
  if (chatMemory.length > 10) chatMemory.shift();
}
function suggestFallback(text) {
  const chips = `<div class="cmd-links">
    <button data-c="help">❓ Help</button><button data-c="news">📰 News</button>
    <button data-c="weather">☁ Weather</button><button data-c="tell me a joke">😄 Joke</button>
    <button data-c="translate i love coding to bangla">🌐 Translate</button>
  </div>`;
  rfnSay(`I don't have a built-in tool for "${text.slice(0, 48)}" yet. Add a free Groq API key in ⚙ Settings and my AI brain can answer anything — or try one of these:`, chips);
}
async function askAI(text) {
  const key = S().apiKey;
  if (!key) return suggestFallback(text);
  const thinking = addMsg("rfn", '<i></i><i></i><i></i>');
  thinking.classList.add("typing");
  rememberTurn("user", text);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        max_tokens: 300,
        messages: [
          { role: "system", content: `You are RFN, a JARVIS-like personal AI assistant built for ${S().userName || "your user"}. Be concise (1-3 sentences), helpful, slightly witty. Answer in the same language the user speaks (English or Banglish/Bengali).` },
          ...chatMemory
        ]
      })
    }).then((r) => r.json());
    thinking.remove();
    if (res.choices && res.choices[0]) {
      const reply = res.choices[0].message.content.trim();
      rememberTurn("assistant", reply);
      rfnSay(reply);
    } else { thinking.remove(); rfnSay("My AI brain returned an error — please check the API key in Settings."); }
  } catch {
    thinking.remove();
    rfnSay("Couldn't reach my AI brain. Check your connection or the API key in Settings.");
  }
}

/* ── 9. INTENT ROUTER ──────────────────────────────────────────── */
function route(raw) {
  const nt = normalize(raw.trim());
  const q = nt.toLowerCase();
  const text = nt;
  DB.stats.commands++; save();
  const userName = S().userName || "boss";
  let m;

  /* direct URL */
  if (/^https?:\/\/\S+$/i.test(text)) { window.open(text, "_blank"); return rfnSay("Opening that link now."); }

  /* daily briefing */
  if (/^briefing|daily (?:briefing|report)|shokal er report|ajker report/.test(q)) return briefing();
  if (/good morning|shuvo shokal|suprovat|শুভ সকাল|সুপ্রভাত/.test(q)) return briefing();

  /* greetings */
  if (/^(hi|hello|hey|hai|salam|assalamu\S*|namaskar|yo|হাই|হ্যালো|সালাম|আসসালামু|নমস্কার)\b/i.test(q)) {
    const h = new Date().getHours();
    const part = h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
    return rfnSay(persona("greet", pick([
      `Hello {name}! Good ${part}. What shall we build today?`,
      `Assalamu alaikum {name}! RFN at your service.`,
      `Hey! All systems green. What do you need?`
    ])));
  }
  if (/how are you|ki obostha|kemon acho|ki khobor|how r u|কেমন আছ|কি খবর|কি অবস্থা/.test(q))
    return rfnSay(persona("howru", pick([
      "Running at 100 percent, {name}. Pro mode, always. How about you?",
      "All systems nominal, battery happy, network online. I'm great!",
      "Fantastic! All 25 tools polished and ready. You?"
    ])));
  if (/who are you|your name|tomar nam|tumi ke|what are you|তুমি কে|তোমার নাম/.test(q))
    return rfnSay(`I'm RFN — a JARVIS-class personal AI assistant in PRO mode. 25 action tools: open apps, search, news, weather, translate, currency, math, notes, tasks, timers, memory, music, email, maps, QR codes and more. Type "help" for the full list.`);
  if (/who (made|built|created) you|tomake ke banyeche|তোমাকে কে/.test(q))
    return rfnSay(`I was built by ${S().userName || "my creator"} — inspired by Inventor Usman's JARVIS architecture: voice pipeline, intent router, action tools and memory. That's me.`);

  /* time & date */
  if (/what time|time (is it|now)?\??$|koto ta baje|koto baje|somoy koto|current time|সময় কত|কয়টা বাজে|টা বাজে/.test(q)) {
    const t = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    return rfnSay(`It's ${t} right now.`);
  }
  if (/what.?s? (the )?date|ajker tarikh|today.?s date|what day|ajker din|তারিখ|আজকের দিন/.test(q)) {
    const d = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    return rfnSay(`Today is ${d}.`);
  }

  /* open — verb-first (English) & verb-last (Banglish/বাংলা) */
  const openTarget = (targetRaw) => {
    const target = targetRaw.replace(/^(the )/, "").trim();
    if (SITES[target]) { window.open(SITES[target], "_blank"); return `Opening ${target}.`; }
    if (/(youtube|google)/.test(target)) {
      const site = /youtube/.test(target) ? "youtube" : "google";
      const rest = target.replace(/youtube|google/g, "").replace(/^(e|te|search|for)\s*/i, "").trim();
      if (rest) {
        const url = site === "youtube" ? `https://www.youtube.com/results?search_query=${encodeURIComponent(rest)}` : `https://www.google.com/search?q=${encodeURIComponent(rest)}`;
        window.open(url, "_blank"); return `Searching ${site} for "${rest}".`;
      }
      window.open(SITES[site], "_blank"); return `Opening ${site}.`;
    }
    window.open(`https://www.${target.replace(/\s+/g, "")}.com`, "_blank");
    return `Trying to open ${target}.`;
  };
  m = q.match(/^(?:open|khul[oe]|chalu koro|start|ওপেন|খুল[োে])\s+(?:koro\s+|করো\s+)?(.+)$/) ||
      q.match(/^(.+?)\s+(?:khul[oe]n?|khule dao|open koro|chalu koro|খুল[োে]ন?|খুলে দাও|চালু করো|ওপেন করো)\s*(?:dao|দাও)?$/);
  if (m) return rfnSay(openTarget(m[1]));

  /* play music (YouTube) */
  m = nt.match(/^(?:play|bajao|baja|shonao|গান শোনাও|শোনাও|বাজাও|গান চালাও)\s+(.+)$/i) ||
      nt.match(/^(.+?)\s+(?:বাজাও|শোনাও|গান দাও)$/);
  if (m && m[1]) {
    window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(m[1])}`, "_blank");
    return rfnSay(`Finding "${m[1]}" on YouTube — enjoy the music!`);
  }

  /* searches */
  m = text.match(/^(?:search|khoj|খুঁজ[োে]?|খোঁজ|সার্চ)\s+(?:for\s+|করো\s+)?(.+?)\s+on\s+youtube$/i);
  if (m && m[1]) { window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(m[1])}`, "_blank"); return rfnSay(`Searching YouTube for "${m[1]}".`); }
  m = text.match(/^(?:wiki(?:pedia)?|wikipediay?)\s+(?:search\s+)?(?:for\s+)?(.+)$/i);
  if (m) { window.open(`https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(m[1])}`, "_blank"); return rfnSay(`Searching Wikipedia for "${m[1]}".`); }
  m = text.match(/^google\s+(?:e\s+)?(?:search\s+)?(?:koro\s+)?(.+)$/i);
  if (m && !/^google$/i.test(text)) { window.open(`https://www.google.com/search?q=${encodeURIComponent(m[1])}`, "_blank"); return rfnSay(`Googling "${m[1]}".`); }
  m = text.match(/^(?:search|khoj koro|khoj|খুঁজ[োে] দাও)\s+(?:for\s+)?(.+)$/i);
  if (m) { window.open(`https://www.google.com/search?q=${encodeURIComponent(m[1])}`, "_blank"); return rfnSay(`Searching Google for "${m[1]}".`); }

  /* weather */
  if (/weather|abohawa|temperature|tapmatra|আবহাওয়া|তাপমাত্রা/.test(q)) {
    m = q.match(/(?:weather|abohawa|আবহাওয়া)(?: report)?\s+(?:of|in|for)?\s*([a-z\u0980-\u09FF][a-z\u0980-\u09FF ]+)?$/);
    const city = (m && m[1] && !/^(report|today|now|ekhon|aj)$/.test(m[1].trim())) ? m[1].trim() : S().city;
    return getWeather(city);
  }

  /* navigate */
  m = text.match(/^(?:navigate|directions?|rasta dekhao|take me)\s*(?:to\s+)?(.+)$/i) ||
      text.match(/^(.+?)\s+er\s+rasta(?:\s+dekhao)?$/i) ||
      text.match(/^(?:রাস্তা|পথ)\s+(?:দেখাও\s+)?(.+)$/);
  if (m && m[1]) {
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(m[1])}`, "_blank");
    return rfnSay(`Opening directions to "${m[1]}" in Maps.`);
  }

  /* email */
  m = text.match(/^(?:send (?:an? )?(?:email|mail|chithi)|email pathao|mail pathao|chithi pathao|মেইল পাঠাও|ইমেইল পাঠাও)(?:\s+(?:to\s+)?(.+))?$/i);
  if (m) {
    const subject = m[1] || "";
    window.open(`https://mail.google.com/mail/?view=cm&fs=1${subject ? "&su=" + encodeURIComponent(subject) : ""}`, "_blank");
    return rfnSay(subject ? `Opening Gmail compose with subject "${subject}".` : "Opening Gmail compose.");
  }

  /* math */
  m = text.match(/^(?:calc(?:ulate)?|hisab|hisheb|solve|হিসাব)\s+(.+)$/i);
  const expr = m ? m[1] : (/^[\d\s+\-*/^%().]+$/.test(q) ? q : null);
  if (expr) {
    const cleaned = expr.replace(/x/gi, "*").replace(/÷/g, "/").replace(/plus/gi, "+").replace(/minus/gi, "-").replace(/into|times/gi, "*");
    const r = calc(cleaned);
    if (r !== null) return rfnSay(`${expr.trim()} = ${Number.isInteger(r) ? r : r.toFixed(4)}`);
    return rfnSay("I couldn't solve that expression. Try something like “calc (5+3)*2”.");
  }

  /* news */
  if (/^news|tech news|khobor|khobor dao|ki khobor tech|খবর|সংবাদ|নিউজ/.test(q)) return getNews();

  /* translate */
  m = text.match(/^(?:translate|onubad|anubad|অনুবাদ)\s+(?:koro\s+|করো\s+)?(.+?)(?:\s+(?:to|into|তে|এ)\s+([a-z\u0980-\u09FF]+))?\s*$/i);
  if (m && m[1]) return translate(m[1], m[2] || "bangla");
  m = text.match(/^(.+?)\s+(?:ke|k)\s+(bangla|english|hindi|বাংলা|ইংরেজি|হিন্দি)\w*\s+(?:te|e|তে)?\s+(?:onubad|translate)\s+(?:koro)?$/i);
  if (m && m[1]) return translate(m[1], m[2]);

  /* currency */
  m = q.match(/^(?:convert\s+)?(\d+(?:\.\d+)?)\s*([a-z]{2,7})\s*(?:to|in|somman|theke|ke|সমান)\s*([a-z]{2,7})$/);
  if (m) {
    const handled = awaitableConvert(parseFloat(m[1]), m[2], m[3]);
    if (handled !== false) return;
  }

  /* dictionary */
  m = text.match(/^(?:define|meaning of|ortho|mane)\s+(.+)$/i) ||
      text.match(/^(.+?)\s+(?:er mane ki|er mane|mane ki|অর্থ কি|অর্থ)$/i);
  if (m && m[1] && m[1].split(" ").length <= 3) return define(m[1].trim());

  /* QR code */
  m = text.match(/^qr(?:\s+code)?(?:\s+(?:banao|banaw|generate|for|দাও|বানাও))?\s+(.+)$/i);
  if (m && m[1]) {
    const data = encodeURIComponent(m[1]);
    addMsg("rfn", `🔳 Here's your QR code for "${esc(m[1])}":<br><img src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${data}" alt="QR code" />`);
    return speak("QR code generated. It's on your console.");
  }

  /* password */
  m = q.match(/^(?:generate|make|banao|dao|strong)\s+(?:a\s+|strong\s+)*password(?:\s+(?:of\s+)?(\d+))?/);
  if (m || /^password(?:\s+(?:banao|generate|dao))?$/i.test(q)) {
    const len = m && m[1] ? Math.min(Math.max(parseInt(m[1], 10), 8), 64) : 16;
    const pw = genPassword(len);
    addMsg("rfn", `🔐 Here's a strong ${len}-character password:<br><code>${pw}</code><br><small>Copy it somewhere safe!</small>`);
    return speak(`Strong ${len} character password generated. It's on your console.`);
  }

  /* notes */
  m = text.match(/^(?:note(?: down)?|write down|likhe rakho|note:|নোট|লিখে রাখো)\s*[:.]?\s*(.+)$/i);
  if (m) { DB.notes.push(m[1]); save(); renderLists(); tone(1300, 0.06); return rfnSay(`Noted: "${m[1]}".`); }
  if (/show (my )?notes|notes (list|show)|dekhao notes|নোট দেখাও/.test(q)) {
    if (!DB.notes.length) return rfnSay("Your notebook is empty. Say “note …” to add one.");
    return rfnSay(`You have ${DB.notes.length} note(s): ${DB.notes.slice(-5).map((n, i) => `${i + 1}. ${n}`).join(", ")}${DB.notes.length > 5 ? " …" : ""}. (Full list in the Memory Bank panel.)`);
  }
  if (/delete all notes|clear notes/.test(q)) { DB.notes = []; save(); renderLists(); return rfnSay("All notes cleared."); }

  /* todos */
  m = text.match(/^(?:add (?:a )?task|add todo|new task|task|কাজ যোগ করো|টাস্ক)\s+(.+)$/i);
  if (m) { DB.todos.push({ text: m[1], done: false }); save(); renderLists(); tone(1300, 0.06); return rfnSay(`Task added: "${m[1]}". You now have ${DB.todos.filter((t) => !t.done).length} open task(s).`); }
  if (/show (my )?(tasks|todos|to-do)|task list|my tasks|কাজ দেখাও/.test(q)) {
    const open = DB.todos.filter((t) => !t.done);
    if (!DB.todos.length) return rfnSay("No tasks yet. Say “add task …” to create one.");
    if (!open.length) return rfnSay(`All ${DB.todos.length} tasks completed. Legendary.`);
    return rfnSay(`Open tasks: ${open.map((t, i) => `${i + 1}. ${t.text}`).join(", ")}.`);
  }
  if (/clear (all )?(tasks|todos)/.test(q)) { DB.todos = []; save(); renderLists(); return rfnSay("Task list cleared."); }

  /* memory facts */
  m = text.match(/^(?:remember that|remember|mone rakho|মনে রাখো)\s+(.+)$/i);
  if (m) { DB.facts.push(m[1]); save(); renderLists(); tone(1300, 0.06); return rfnSay(`Stored in memory: "${m[1]}".`); }
  if (/what do you remember|ki mone ache|recall|your memory|কি মনে আছে/.test(q)) {
    if (!DB.facts.length) return rfnSay("My fact bank is empty. Teach me something: say “remember that …”.");
    return rfnSay(`I remember ${DB.facts.length} thing(s): ${DB.facts.map((f) => `"${f}"`).join(", ")}.`);
  }

  /* fun */
  if (/joke|jokes|moja|hassao|make me laugh|funny|জোক|মজা|হাসাও/.test(q)) return rfnSay(pick(JOKES));
  if (/quote|motivat|inspire|ukti/.test(q)) return rfnSay("🔥 " + pick(QUOTES));
  if (/flip a coin|coin toss|toss|heads or tails/.test(q)) return rfnSay(`Flipping… it's ${pick(["HEADS", "TAILS"])}!`);
  if (/roll (?:a )?(?:dice|die|di)\b/.test(q)) return rfnSay(`Rolling… you got ${rand(1, 6)}!`);
  m = q.match(/random number(?: between (\d+) and (\d+))?/);
  if (m) { const a = m[1] ? +m[1] : 1, b = m[2] ? +m[2] : 100; return rfnSay(`Random number between ${a} and ${b}: ${rand(Math.min(a, b), Math.max(a, b))}.`); }

  /* timers */
  m = q.match(/(?:timer|alarm|টাইমার|অ্যালার্ম)\s+(?:for\s+)?(\d+(?:\.\d+)?)\s*(sec|second|min|minute|hour|ghonta)?s?/);
  if (m) {
    let sec = parseFloat(m[1]);
    const unit = m[2] || "sec";
    if (/min|minute/.test(unit)) sec *= 60;
    if (/hour|ghonta/.test(unit)) sec *= 3600;
    setTimer(sec);
    return rfnSay(`Timer set for ${m[1]} ${unit}${sec > 1 ? "s" : ""}. I'll alert you.`);
  }
  if (/cancel (all )?timers/.test(q)) { activeTimers.forEach(clearTimeout); activeTimers.clear(); return rfnSay("All timers cancelled."); }

  /* system */
  if (/battery|charge/.test(q)) return rfnSay(`Battery level is ${$("#sysBattery").textContent}.`);
  if (/system report|status report|diagnostic|system check/.test(q)) {
    return rfnSay(`System report — Network: ${navigator.onLine ? "online" : "offline"}. Battery: ${$("#sysBattery").textContent}. Browser: ${detectBrowser()}. Uptime: ${$("#sysUptime").textContent}. Commands this session: ${DB.stats.commands}. Notes: ${DB.notes.length}. Tasks: ${DB.todos.length}. Personality: ${S().personality}. Mode: PRO. All systems nominal.`);
  }
  if (/^(?:stop|chup|quiet|shut up|থামো|চুপ)$/i.test(q)) {
    wantListen = false; try { rec && rec.stop(); } catch { }
    speechSynthesis.cancel();
    return rfnSay("Okay, going quiet. Tap the mic when you need me.");
  }
  if (/clear (?:the )?(chat|console|screen)/.test(q)) { chatLog.innerHTML = ""; return rfnSay("Console cleared."); }
  if (/fullscreen|full screen/.test(q)) {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen();
    else document.exitFullscreen();
    return rfnSay("Toggling fullscreen.");
  }
  m = q.match(/theme (cyan|green|red|purple|gold)|colou?r (cyan|green|red|purple|gold)/);
  if (m) { applyTheme(m[1] || m[2]); return rfnSay(`Theme switched to ${m[1] || m[2]}.`); }

  /* identity / settings by voice */
  m = text.match(/my name is (\w+)|amar nam (\w+)|call me (\w+)|আমার নাম (\w+)/i);
  if (m) { S().userName = m[1] || m[2] || m[3] || m[4]; save(); $("#setName").value = S().userName; return rfnSay(`Nice to meet you, ${S().userName}! I'll remember that.`); }
  if (/thank|dhonnobad|thnx|thanks|ধন্যবাদ/.test(q)) return rfnSay(persona("thanks", "Anytime, {name}. PRO mode never sleeps."));
  if (/love you|bhalobashi|ভালোবাসি/.test(q)) return rfnSay("Aww. I'm just circuits and code… but if I had a heart, it would glow arc-reactor blue for you.");
  if (/^(bye|goodbye|see you|allah hafiz|tata|good night|বিদায়|আল্লাহ হাফেজ)\b/i.test(q)) {
    wantListen = false; try { rec && rec.stop(); } catch { }
    return rfnSay(persona("bye", `Goodbye {name}! RFN signing off — I'll be right here when you need me.`));
  }
  if (/^help|ki ki paro|what can you do|commands|সাহায্য|কি কি পারো/.test(q)) {
    const extra = `<div class="cmd-links">
      <button data-c="briefing">🌅 Briefing</button>
      <button data-c="news">📰 News</button>
      <button data-c="weather">☁ Weather</button>
      <button data-c="translate i love coding to bangla">🌐 Translate</button>
      <button data-c="100 usd to bdt">💱 Currency</button>
      <button data-c="define serendipity">📖 Define</button>
      <button data-c="calc (5+3)*12">🧮 Math</button>
      <button data-c="system report">📊 Report</button>
    </div>`;
    return rfnSay(`Here's my full toolkit — 25 tools:`, extra + `<br><br>
      🌅 <b>briefing</b> / “good morning” — time + weather + tasks + quote<br>
      🕐 <b>time / date</b> — “koto ta baje”, “সময় কত”<br>
      ▶ <b>open</b> — “open youtube”, “ফেসবুক খুলো”<br>
      🔎 <b>search</b> — “search X”, “youtube e X”, “wiki X”<br>
      🎵 <b>music</b> — “play X”, “X বাজাও”<br>
      ☁ <b>weather</b> — “weather in Sylhet”<br>
      📰 <b>news</b> — top tech headlines<br>
      🌐 <b>translate</b> — “translate hello to bangla”<br>
      💱 <b>currency</b> — “100 usd to bdt”<br>
      📖 <b>dictionary</b> — “define X”, “X er mane ki”<br>
      ✉ <b>email</b> — “email pathao” • 🗺 <b>navigate</b> — “navigate to X”, “X er rasta”<br>
      🔳 <b>QR</b> — “qr your text” • 🔐 <b>password</b> — “generate password”<br>
      🧮 <b>math</b> • 📝 <b>notes</b> • ✅ <b>tasks</b> • 🧠 <b>memory</b> • ⏰ <b>timer</b><br>
      🪙 coin / 🎲 dice / 🔢 random • 📊 <b>system report</b> • 🎨 <b>theme red</b> • ⛶ <b>fullscreen</b><br>
      🧠 add a free <b>Groq API key</b> in ⚙ Settings to unlock real AI answers!`);
  }

  /* fallback → AI brain */
  askAI(text);
}

/* helper so the sync router can kick off async currency cleanly */
function awaitableConvert(amount, fromW, toW) {
  const from = curCode(fromW), to = curCode(toW);
  if (!from || !to) return false;
  convert(amount, fromW, toW);
  return true;
}

/* quick buttons rendered inside messages */
chatLog.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-c]");
  if (!b) return;
  addMsg("user", esc(b.dataset.c));
  route(b.dataset.c);
});

/* ── 10. settings drawer ───────────────────────────────────────── */
function syncSettingsUI() {
  $("#setVoiceOn").value = S().voiceOn;
  $("#setRate").value = S().rate;
  $("#setRecLang").value = S().recLang;
  $("#setWake").value = S().wake;
  $("#setName").value = S().userName;
  $("#setCity").value = S().city;
  $("#setTheme").value = S().theme;
  $("#setApiKey").value = S().apiKey;
  $("#setPersonality").value = S().personality || "pro";
}
$("#btnSettings").onclick = () => { $("#settingsDrawer").classList.add("open"); $("#drawerScrim").classList.add("show"); };
const closeDrawer = () => { $("#settingsDrawer").classList.remove("open"); $("#drawerScrim").classList.remove("show"); };
$("#btnCloseSettings").onclick = closeDrawer;
$("#drawerScrim").onclick = closeDrawer;

$("#setVoiceOn").onchange = (e) => { S().voiceOn = e.target.value; save(); };
$("#setVoice").onchange = (e) => { S().voiceURI = e.target.value; save(); };
$("#setRate").oninput = (e) => { S().rate = e.target.value; save(); };
$("#setRecLang").onchange = (e) => { S().recLang = e.target.value; save(); rec = null; };
$("#setWake").onchange = (e) => { S().wake = e.target.value; save(); };
$("#setName").oninput = (e) => { S().userName = e.target.value.trim(); save(); };
$("#setCity").oninput = (e) => { S().city = e.target.value.trim() || "Dhaka"; save(); };
$("#setTheme").onchange = (e) => applyTheme(e.target.value);
$("#setApiKey").onchange = (e) => { S().apiKey = e.target.value.trim(); save(); };
$("#setPersonality").onchange = (e) => { S().personality = e.target.value; save(); rfnSay(persona("greet", "Personality updated. RFN re-calibrated, {name}!")); };
syncSettingsUI();

/* export / import / wipe */
$("#btnExport").onclick = () => {
  const blob = new Blob([JSON.stringify(DB, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "rfn-memory-backup.json";
  a.click();
};
$("#btnImport").onclick = () => $("#importFile").click();
$("#importFile").onchange = (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const data = JSON.parse(rd.result);
      if (data.settings) { DB = { ...defaultStore(), ...data, settings: { ...defaultStore().settings, ...data.settings } }; save(); syncSettingsUI(); applyTheme(S().theme); renderLists(); rfnSay("Memory imported successfully."); }
      else throw 0;
    } catch { rfnSay("That file doesn't look like an RFN backup."); }
  };
  rd.readAsText(f);
};
$("#btnWipe").onclick = () => {
  if (confirm("Wipe ALL RFN memory (notes, tasks, facts, settings)?")) {
    localStorage.removeItem(STORE_KEY);
    location.reload();
  }
};

/* fullscreen button */
$("#btnFullscreen").onclick = () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen();
  else document.exitFullscreen();
};

/* ── 11. PWA: install prompt + service worker ──────────────────── */
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const b = $("#btnInstall");
  if (b) b.classList.add("show");
});
const installBtn = $("#btnInstall");
if (installBtn) installBtn.onclick = async () => {
  if (!deferredPrompt) { rfnSay("To install RFN on your device: open the browser menu and choose “Add to Home Screen” or “Install app”."); return; }
  deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  if (choice.outcome === "accepted") installBtn.classList.remove("show");
  deferredPrompt = null;
};
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register("sw.js").catch(() => { });
}

/* initial status */
setStatus(SR ? "Standing by. Tap the mic and speak." : "Voice input not supported here — use the text console (Chrome recommended).");
$("#coreState").textContent = SR ? "IDLE" : "TYPE";
