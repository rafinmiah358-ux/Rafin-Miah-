# Rafin-Miah-

## 🤖 RFN — JARVIS OS (advanced personal AI assistant)

An advanced, JARVIS-style AI voice assistant — inspired by **Inventor Usman**'s
"build your own JARVIS" architecture (voice pipeline → intent router → action
tools → memory bank). Voice in, actions out. **PRO MODE: always on.**

### ✨ What it does (v1.0)
- 🎙 **Voice input** (Web Speech API) — continuous listening + optional "RFN" wake word
- 🗣 **Voice output** — speech synthesis with voice picker, speed & Bangla voice support
- 🧭 **30+ commands** in **English + Banglish** (`"koto ta baje"`, `"youtube khulo"`, `"search …"`)
- 🛠 **17 action tools**: open apps/sites, Google/YouTube/Wikipedia search, weather
  (Open-Meteo, no key), safe math engine, notes, to-dos, learned facts, timers with
  alarm, coin/dice/random, battery & system report, themes, fullscreen
- 🧠 Optional **Groq LLM brain** (free API key) → answers any open-ended question
- 💾 Persistent memory (localStorage) + export/import backup
- 📊 HUD: arc-reactor core, waveform, live clock, battery/network/uptime
- 📱 Fully responsive **mobile** layout (PWA manifest included)

### ▶ Run it
```bash
cd rfn-jarvis
python3 -m http.server 3000     # open http://localhost:3000 in Chrome
```
> Tip: use **Chrome** for full voice support. Add a free Groq API key in
> ⚙ Settings to unlock real AI answers.

### 🗺 Roadmap
See **[ROADMAP.md](ROADMAP.md)** for the daily build plan (next: Bangla NLU,
news/translator/music tools, PWA install + wake word, personality packs, test suite).
