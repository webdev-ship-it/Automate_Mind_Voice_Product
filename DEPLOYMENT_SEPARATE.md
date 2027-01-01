# Decoupled GCP Deployment, Local VS Code & Pre-GitHub Guide (Zero Dockerfile)

This guide covers everything needed after exporting **AutomateMind Voice Platform** from AI Studio:
1. Checking repository safety before pushing to **GitHub**.
2. Running locally in **VS Code** (two-terminal or single-terminal mode) using `.env` files.
3. Configuring the **3-tier free-tier AI key/model fallback chain** and **AI Logs** monitor.
4. Deploying Frontend (**Firebase Hosting**) and Backend (**Google Cloud Run** via Buildpacks, zero Dockerfile) separately—with optional custom domain setup.

---

## 🏗️ Production Architecture (Zero Dockerfile)

```text
┌────────────────────────────────────┐        ┌────────────────────────────────────────┐
│  FRONTEND: Firebase Hosting        │        │  BACKEND: Google Cloud Run             │
│  Output: client/dist/              │  HTTPS │  Source: server/ (Buildpacks)          │
│  Origin: https://your-app.web.app  │ ─────► │  Runtime: Node.js 20/22 + esbuild      │
│  • Admin Email/Password Auth Gate  │  WSS   │  • Zero-IAM Admin ID Token Checks      │
│  • Agency Dashboard & Voice Studio │        │  • Strict CLIENT_URL CORS Gate         │
│  • AI Logs Monitor (200-log cap)   │        │  • Persistent /ws/live WebSockets      │
│  • Embed Snippet Generator         │        │  • 3-Tier AI Key & Model Failover      │
└────────────────────────────────────┘        └────────┬──────────────┬────────────────┘
                                                       │              │
                      ┌────────────────────────────────┘              │
                      ▼                                               ▼
┌────────────────────────────────────┐        ┌────────────────────────────────────────┐
│ GCP Secret Manager & Firestore     │        │ External APIs (Free Tiers Available)   │
│ • GEMINI_API_KEY & RESEND_API_KEY  │        │ • Google Gemini Live / TTS / Text API  │
│ • DB: ai-studio-automatemindreal-  │        │ • Resend Email API (api.resend.com)    │
│   201e9870-c186-4ed7-8043-...      │        │   (From: AutomateMind + Reply-To)      │
└────────────────────────────────────┘        └────────────────────────────────────────┘
```

---

## 🛡️ Part 0: Pre-GitHub Security Checklist (Before First Push)

Before running `git add .` and pushing to GitHub, verify:

1. **No `.env` files are tracked** (`.gitignore` already excludes `.env*` while keeping `.env.example` templates).
2. **No local JSON caches with customer leads or prompts are tracked** (`.gitignore` now ignores `server/data/*.json`, covering `leads-cache.json`, `ai-logs.json`, `sites-config.json`, `settings-config.json`, and `resend-config.json`).
3. **Run this check before committing:**
   ```bash
   git status
   ```
   If any `.env` or `server/data/*.json` file was previously tracked by Git, untrack it without deleting your local copy:
   ```bash
   git rm --cached -r server/data/*.json 2>/dev/null || true
   ```
4. **Never place secret keys in `VITE_*` variables**—only public Firebase web config, `VITE_API_URL`, `VITE_WS_URL`, and `VITE_ADMIN_EMAILS` belong in `client/.env`.
5. **Keep `firebase-applet-config.json` in the repo root** (or supply every `VITE_FIREBASE_*` and `FIREBASE_*` env var explicitly in `.env` and Cloud Run). It contains only public Firebase web identifiers, not private server secrets.

---

## 💻 Part 1: Running Locally in VS Code

### Option A: Two Terminals (Recommended for VS Code Development)

