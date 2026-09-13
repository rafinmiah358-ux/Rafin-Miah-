# Rafin-Miah-

## 🤖 RFN — JARVIS OS v2.0 (complete personal AI assistant)

An advanced, JARVIS-style AI voice assistant — inspired by **Inventor Usman**'s
"build your own JARVIS" architecture (voice pipeline → intent router → action
tools → memory bank). Voice in, actions out. **PRO MODE: always on.**

### ✨ Highlights (v2.0 — full build)
- 🎙 **Voice in/out** — Web Speech API + speech synthesis, optional "RFN" wake word
- 🧭 **English + Banglish + বাংলা** — `"koto ta baje"`, `"youtube khulo"`, `"ফেসবুক খুলো"`, `"সময় কত"`
- 🛠 **25+ action tools**: briefing, time/date, open apps, Google/YouTube/Wiki search,
  music, weather 📰 news, 🌐 translate, 💱 currency, 📖 dictionary, ✉ email, 🗺 navigate,
  🔳 QR codes, 🔐 passwords, 🧮 math, 📝 notes, ✅ tasks, 🧠 facts, ⏰ timers,
  🪙 coin / 🎲 dice, 📊 system report, 🎨 5 themes
- 🧠 Optional **Groq LLM brain** (free API key) with 10-turn conversation memory
- 🎭 **4 personalities** — PRO / Friendly / Funny / Banglish bro
- 💾 Persistent memory + export/import backup
- 📱 **Mobile-first + installable PWA** (offline service worker, app icons)
- 🧪 **44 integration tests**, all passing (`node rfn-jarvis/tests/run-tests.js`)

### ▶ Run it
```bash
cd rfn-jarvis
python3 -m http.server 3000     # open http://localhost:3000 in Chrome
```
> Use **Chrome** for full voice support. Add a free Groq API key in ⚙ Settings
> to unlock real AI answers to anything. On Android Chrome: 📲 Install → home-screen app.

### 🗺 Build log & future ideas
See **[ROADMAP.md](ROADMAP.md)**.
