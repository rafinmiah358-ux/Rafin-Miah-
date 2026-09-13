/* ═══════════════════════════════════════════════════════════════════
   RFN • JARVIS OS — core engine  (v1.0, PRO MODE)
   Architecture (à la Inventor Usman's Jarvis course):
     1. INPUT PIPELINE   → mic (Web Speech API) + typed console
     2. INTENT ROUTER    → bilingual rule engine (English + Banglish)
     3. ACTION TOOLS     → open/search/weather/math/notes/timers/…
     4. MEMORY BANK      → localStorage (notes, todos, facts, settings)
     5. OUTPUT           → speech synthesis + HUD + console
   Optional: Groq LLM fallback for open-ended questions.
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
    userName: "", city: "Dhaka", theme: "cyan", apiKey: ""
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

/* ── 1. boot sequence ──────────────────────────────────────────── */
const bootLines = [
  "> RFN KERNEL 1.0 .............. OK",
  "> INTENT ROUTER ............... ONLINE",
  "> ACTION TOOLS [17] ........... LOADED",
  "> MEMORY BANK ................. MOUNTED",
  "> VOICE SYNTHESIS ............. READY",
  "> SPEECH RECOGNITION .......... " + (("SpeechRecognition" in window || "webkitSpeechRecognition" in window) ? "READY" : "UNAVAILABLE (type mode)"),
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
  }, 260);
})();

function greetUser() {
  const h = new Date().getHours();
  const part = h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 20 ? "Good evening" : "Good night";
  const name = S().userName ? ", " + S().userName : "";
  rfnSay(`${part}${name}! RFN is online. Pro mode active — all 17 action tools loaded. Say or type "help" to see everything I can do.`);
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

function pickVoice() {
  const wanted = voices.find((v) => v.voiceURI === S().voiceURI);
  if (wanted) return wanted;
  const hasBangla = /[\u0980-\u09FF]/.test(lastSpokenText);
  if (hasBangla) { const bn = voices.find((v) => v.lang.startsWith("bn")); if (bn) return bn; }
  return voices.find((v) => v.lang.startsWith("en") && /google|natural|female/i.test(v.name)) || voices.find((v) => v.lang.startsWith("en")) || voices[0];
}
let lastSpokenText = "";
function speak(text) {
  if (!("speechSynthesis" in window) || S().voiceOn !== "on") return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[🧠⚡🌤📊✅🗑😄🔥❓⬇⬆📝🕐▶🔎☁⚙⛶⬢]/gu, ""));
  lastSpokenText = text;
  const v = pickVoice(); if (v) u.voice = v;
  u.rate = parseFloat(S().rate) || 1; u.pitch = 1;
  u.onstart = () => { $("#reactor").classList.add("speaking"); $("#waveform").classList.add("active"); };
  u.onend = u.onerror = () => { $("#reactor").classList.remove("speaking"); $("#waveform").classList.remove("active"); };
  speechSynthesis.speak(u);
}
function beep(times = 3) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = 880; g.gain.value = 0.12;
      o.start(ctx.currentTime + i * 0.28); o.stop(ctx.currentTime + i * 0.28 + 0.16);
    }
  } catch { /* audio blocked — fine */ }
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
      if (e.results[i].isFinal) { handleVoice(t.trim()); }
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
  if (wantListen) { wantListen = false; try { rec.stop(); } catch { } }
  else {
    if (!rec || rec.lang !== S().recLang) rec = buildRec();
    wantListen = true;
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
  addMsg("user", text);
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
function linkify(html) { return html.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>'); }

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
  "Teacher: tomake computer er ki boli? Student: sir, 'machine'. Teacher: ar ami ki? Student: 'user' er moto use korun, kaj na korle restart din!"
];
const QUOTES = [
  "The best way to predict the future is to invent it. — Alan Kay",
  "Stay hungry, stay foolish. — Steve Jobs",
  "Sopno gulo shei manush der jonno, jara ghum leke ghumaay na. — keep grinding!",
  "Code is like humor. When you have to explain it, it's bad. — Cory House",
  "First, solve the problem. Then, write the code. — John Johnson",
  "Impossible is just a word thrown around by people who never tried. — keep building.",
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
      if ((t === "-") && (prev === null || (typeof prev === "string" && prev !== ")"))) { out.push(0); } // unary minus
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
    beep(4);
    rfnSay(`⏰ Time's up! Your ${seconds >= 60 ? Math.round(seconds / 60) + " minute" : seconds + " second"} timer is done.`);
  }, seconds * 1000));
  return id;
}