1. Open the repository folder in **VS Code** (tasks are pre-configured in `.vscode/tasks.json`).
2. Copy environment templates:
   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```
3. Fill in `server/.env`:
   - `GEMINI_API_KEY` — Tier 3 global fallback key from [Google AI Studio](https://aistudio.google.com/apikey).
   - `GEMINI_LIVE_MODEL="gemini-4-live"` (or `"gemini-3.8-live"`).
   - `GEMINI_TTS_MODEL="gemini-3.8-flash-lite-tts"`.
   - `GEMINI_TEXT_MODEL="gemini-helium"`.
   - `ADMIN_EMAILS="villanvillan073@gmail.com"` (comma-separated allowlist; must match `VITE_ADMIN_EMAILS` on client).
   - `GLOBAL_DAILY_CALL_CAP=150`.
   - `RESEND_API_KEY` — from [Resend](https://resend.com/api-keys).
   - `STANDALONE_BACKEND=true` (tells Express to skip Vite middleware so the standalone backend starts cleanly without Vite installed in `server/`).
   - `FIREBASE_API_KEY` / `FIREBASE_APP_ID` — copy from `firebase-applet-config.json` or Firebase Console → Project Settings.
4. Fill in `client/.env`:
   - Leave `VITE_API_URL=""` so Vite's dev proxy forwards `/api`, `/widget`, `/embed.js`, and `/ws` straight to `http://localhost:3000`.
   - Set `VITE_ADMIN_EMAILS="villanvillan073@gmail.com"` (comma-separated list of authorized admin emails).
   - Set `VITE_FIREBASE_API_KEY` (same public key from Firebase Console / `firebase-applet-config.json`).
5. Install standalone dependencies once:
   ```bash
   # Terminal 1
   cd server && npm install

   # Terminal 2
   cd client && npm install
   ```
6. Run both services (or press `Ctrl+Shift+B` / `Cmd+Shift+B` → **Tasks: Run Task** → `Start Both (Two Terminals)`):
   ```bash
   # Terminal 1: Backend API + WebSockets on http://localhost:3000
   cd server && npm run dev

   # Terminal 2: React + Vite SPA on http://localhost:5173
   cd client && npm run dev
   ```
7. Open **`http://localhost:5173`**, sign in with **`villanvillan073@gmail.com`**, and verify `http://localhost:3000/api/health`.

### Option B: Single Terminal (Unified Monorepo Mode)

```bash
cp .env.example .env
# Keep STANDALONE_BACKEND=false in root .env
npm install
npm run dev
# Opens unified server + Vite SPA on http://localhost:3000
```

> **Required Firebase Console Setup (Email & Password Auth):**
> 1. Go to **Firebase Console → Authentication → Sign-in method**.
> 2. Click **Add new provider → Email/Password**, toggle **Enable** on, and click **Save**.
> 3. Go to **Authentication → Users → Add user** and create each admin account listed in `ADMIN_EMAILS` / `VITE_ADMIN_EMAILS`.
> 4. Under **Authentication → Settings → Authorized domains**, ensure `localhost`, `*.web.app`, `*.firebaseapp.com`, and any custom domain are listed.
> 5. On first login, each new admin account clicks **Send Verification Email**, verifies the link in their inbox, then clicks **I've Verified — Refresh** to unlock the dashboard.

---

## 🔁 Part 2: 3-Tier Free-Tier AI Key & Model Fallback + AI Logs

All AI operations (**live voice calls, TTS voice previews, API key tests, and helpers**) follow this automatic failover chain on quota (`429`), key (`401`/`403`), model (`404`/not found), and connection errors:

| Tier | Where Configured | Stored In | Behavior |
| :--- | :--- | :--- | :--- |
| **Tier 1 (Agent Primary)** | Dashboard → Agent Purpose / Create Agent | Firestore `sites/{id}` | First choice for that agent (dropdown + custom model name). |
| **Tier 2 (Agent Backup)** | Dashboard → Agent Purpose / Create Agent | Firestore `sites/{id}` | Automatic fallback if Tier 1 fails for that agent. |
| **Tier 3 (Global Fallback)** | Dashboard → Global Settings override, else `.env` (`GEMINI_API_KEY`, `GEMINI_LIVE_MODEL`, `GEMINI_TTS_MODEL`, `GEMINI_TEXT_MODEL`) | Firestore `settings/global` or Cloud Run Secret Manager / env | Final safety net shared across every voice agent. |

