# Folio — Research Paper Rephrasing Studio

An academic writing workbench for **Web**, **Mobile PWA**, and **Android APK** built with React, TypeScript, Vite, and Capacitor.

* **Live Website:** https://dagreatmeevo-svg.github.io/folio-paper-studio/
* **Latest Android APK:** https://github.com/dagreatmeevo-svg/folio-paper-studio/releases/latest/download/Folio-Paper-Studio.apk

---

## Features

* **Two Editing Modes**
  * **Write & Select:** Full academic editor with keyboard shortcuts (`Alt+S` synonyms, `Alt+R` rephrase, `Alt+G` grammar, `Alt+T` translate).
  * **Tap to Polish:** Touch-friendly proofreading mode — tap any word for context-aware synonyms, or tap the sparkle chip before a sentence to select the whole sentence (handles decimals like `14.2%` and citations like `et al.`).
* **Context-Aware AI Actions**
  * **Academic Synonyms:** Register-tagged (`academic`, `formal`, `neutral`) alternatives with usage nuance and Arabic glosses.
  * **Rephrase:** Academic Polish, Concise, Clearer, Formal, or Expand — with word-level red/teal **Diff** previews.
  * **Tense / Voice:** Past, Present, Future, Passive, or Active.
  * **Grammar Fix:** Minimal Fix + Journal Polish.
  * **Bi-Directional Translation:** English → scholarly Arabic (RTL + Key Terminology glossary) and Arabic → publication-grade English.
  * **Custom Prompt:** Free-form editing instructions.
* **Project Memory & References:** Per-paper research brief, university style rules, and smart keyword-matched reference retrieval.
* **Paper Notes Scratchpad:** Auto-saved per-paper notes tab (supports Arabic & English) for supervisor comments and revision TODOs.
* **`.docx` Import & Export:** Import Word documents with `mammoth` and export `.docx` formatted to **ATU University Thesis Guide** specifications (A4, 40 mm left binding margin, 25 mm top/right/bottom margins, Times New Roman 12 pt, double-spaced).
* **Multi-Provider Free API Support:** Works with Google Gemini (AI Studio), Groq, OpenRouter (`:free`), or any custom OpenAI-compatible endpoint (Cerebras, Mistral, Ollama).
* **Client-Side Encrypted Vault:** Sign-in screen unlocks your encrypted workspace (`src/data/sealedVault.ts`) via PBKDF2-SHA256 (250k iterations) + AES-256-GCM. No plaintext passwords, API keys, or unpublished thesis drafts are stored in Git.

---

## Setup on Another PC (Clone & Run)

### 1. Prerequisites
* **Node.js 24+** (`node -v`)
* **Git**

### 2. Clone & Install
```bash
git clone https://github.com/dagreatmeevo-svg/folio-paper-studio.git
cd folio-paper-studio
npm install
```

### 3. Add Your Local Environment File
Create a file named `.env.local` in the project root (copied from `.env.example`):

```env
VITE_GEMINI_API_KEY=your_gemini_api_key_here
```

*(Never commit `.env.local` — it is already listed in `.gitignore`.)*

### 4. Start Developing Locally
```bash
npm run dev
```
* Desktop browser: `http://localhost:5175/`
* Same Wi-Fi phone preview: use the `Network: http://<your-pc-ip>:5175/` URL shown in the terminal.
* On Windows, you can also double-click `start.bat`.

### 5. Deploy Changes (Auto-Updates Website & Android APK)
Any time you edit the app on any PC and push to `main`:
```bash
git add .
git commit -m "Describe your change"
git push origin main
```
GitHub Actions automatically:
1. Rebuilds & deploys the live website to **GitHub Pages** (`.github/workflows/deploy-web.yml`).
2. Compiles a fresh **`Folio-Paper-Studio.apk`** and updates the **Latest GitHub Release** (`.github/workflows/build-apk.yml`).

---

## Project Map

```text
├── src/
│   ├── App.tsx                       # Main app shell, auth gate, state, undo/redo, export menu
│   ├── components/
│   │   ├── LoginScreen.tsx           # Email & password sign-in gate
│   │   ├── PaperEditor.tsx           # Write & Select + Tap to Polish dual editor
│   │   ├── SelectionBar.tsx          # Context-aware word/sentence action bar
│   │   ├── ResultPanel.tsx           # Editorial Margin (AI results, Diff, Notes, History)
│   │   ├── ProjectMemoryModal.tsx    # Project brief, writing rules & reference manager
│   │   ├── SettingsModal.tsx         # Gemini / Groq / OpenRouter / Custom API settings
│   │   └── DocsDrawer.tsx            # Local multi-paper library drawer
│   ├── lib/
│   │   ├── auth.ts                   # PBKDF2 + AES-256-GCM browser unlock & session
│   │   ├── gemini.ts                 # Multi-provider AI client + smart reference matcher
│   │   ├── docxIO.ts                 # .docx import (mammoth) & ATU-formatted .docx export
│   │   └── diffUtil.ts               # Word-level diff, context extraction & case matching
│   ├── data/
│   │   ├── samplePaper.ts            # Fallback sample paper
│   │   └── sealedVault.ts            # Encrypted vault (unlocked after sign-in)
│   └── styles.css                    # Responsive desktop + mobile bottom-sheet styles
├── android/                          # Capacitor Android native project
├── .github/workflows/
│   ├── deploy-web.yml                # GitHub Pages auto-deploy
│   └── build-apk.yml                 # Android APK cloud build + Release publisher
└── capacitor.config.ts               # Capacitor config (androidScheme: https)
```

See [NOTES.md](./NOTES.md) for developer notes, tips, and troubleshooting.
