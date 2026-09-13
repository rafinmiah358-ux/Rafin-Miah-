#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════
   RFN • JARVIS OS — integration test suite
   Loads the REAL js/app.js inside a stubbed browser environment
   (vm sandbox) and drives route() end-to-end, including async tools
   with canned API responses. Run: node tests/run-tests.js
   ═══════════════════════════════════════════════════════════════════ */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

/* ── canned network responses ──────────────────────────────────── */
const CANNED = {
  "geocoding-api.open-meteo.com": { results: [{ name: "Dhaka", country: "Bangladesh", latitude: 23.7, longitude: 90.4 }] },
  "api.open-meteo.com": { current_weather: { temperature: 31.4, weathercode: 2, windspeed: 12 } },
  "hacker-news.firebaseio.com/v0/topstories.json": [101, 102, 103, 104, 105],
  "hacker-news.firebaseio.com/v0/item/": { title: "Test story", url: "https://example.com/story" },
  "api.mymemory.translated.net": { responseStatus: 200, responseData: { translatedText: "আমি কোডিং ভালোবাসি" } },
  "open.er-api.com": { result: "success", rates: { BDT: 117.5, USD: 1 / 117.5 } },
  "api.dictionaryapi.dev": [{ word: "serendipity", meanings: [{ partOfSpeech: "noun", definitions: [{ definition: "a happy accident" }] }] }]
};
async function cannedFetch(url) {
  const u = String(url);
  let payload = {};
  for (const [key, val] of Object.entries(CANNED)) {
    if (u.includes(key)) { payload = val; break; }
  }
  return { json: async () => JSON.parse(JSON.stringify(payload)) };
}

/* ── DOM stubs ─────────────────────────────────────────────────── */
function makeEl(sel) {
  const el = {
    selector: sel, children: [], value: "", checked: false, dataset: {}, style: {}, files: [],
    scrollTop: 0, scrollHeight: 0, _html: "", _text: "",
    classList: {
      _s: new Set(),
      add(...c) { c.forEach((x) => this._s.add(x)); },
      remove(...c) { c.forEach((x) => this._s.delete(x)); },
      toggle(c) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); },
      contains(c) { return this._s.has(c); }
    },
    addEventListener() { }, removeEventListener() { },
    appendChild(ch) { el.children.push(ch); return ch; },
    remove() { }, click() { }, closest: () => null,
    querySelector: () => makeEl(sel + ">sub"),
    querySelectorAll: () => [],
    get textContent() { return this._text; },
    set textContent(v) { this._text = String(v); },
    get innerHTML() { return this._html; },
    set innerHTML(v) { this._html = String(v); if (sel === "#chatLog" && String(v) === "") el.children.length = 0; }
  };
  return el;
}
const elements = {};
const docElement = { dataset: {}, requestFullscreen: () => Promise.resolve() };
const documentStub = {
  querySelector: (s) => elements[s] || (elements[s] = makeEl(s)),
  querySelectorAll: () => [],
  createElement: (t) => makeEl("<" + t + ">"),
  documentElement: docElement,
  exitFullscreen: () => { }, fullscreenElement: null,
  createObjectURL: () => "blob:test",
  addEventListener() { }
};

/* in-memory localStorage */
const memStore = (() => {
  const m = {};
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; }
  };
})();

const openedUrls = [];
const sandbox = {
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  Math, JSON, Date, Promise, Array, Object, String, Number, RegExp, Error,
  parseFloat, parseInt, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
  Map, Set, Symbol, Reflect,
  document: documentStub,
  location: { reload() { }, protocol: "http:" },
  confirm: () => true, alert() { },
  localStorage: memStore,
  navigator: {
    onLine: true, userAgent: "RFNTest Chrome/120",
    vibrate() { },
    getBattery: () => Promise.resolve({ level: 0.87, charging: true, addEventListener() { } })
  },
  speechSynthesis: {
    getVoices: () => [], cancel() { },
    speak(u) { if (u.onstart) u.onstart(); if (u.onend) u.onend(); },
    onvoiceschanged: null
  },
  SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
  fetch: cannedFetch,
  open: (url) => { openedUrls.push(String(url)); },
  addEventListener() { },
  Blob: class { },
  URL: { createObjectURL: () => "blob:test" }
};
sandbox.window = sandbox;

/* ── load the real app ─────────────────────────────────────────── */
const src = fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");
const ctx = vm.createContext(sandbox);
vm.runInContext(src, ctx, { filename: "app.js" });