**Monitoring & Storage Cap (`AI Logs` page):**
- Every attempt, failover reason, HTTP status/error code, tier used, and final result is logged to Firestore (`aiLogs`) with **secrets strictly stripped/masked**.
- An automatic **200-log cap** prevents exceeding Firestore free-tier storage.
- Use the **Delete All** button on the **AI Logs** sidebar page at any time to wipe all log entries.

---

## 📧 Part 3: Resend Email Alerts (Free-Tier Domain Note)

- Free tier includes **3,000 emails/month (100/day)**.
- **Important:** The default sender `onboarding@resend.dev` can **only deliver emails to the email address registered on your Resend account**. To send lead alerts to client emails (e.g., `kumardeepak59422@gmail.com` or client inboxes), verify a domain you own in **Resend → Domains**, then update `RESEND_FROM_EMAIL` (e.g., `leads@yourdomain.com`) in Cloud Run env vars or **Global Settings → Resend Email**.

---

## 🔐 Part 4: Store Production Secrets in GCP Secret Manager

```bash
# 1. Select your GCP project
gcloud config set project gen-lang-client-0967088506

# 2. Enable required APIs (one-time)
gcloud services enable run.googleapis.com cloudbuild.googleapis.com secretmanager.googleapis.com

# 3. Create secrets (no trailing newline via printf)
printf "YOUR_TIER3_GEMINI_API_KEY" | gcloud secrets create GEMINI_API_KEY --data-file=-
printf "re_YOUR_RESEND_API_KEY" | gcloud secrets create RESEND_API_KEY --data-file=-
```

*(To rotate a secret later: `printf "NEW_VALUE" | gcloud secrets versions add GEMINI_API_KEY --data-file=-`.)*

---

## 🚀 Part 5: Deploy Backend to GCP Cloud Run (Zero Dockerfile)

Cloud Run Buildpacks reads `server/package.json` (`build` / `gcp-build` + `start`) with **zero Dockerfile**, supports **60-minute persistent WebSockets**, and uses `--session-affinity`.

> **Important:** Because `--source server` uploads only the `server/` directory (without root `firebase-applet-config.json`), include `FIREBASE_API_KEY` and `FIREBASE_APP_ID` in `--set-env-vars` below so Firebase initialization works cleanly. (`server/.gcloudignore` already excludes `data/` and `.env*`.)

```bash
cd server

gcloud run deploy automatemind-api \
  --source . \
  --region asia-east1 \
  --allow-unauthenticated \
  --timeout=3600 \
  --session-affinity \
  --set-env-vars="^@^NODE_ENV=production@STANDALONE_BACKEND=true@ADMIN_EMAILS=villanvillan073@gmail.com@GLOBAL_DAILY_CALL_CAP=150@GEMINI_LIVE_MODEL=gemini-4-live@GEMINI_TTS_MODEL=gemini-3.8-flash-lite-tts@GEMINI_TEXT_MODEL=gemini-helium@RESEND_FROM_NAME=AutomateMind Agency@RESEND_FROM_EMAIL=onboarding@resend.dev@FIREBASE_PROJECT_ID=gen-lang-client-0967088506@FIREBASE_DATABASE_ID=ai-studio-automatemindreal-201e9870-c186-4ed7-8043-fc35ca0efca1@FIREBASE_API_KEY=YOUR_FIREBASE_WEB_API_KEY@FIREBASE_APP_ID=1:741902239257:web:6cdf819decab9398798c88@CLIENT_URL=https://gen-lang-client-0967088506.web.app,https://gen-lang-client-0967088506.firebaseapp.com" \
  --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest,RESEND_API_KEY=RESEND_API_KEY:latest"
```

*(The `^@^` prefix sets `@` as delimiter so commas inside `CLIENT_URL` work properly. When adding a custom domain, append `,https://app.yourdomain.com` to `CLIENT_URL`.)*