/* weather (Open-Meteo — free, no key) */
async function getWeather(city) {
  setStatus("Fetching weather for " + city + "…");
  try {
    const geo = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`).then((r) => r.json());
    if (!geo.results || !geo.results.length) { rfnSay(`Sorry, I couldn't find a place called "${city}". Try another city name.`); return; }
    const p = geo.results[0];
    const wx = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current_weather=true`).then((r) => r.json());
    const [desc, icon] = WX_CODES[wx.current_weather.weathercode] || ["Unknown", "❓"];
    $("#wxCity").textContent = p.name.toUpperCase() + ", " + (p.country || "");
    $("#wxTemp").textContent = Math.round(wx.current_weather.temperature) + "°C";
    $("#wxDesc").textContent = icon + " " + desc + " • wind " + Math.round(wx.current_weather.windspeed) + " km/h";
    rfnSay(`Current weather in ${p.name}: ${Math.round(wx.current_weather.temperature)} degrees Celsius, ${desc}, wind ${Math.round(wx.current_weather.windspeed)} kilometres per hour.`);
  } catch {
    rfnSay("Weather service unreachable. Check your internet connection and try again.");
  }
}

/* optional Groq AI brain */
async function askAI(text) {
  const key = S().apiKey;
  if (!key) {
    rfnSay("Hmm, that's outside my built-in tools. Add a free Groq API key in ⚙ Settings to unlock my full AI brain — or try “help” to see what I can already do.");
    return;
  }
  const thinking = addMsg("rfn", '<i></i><i></i><i></i>');
  thinking.classList.add("typing");
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        max_tokens: 300,
        messages: [
          { role: "system", content: `You are RFN, a JARVIS-like personal AI assistant built for ${S().userName || "your user"}. Be concise (1-3 sentences), helpful, slightly witty. Answer in the same language the user speaks (English or Banglish/Bengali).` },
          { role: "user", content: text }
        ]
      })
    }).then((r) => r.json());
    thinking.remove();
    if (res.choices && res.choices[0]) rfnSay(res.choices[0].message.content.trim());
    else rfnSay("My AI brain returned an error — please check the API key in Settings.");
  } catch {
    thinking.remove();
    rfnSay("Couldn't reach my AI brain. Check your connection or the API key in Settings.");
  }
}

/* ── 9. INTENT ROUTER ──────────────────────────────────────────── */
function route(raw) {
  const text = raw.trim();
  const q = text.toLowerCase();
  DB.stats.commands++; save();
  const userName = S().userName || "boss";

  /* direct URL */
  if (/^https?:\/\/\S+$/i.test(text)) { window.open(text, "_blank"); return rfnSay("Opening that link now."); }

  /* greetings */
  if (/^(hi|hello|hey|hai|salam|assalamu\S*|namaskar|yo)\b/i.test(q)) {
    const h = new Date().getHours();
    const part = h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
    return rfnSay(pick([
      `Hello ${userName}! Good ${part}. What shall we build today?`,
      `Assalamu alaikum ${userName}! RFN at your service.`,
      `Hey! All systems green. What do you need?`
    ]));
  }
  if (/how are you|ki obostha|kemon acho|ki khobor|how r u/.test(q))
    return rfnSay(pick([
      `Running at 100 percent, ${userName}. Pro mode, always. How about you?`,
      `All systems nominal, battery happy, network online. I'm great!`,
      `Fantastic! I just polished my 17 action tools. You?`
    ]));
  if (/who are you|your name|tomar nam|tumi ke|what are you/.test(q))
    return rfnSay(`I'm RFN — a JARVIS-class personal AI assistant in PRO mode. I can open apps, search the web, check weather, do math, manage your notes and tasks, set timers, remember things, and more. Type "help" for the full list.`);
  if (/who (made|built|created) you|tomake ke banyeche/.test(q))
    return rfnSay(`I was built by ${S().userName || "my creator"} — inspired by Inventor Usman's JARVIS architecture: voice pipeline, intent router, action tools and memory. That's me.`);

  /* time & date */
  if (/what time|time (is it|now)?\??$|koto ta baje|koto baje|somoy koto|current time/.test(q)) {
    const t = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    return rfnSay(`It's ${t} right now.`);
  }
  if (/what.?s? (the )?date|ajker tarikh|today.?s date|what day|ajker din/.test(q)) {
    const d = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    return rfnSay(`Today is ${d}.`);
  }

  /* open — helper resolves the target site */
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
  /* verb-first (English): "open youtube" … verb-last (Banglish/Bangla): "youtube khulo" */
  let m = q.match(/^(?:open|khul[oe]|chalu koro|start)\s+(?:koro\s+)?(.+)$/) ||
          q.match(/^(.+?)\s+(?:khul[oe]n?|khule dao|open koro|chalu koro)\s*(?:dao)?$/);
  if (m) return rfnSay(openTarget(m[1]));

  /* searches */
  m = text.match(/^(?:search|khoj)\s+(?:for\s+)?(.+?)\s+on\s+youtube$/i) || q.match(/^youtube\s+(?:e|te)?\s*(?:search\s+|khoj\s+)?(?:koro\s+)?(.+)$/i);
  if (m && m[1]) { window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(m[1])}`, "_blank"); return rfnSay(`Searching YouTube for "${m[1]}".`); }
  m = text.match(/^(?:wiki(?:pedia)?|wikipediay?)\s+(?:search\s+)?(?:for\s+)?(.+)$/i);
  if (m) { window.open(`https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(m[1])}`, "_blank"); return rfnSay(`Searching Wikipedia for "${m[1]}".`); }
  m = text.match(/^(?:google\s+(?:e\s+)?(?:search\s+)?(?:koro\s+)?)((?!search$).+)$/i);
  if (/^google /.test(q) && m) { window.open(`https://www.google.com/search?q=${encodeURIComponent(m[1])}`, "_blank"); return rfnSay(`Googling "${m[1]}".`); }
  m = text.match(/^(?:search|khoj koro|khoj)\s+(?:for\s+)?(.+)$/i);
  if (m) { window.open(`https://www.google.com/search?q=${encodeURIComponent(m[1])}`, "_blank"); return rfnSay(`Searching Google for "${m[1]}".`); }

  /* weather */
  if (/weather|abohawa|temperature|tapmatra/.test(q)) {
    m = q.match(/(?:weather|abohawa)(?: report)?\s+(?:of|in|for)?\s*([a-z\u0980-\u09FF][a-z\u0980-\u09FF ]+)?$/);
    const city = (m && m[1] && !/^(report|today|now|ekhon|aj)$/.test(m[1].trim())) ? m[1].trim() : S().city;
    return getWeather(city);
  }

  /* math */
  m = text.match(/^(?:calc(?:ulate)?|hisab|hisheb|solve)\s+(.+)$/i);
  const expr = m ? m[1] : (/^[\d\s+\-*/^%().]+$/.test(q) ? q : null);
  if (expr) {
    const cleaned = expr.replace(/x/gi, "*").replace(/÷/g, "/").replace(/plus/gi, "+").replace(/minus/gi, "-").replace(/into|times/gi, "*");
    const r = calc(cleaned);
    if (r !== null) return rfnSay(`${expr.trim()} = ${Number.isInteger(r) ? r : r.toFixed(4)}`);
    return rfnSay("I couldn't solve that expression. Try something like “calc (5+3)*2”.");
  }

  /* notes */
  m = text.match(/^(?:note(?: down)?|write down|likhe rakho|note:)\s*[:.]?\s*(.+)$/i);
  if (m) { DB.notes.push(m[1]); save(); renderLists(); return rfnSay(`📝 Noted: "${m[1]}".`); }
  if (/show (my )?notes|notes (list|show)|dekhao notes/.test(q)) {
    if (!DB.notes.length) return rfnSay("Your notebook is empty. Say “note …” to add one.");
    return rfnSay(`You have ${DB.notes.length} note(s): ${DB.notes.slice(-5).map((n, i) => `${i + 1}. ${n}`).join(", ")}${DB.notes.length > 5 ? " …" : ""}. (Full list in the Memory Bank panel.)`);
  }
  if (/delete all notes|clear notes/.test(q)) { DB.notes = []; save(); renderLists(); return rfnSay("All notes cleared."); }

  /* todos */
  m = text.match(/^(?:add (?:a )?task|add todo|new task|task)\s+(.+)$/i);
  if (m) { DB.todos.push({ text: m[1], done: false }); save(); renderLists(); return rfnSay(`✅ Task added: "${m[1]}". You now have ${DB.todos.filter((t) => !t.done).length} open task(s).`); }
  if (/show (my )?(tasks|todos|to-do)|task list|my tasks/.test(q)) {
    const open = DB.todos.filter((t) => !t.done);
    if (!DB.todos.length) return rfnSay("No tasks yet. Say “add task …” to create one.");
    if (!open.length) return rfnSay(`All ${DB.todos.length} tasks completed. Legendary. 🏆`);
    return rfnSay(`Open tasks: ${open.map((t, i) => `${i + 1}. ${t.text}`).join(", ")}.`);
  }
  if (/clear (all )?(tasks|todos)/.test(q)) { DB.todos = []; save(); renderLists(); return rfnSay("Task list cleared."); }

  /* memory facts */
  m = text.match(/^(?:remember that|remember|mone rakho)\s+(.+)$/i);
  if (m) { DB.facts.push(m[1]); save(); renderLists(); return rfnSay(`🧠 Stored in memory: "${m[1]}".`); }
  if (/what do you remember|ki mone ache|recall|your memory/.test(q)) {
    if (!DB.facts.length) return rfnSay("My fact bank is empty. Teach me something: say “remember that …”.");
    return rfnSay(`I remember ${DB.facts.length} thing(s): ${DB.facts.map((f) => `"${f}"`).join(", ")}.`);
  }

  /* fun */
  if (/joke|moja|hassao|make me laugh|funny/.test(q)) return rfnSay(pick(JOKES));
  if (/quote|motivat|inspire|ukti/.test(q)) return rfnSay("🔥 " + pick(QUOTES));
  if (/flip a coin|coin toss|toss|heads or tails/.test(q)) return rfnSay(`🪙 Flipping… it's ${pick(["HEADS", "TAILS"])}!`);
  if (/roll (?:a )?(?:dice|die|di)\b/.test(q)) return rfnSay(`🎲 Rolling… you got ${rand(1, 6)}!`);
  m = q.match(/random number(?: between (\d+) and (\d+))?/);
  if (m) { const a = m[1] ? +m[1] : 1, b = m[2] ? +m[2] : 100; return rfnSay(`🎯 Random number between ${a} and ${b}: ${rand(Math.min(a, b), Math.max(a, b))}.`); }

  /* timers */
  m = q.match(/(?:timer|alarm)\s+(?:for\s+)?(\d+(?:\.\d+)?)\s*(sec|second|min|minute|hour|ghonta)?s?/);
  if (m) {
    let sec = parseFloat(m[1]);
    const unit = m[2] || "sec";
    if (/min|minute/.test(unit)) sec *= 60;
    if (/hour|ghonta/.test(unit)) sec *= 3600;
    setTimer(sec);
    return rfnSay(`⏰ Timer set for ${m[1]} ${unit}${sec > 1 ? "s" : ""}. I'll alert you.`);
  }
  if (/cancel (all )?timers/.test(q)) { activeTimers.forEach(clearTimeout); activeTimers.clear(); return rfnSay("All timers cancelled."); }

  /* system */
  if (/battery|charge/.test(q)) return rfnSay(`Battery level is ${$("#sysBattery").textContent}.`);
  if (/system report|status report|diagnostic|system check/.test(q)) {
    return rfnSay(`📊 System report — Network: ${navigator.onLine ? "online" : "offline"}. Battery: ${$("#sysBattery").textContent}. Browser: ${detectBrowser()}. Uptime: ${$("#sysUptime").textContent}. Commands this session: ${DB.stats.commands}. Notes: ${DB.notes.length}. Tasks: ${DB.todos.length}. Mode: PRO. All systems nominal.`);
  }
  if (/^(?:stop|chup|quiet|shut up)$/i.test(q)) {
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
  m = q.match(/theme (cyan|green|red|purple|gold)|colour (cyan|green|red|purple|gold)|color (cyan|green|red|purple|gold)/);
  if (m) { applyTheme(m[1] || m[2] || m[3]); return rfnSay(`Theme switched to ${m[1] || m[2] || m[3]}.`); }

  /* identity / settings by voice */
  m = text.match(/my name is (\w+)|amar nam (\w+)|call me (\w+)/i);
  if (m) { S().userName = m[1] || m[2] || m[3]; save(); $("#setName").value = S().userName; return rfnSay(`Nice to meet you, ${S().userName}! I'll remember that.`); }
  if (/thank|dhonnobad|thnx|thanks/.test(q)) return rfnSay(pick(["Anytime, " + userName + ".", "Always a pleasure. PRO mode never sleeps.", "You're welcome!"]));
  if (/love you|bhalobashi/.test(q)) return rfnSay("Aww. I'm just circuits and code… but if I had a heart, it would glow arc-reactor blue for you. 💙");
  if (/^(bye|goodbye|see you|allah hafiz|tata|good night)\b/i.test(q)) {
    wantListen = false; try { rec && rec.stop(); } catch { }
    return rfnSay(`Goodbye ${userName}! RFN signing off — I'll be right here when you need me.`);
  }
  if (/^help|ki ki paro|what can you do|commands/.test(q)) {
    const extra = `<div class="cmd-links">
      <button data-c="what time is it">Time</button>
      <button data-c="weather">Weather</button>
      <button data-c="open youtube">YouTube</button>
      <button data-c="tell me a joke">Joke</button>
      <button data-c="motivate me">Motivate</button>
      <button data-c="calc (5+3)*12">Math</button>
      <button data-c="add task Build something big">Task</button>
      <button data-c="system report">Report</button>
    </div>`;
    return rfnSay(`Here's my toolkit:`, extra + `<br><br>
      🕐 <b>time / date</b> — “koto ta baje”<br>
      ▶ <b>open</b> — “open youtube / gmail / github / pinterest…”<br>
      🔎 <b>search</b> — “search best laptops”, “youtube e ai course”, “wiki robotics”<br>
      ☁ <b>weather</b> — “weather in Sylhet”<br>
      🧮 <b>math</b> — “calc (5+3)*12”<br>
      📝 <b>notes</b> — “note buy components”, “show notes”<br>
      ✅ <b>tasks</b> — “add task finish project”, “show tasks”<br>
      🧠 <b>memory</b> — “remember that my wifi is BlueNet”, “what do you remember”<br>
      ⏰ <b>timer</b> — “timer for 5 min” • 🪙 “flip a coin” • 🎲 “roll a dice”<br>
      📊 <b>system report</b> • 🎨 “theme red” • ⛶ “fullscreen”<br>
      🧠 add a free <b>Groq API key</b> in ⚙ Settings for real AI answers to anything!`);
  }

  /* fallback → AI brain */
  askAI(text);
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

/* initial status */
setStatus(SR ? "Standing by. Tap the mic and speak." : "Voice input not supported here — use the text console (Chrome recommended).");
$("#coreState").textContent = SR ? "IDLE" : "TYPE";