const route = vm.runInContext("route", ctx);
const chatLogStub = elements["#chatLog"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function rfnMsgs() {
  return chatLogStub.children.filter((c) => /rfn/.test(c.className || ""));
}
function lastRfnHtml() {
  const msgs = rfnMsgs();
  return msgs.length ? msgs[msgs.length - 1]._html : "";
}
function lastRfnText() {
  return lastRfnHtml().replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

/* ── test runner ───────────────────────────────────────────────── */
let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail = "") {
  if (cond) { pass++; console.log("PASS  " + name); }
  else { fail++; failures.push(name); console.log("FAIL  " + name + (detail ? "  → " + detail : "")); }
}
async function t(name, cmd, test, wait = 30) {
  const before = rfnMsgs().length;
  route(cmd);
  if (wait) await sleep(wait);
  const got = rfnMsgs().length > before;
  try { check(name, got && test(), got ? "" : "no reply produced"); }
  catch (e) { check(name, false, e.message); }
}

(async () => {
  await sleep(3500); // let the boot sequence + greeting finish

  /* basics */
  await t("time (en)", "what time is it", () => /\d{1,2}:\d{2}/.test(lastRfnText()));
  await t("time (banglish)", "koto ta baje", () => /\d{1,2}:\d{2}/.test(lastRfnText()));
  await t("time (বাংলা)", "সময় কত", () => /\d{1,2}:\d{2}/.test(lastRfnText()));
  await t("date", "what's the date", () => /(Today is|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)/i.test(lastRfnText()));

  /* open */
  await t("open youtube", "open youtube", () => /opening youtube/i.test(lastRfnText()) && openedUrls.some((u) => u.includes("youtube.com")));
  await t("banglish verb-last open", "youtube khulo", () => openedUrls.filter((u) => u.includes("youtube.com")).length >= 2);
  await t("বাংলা open (site mapped)", "ফেসবুক খুলো", () => openedUrls.some((u) => u.includes("facebook.com")));

  /* search */
  await t("google search", "search machine learning", () => openedUrls.some((u) => u.includes("google.com/search?q=machine")));
  await t("youtube search", "search ai course on youtube", () => openedUrls.some((u) => u.includes("youtube.com/results")));
  await t("wikipedia search", "wiki robotics", () => openedUrls.some((u) => u.includes("wikipedia.org")));

  /* play music */
  await t("play music", "play shape of you", () => openedUrls.some((u) => u.includes("youtube.com/results?search_query=shape")));

  /* math */
  await t("math calc", "calc (5+3)*12", () => lastRfnText().includes("96"));
  await t("math bare expression", "2^10+1", () => lastRfnText().includes("1025"));

  /* memory tools */
  await t("note add", "note buy arduino", () => lastRfnText().includes("buy arduino"));
  await t("note stored", "show notes", () => lastRfnText().includes("buy arduino"));
  await t("task add", "add task build rf v3", () => lastRfnText().includes("build rf v3"));
  await t("task list", "show tasks", () => lastRfnText().includes("build rf v3"));
  await t("remember fact", "remember that my wifi is bluenet", () => lastRfnText().includes("bluenet"));
  await t("recall fact", "what do you remember", () => lastRfnText().includes("bluenet"));
  await t("বাংলা remember", "মনে রাখো আমার শহর ঢাকা", () => lastRfnText().includes("ঢাকা"));

  /* fun + misc */
  await t("joke", "tell me a joke", () => lastRfnText().length > 10);
  await t("quote", "motivate me", () => lastRfnText().length > 10);
  await t("coin flip", "flip a coin", () => /HEADS|TAILS/.test(lastRfnText()));
  await t("dice roll", "roll a dice", () => /\b[1-6]\b/.test(lastRfnText()));
  await t("random number", "random number between 5 and 9", () => /\b[5-9]\b/.test(lastRfnText()));
  await t("timer set", "timer for 2 min", () => /timer set/i.test(lastRfnText()));
  await t("theme switch", "theme red", () => docElement.dataset.theme === "red");
  await t("set name", "my name is Rafin", () => lastRfnText().includes("Rafin"));
  await t("system report", "system report", () => /PRO/.test(lastRfnText()) && /Chrome/.test(lastRfnText()));
  await t("help", "help", () => /toolkit/i.test(lastRfnText()));

  /* async web tools (canned APIs) */
  await t("weather", "weather", () => lastRfnText().includes("Dhaka") && lastRfnText().includes("31"), 150);
  await t("news", "news", () => lastRfnHtml().includes("Test story"), 200);
  await t("translate", "translate i love coding to bangla", () => lastRfnText().includes("আমি কোডিং ভালোবাসি"), 200);
  await t("currency", "100 usd to bdt", () => lastRfnText().includes("11,750") || lastRfnText().includes("11750"), 200);
  await t("dictionary", "define serendipity", () => lastRfnText().includes("a happy accident"), 200);
  await t("briefing", "briefing", () => /Briefing/i.test(lastRfnText()) && lastRfnText().includes("Dhaka"), 300);

  /* qr + password (sync tools) */
  await t("qr code", "qr hello world", () => lastRfnHtml().includes("api.qrserver.com"));
  await t("password", "generate password", () => {
    const m = lastRfnHtml().match(/<code>([^<]+)<\/code>/);
    return !!m && m[1].length === 16;
  });

  /* navigate + email */
  await t("navigate", "navigate to gulshan", () => openedUrls.some((u) => u.includes("maps") && u.includes("gulshan")));
  await t("banglish navigate", "banani er rasta", () => openedUrls.some((u) => u.includes("banani")));
  await t("email compose", "email pathao", () => openedUrls.some((u) => u.includes("mail.google.com")));

  /* fallback without API key */
  await t("fallback suggestions", "what is quantum computing", () => /Groq/i.test(lastRfnText()), 100);

  /* banglish verb check + greeting */
  await t("how are you (banglish)", "ki obostha", () => lastRfnText().length > 5);
  await t("greeting", "hello", () => /morning|afternoon|evening|Assalamu|Hello|Hey|Working/i.test(lastRfnText()));

  console.log(`\n${pass} passed, ${fail} failed` + (failures.length ? "  → " + failures.join(", ") : ""));
  process.exit(fail ? 1 : 0);
})();