### Verify Backend Health
```bash
curl https://automatemind-api-xxxxx.a.run.app/api/health
```
Confirm it returns `"status": "ok"` and lists your active fallback models (`gemini-4-live`, `gemini-3.8-flash-lite-tts`, `gemini-helium`).

---

## 🌐 Part 6: Deploy Frontend to Firebase Hosting

1. Install Firebase CLI (one-time):
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
2. Create `client/.env.production` (gitignored):
   ```env
   VITE_API_URL="https://automatemind-api-xxxxx.a.run.app"
   VITE_ADMIN_EMAILS="villanvillan073@gmail.com"
   VITE_FIREBASE_API_KEY="YOUR_FIREBASE_WEB_API_KEY"
   VITE_FIREBASE_PROJECT_ID="gen-lang-client-0967088506"
   VITE_FIREBASE_APP_ID="1:741902239257:web:6cdf819decab9398798c88"
   VITE_FIREBASE_AUTH_DOMAIN="gen-lang-client-0967088506.firebaseapp.com"
   VITE_FIREBASE_DATABASE_ID="ai-studio-automatemindreal-201e9870-c186-4ed7-8043-fc35ca0efca1"
   VITE_FIREBASE_STORAGE_BUCKET="gen-lang-client-0967088506.firebasestorage.app"
   VITE_FIREBASE_MESSAGING_SENDER_ID="741902239257"
   ```
3. Build the standalone client & deploy:
   ```bash
   cd client && npm run build
   cd .. && firebase deploy --only hosting,firestore:rules
   ```
4. **Custom Domain Checklist (Free SSL on Firebase Hosting):**
   - Firebase Console → **Hosting → Add custom domain** → add DNS `A`/`TXT` records.
   - Firebase Console → **Authentication → Settings → Authorized domains** → add your custom domain (plus `localhost`, `*.web.app`, `*.firebaseapp.com`).
   - Update `CLIENT_URL` on Cloud Run to include `https://your-custom-domain.com`.

---

## 🏷️ Part 7: Embedding Voice Agents on Client Websites

Each agent's `data-site-id` matches its document ID in Firestore `sites/{id}` (auto-generated as `<slug>-<4-random-chars>` when created). Current cached agents:
- **AutomateMind** (name `f` · agent `Sophia`): **`f-w2m6`**
- **TamilNadu** (name `TamilNadu` · agent `Tamil Nadu Citizen Support Voice Assistant`): **`tamilnadu-hut3`**

```html
<!-- Floating Voice Widget (default auto-render) -->
<script
  src="https://automatemind-api-xxxxx.a.run.app/widget/embed.js"
  data-site-id="f-w2m6"
  async>
</script>
```

*(Add `data-auto-render="false"` if triggering calls programmatically via `window.AutomateMind.startCall()`. Public `/widget/*`, `/embed.js`, `/assets/*`, `/api/sites/:id/public`, and `/api/sessions/token` allow third-party origins, while admin `/api/*` routes enforce verified Google sign-in + strict `CLIENT_URL` CORS.)*

---

## 🔒 Part 8: Post-Export Firestore Security Rules Note

Right now, the backend server uses the **client Firestore SDK** (for zero-IAM compatibility inside AI Studio) while API endpoints enforce single-admin Google ID token verification via `firebase-admin/auth` (`verifyIdToken()`). Because of that architecture, `firestore.rules` permits read/schema-validated write access for backend operations.

**Recommended hardening when running exclusively on your own GCP project:**
1. Move backend Firestore reads/writes to **`firebase-admin/firestore`** (using Cloud Run's default service account or IAM role on your GCP project).
2. Review and tighten `firestore.rules` to lock down `settings`, `leads`, `aiLogs`, and write operations on `sites`/`presets` exclusively to `isAdmin()` (so browsers cannot read private settings or leads directly from Firestore).
3. Test thoroughly with your admin account and an embedded client widget after deploying updated rules.
