# Developer & Editing Notes

Quick notes for editing Folio on any PC (Windows, macOS, or Linux).

## 1. Security & Secrets Rules
* **Never commit `.env.local`** or paste raw API keys into `src/`. Google automatically scans public GitHub repos and revokes exposed keys.
* The encrypted vault (`src/data/sealedVault.ts`) only stores AES-256-GCM ciphertext unlocked by your login email + password via Web Crypto PBKDF2-SHA256 (250,000 iterations).
* If you rotate your Gemini API key in Google AI Studio:
  * **Quick way (per device):** Open Folio → click the top-right API pill → paste your new key → Save Settings.
  * **Update `.env.local` on your PC:** Replace `VITE_GEMINI_API_KEY=...` and restart `npm run dev`.

## 2. Where Data Is Stored
* Your edits, multiple papers, per-paper **Notes**, **Project Memory**, **References**, and **Settings** are stored locally in the browser/Android WebView (`localStorage`).
* Always use **Export → Word Document (.docx)** periodically to back up your finished thesis chapters to disk / cloud drive.

## 3. Useful Commands
```bash
npm run dev          # Local dev server on http://localhost:5175 (LAN-accessible via --host)
npm run build        # TypeScript check (tsc -b) + production Vite build to dist/
npm run preview      # Preview production dist/ build locally
npx cap sync android # Sync updated dist/ web bundle into android/
```

## 4. Windows PowerShell Tip
If Windows blocks `npm` scripts with `UnauthorizedAccess` / Execution Policy error, either run `npm.cmd` / `npx.cmd` instead of `npm` / `npx`, or use Git Bash / VS Code terminal.

## 5. Free API Providers Built Into Settings
| Provider | Free Key URL | Recommended Model |
| :--- | :--- | :--- |
| **Google Gemini** | https://aistudio.google.com/apikey | `gemini-3.5-flash-lite` (or click *Test Key & Fetch Models*) |
| **Groq** | https://console.groq.com/keys | `llama-3.3-70b-versatile` or `qwen/qwen3-32b` |
| **OpenRouter** | https://openrouter.ai/keys | `openrouter/free` |
| **Custom OpenAI-Compatible** | Local Ollama / Cerebras / Mistral | Any model served by `/v1/chat/completions` |

## 6. ATU Thesis `.docx` Export Specs (`src/lib/docxIO.ts`)
Exported `.docx` files match the Al-Furat Al-Awsat Technical University Graduate Thesis Guide:
* **Paper:** A4 (`210 mm × 297 mm`)
* **Margins:** Left `40 mm` (binding), Top / Right / Bottom `25 mm`
* **Font:** Times New Roman `12 pt`
* **Spacing:** Double-spaced body text, single-spaced headings

## 7. Android APK Notes
* Capacitor uses `androidScheme: 'https'` in `capacitor.config.ts` so Web Crypto (`crypto.subtle`) works properly inside Android WebView.
* You do **not** need to install Android Studio locally to build an APK — just push your changes to `main` and download the freshly compiled `Folio-Paper-Studio.apk` from the **Releases** page on GitHub (~90 seconds).
