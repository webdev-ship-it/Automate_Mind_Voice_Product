# AutomateMind Voice Platform - Server Backend Architecture Guide

> **Deep technical documentation for developers working on the Node.js backend (`server/`).**

---

## 📑 Table of Contents
1. [Backend Tech Stack & Core Dependencies](#-backend-tech-stack--core-dependencies)
2. [Folder & File Layout](#-folder--file-layout)
3. [Server Bootstrap & Lifecycle (`index.ts` & `app.ts`)](#-server-bootstrap--lifecycle-indexts--appts)
4. [Gemini Live Bi-Directional Audio Engine (`services/liveVoiceService.ts`)](#-gemini-live-bi-directional-audio-engine-serviceslivevoiceservicets)
   - [WebSocket Handshake & Ephemeral Token Validation](#1-websocket-handshake--ephemeral-token-validation)
   - [Gemini Live Session Initialization](#2-gemini-live-session-initialization)
   - [Audio Chunk Streaming & Downsampling](#3-audio-chunk-streaming--downsampling)
   - [Real-Time Tool Calling: Lead Capture (`submit_lead`)](#4-real-time-tool-calling-lead-capture-submit_lead)
   - [Barge-In / Interruption Propagation](#5-barge-in--interruption-propagation)
   - [Silence Watchdogs & Conversational Nudges](#6-silence-watchdogs--conversational-nudges)
5. [Lead Generation & Outbound Email Engine (`services/resendService.ts`)](#-lead-generation--outbound-email-engine-servicesresendservicets)
6. [Data Models & Cloud Firestore Synchronization (`models/`)](#-data-models--cloud-firestore-synchronization-models)
7. [REST API Endpoints Reference](#-rest-api-endpoints-reference)
8. [Rate Limiting, Strict CORS & GCP Secret Manager](#-rate-limiting-strict-cors--gcp-secret-manager)
9. [Adding New Tools & Endpoints: Developer Guide](#-adding-new-tools--endpoints-developer-guide)

---

## 🛠️ Backend Tech Stack & Core Dependencies

- **Runtime**: Node.js (v20+ / v22+ LTS), TypeScript 5.8+, ES Modules (`type: "module"`).
- **Web Framework**: Express.js 4.21+.
- **WebSocket Server**: `ws` (RFC 6455 compliant lightweight WebSocket implementation).
- **Official AI SDK**: `@google/genai` (Google GenAI TypeScript SDK v2.4+).
- **Database**: Google Cloud Firestore via `firebase-admin/firestore`; local development uses Application Default Credentials (ADC), and Cloud Run uses its runtime service account.
- **Email Delivery**: **Resend** (`resend` SDK) with automatic caller `Reply-To` headers and Firestore-persisted Global Settings overrides.
- **Environment & Build**: `dotenv` + `esbuild` ESM bundler (`dist/index.mjs`) for zero-Dockerfile Google Cloud Run Buildpacks deployment.

---

## 📂 Folder & File Layout

```text
server/
├── package.json                  # Standalone backend scripts & deps (Cloud Run Buildpacks)
├── tsconfig.json                 # Standalone TypeScript check config
├── .gcloudignore                 # Excludes local data/env files from Cloud Run uploads
├── app.ts                        # Express app setup, strict CLIENT_URL CORS, JSON parser, static routes
├── index.ts                      # Master entry point, HTTP server, attaches LiveVoiceService
├── config/
│   ├── env.ts                    # Dynamic PORT, ADMIN_EMAIL, GLOBAL_DAILY_CALL_CAP, Tier 3 models & Resend
│   └── firebase.ts               # Admin Firestore connector configured by project and database IDs
├── middleware/
│   └── auth.ts                   # Zero-IAM Firebase Admin verifyIdToken() single-admin guard
├── controllers/
│   ├── siteController.ts         # CRUD, clone, delete, validation for voice agents
│   ├── sessionController.ts      # Ephemeral token minter & rate-limit check
│   ├── leadController.ts         # Lead CRM management, Resend config & test email alerts
│   ├── presetController.ts       # 5-band EQ presets (Warm Studio, Crisp Radio, etc.)
│   ├── previewController.ts      # TTS audio snippet generator (with 3-tier failover)
│   ├── settingsController.ts     # Global Tier 3 fallback key/model verification & storage
│   ├── aiLogController.ts        # GET /api/ai-logs & DELETE /api/ai-logs (200-cap monitor)
│   ├── systemController.ts       # /api/health endpoint with uptime, models & session metrics
│   └── widgetController.ts       # Delivers standalone /widget/embed.js script
├── models/
│   ├── siteModel.ts              # Agent profile data structures, backup key/model & Firestore sync
│   ├── leadModel.ts              # Lead schema, transcript, dedupe & Firestore persistence
│   ├── aiLogModel.ts             # Secret-free AI failover logs (200-entry auto-cap)
│   ├── settingsModel.ts          # Global fallback key/model storage, masking & validation
│   ├── presetModel.ts            # Default EQ presets data
│   └── metricsModel.ts           # Rolling 60s rate limiter & daily UTC call cap
├── routes/
│   ├── index.ts                  # Master router dispatching /api/* and root routes
│   ├── siteRoutes.ts             # /api/sites endpoints
│   ├── sessionRoutes.ts          # /api/sessions endpoints
│   ├── leadRoutes.ts             # /api/leads and /api/email endpoints
│   ├── presetRoutes.ts           # /api/presets endpoints
│   ├── previewRoutes.ts          # /api/preview endpoints
│   ├── settingsRoutes.ts         # /api/settings endpoints
│   ├── aiLogRoutes.ts            # /api/ai-logs endpoints
│   ├── systemRoutes.ts           # /api/health and system endpoints
│   └── widgetRoutes.ts           # /widget/embed.js delivery route
├── scripts/
│   └── copy-assets.mjs           # Copies public/widget & audio assets into dist/public on build
└── services/
    ├── aiResolver.ts             # 3-tier key/model fallback chain, error classifier & key tester
    ├── liveVoiceService.ts       # Gemini Live bi-directional WebSocket bridge & tool runner
    └── resendService.ts          # Resend transactional email dispatcher + Reply-To support
```

---

## 🚀 Server Bootstrap & Lifecycle (`index.ts` & `app.ts`)

1. **`server/app.ts`**:
   - Enforces strict `CLIENT_URL` CORS for agency dashboard and administrative endpoints (`/api/sites`, `/api/leads`, `/api/settings`, `/api/email`, etc.), while permitting cross-origin public website embeds (`/widget/*`, `/embed.js`, `/assets/*`, `/api/sites/:id/public-config`, `/api/sessions/token`, `/api/health`).
   - Enables JSON body parsing with a 10MB limit (required for comprehensive agent prompt definitions).
   - Mounts static media assets (`/assets`) for background office noise loops.
   - Mounts the master `apiRouter` at `/`.

2. **`server/index.ts`**:
   - Creates the root Node.js HTTP server: `const server = http.createServer(app)`.
   - Attaches the Gemini Live WebSocket service: `attachLiveVoiceService(server)`.
   - Bootstraps Firestore synchronization in the background with timeout protection (server starts immediately without blocking on cloud connections).
   - **Environment Handling**:
     - **Development (`!isProd` & `STANDALONE_BACKEND !== 'true'`)**: Mounts Vite in middleware mode if root `vite.config.ts` and `client/` exist (falls back cleanly to standalone API mode when run from `server/`).
     - **Standalone / Two-Terminal Mode (`STANDALONE_BACKEND=true`)**: Serves pure API + WebSocket endpoints on port `3000` with JSON health info at `/`.
     - **Production (`isProd`)**: Serves compiled static assets from `dist/` if present; if deployed in decoupled backend mode without `dist/`, root `/` delivers a healthy JSON API service status.
   - Binds to `0.0.0.0:${PORT}` where `PORT` defaults to 3000 or the cloud platform's assigned port.
     - Firestore access uses the Firebase Admin SDK and bypasses Firestore rules. Grant the Cloud Run runtime service account `roles/datastore.user`; local development needs ADC credentials with equivalent access.

---

## 🎙️ Gemini Live Bi-Directional Audio Engine (`services/liveVoiceService.ts`)

`liveVoiceService.ts` is the architectural core of the voice engine. It bridges client WebSockets directly to the Gemini Live streaming API.

### 1. WebSocket Handshake & Ephemeral Token Validation
When a caller connects to `/ws/live?siteId=xyz&token=abc`:
1. The server intercepts the HTTP Upgrade request on `/ws/live`.
2. Validates that the ephemeral `token` exists in the active token store and has not exceeded its 60-minute TTL.
3. Retrieves the agent profile from `siteModel`.
4. Resolves the 3-tier AI candidate chain via `aiResolver.ts`:
   - **Tier 1**: Agent primary key/model → **Tier 2**: Agent backup key/model → **Tier 3**: Global UI override / `.env` (`GEMINI_API_KEY`, `GEMINI_LIVE_MODEL`). Every failover attempt is logged (secret-free) to `aiLogs`.

### 2. Gemini Live Session Initialization
The server initializes the official `@google/genai` Live streaming session (default `gemini-4-live`, compatible with `gemini-3.8-live`):
```typescript
const session = await ai.aio.liveStream({
  model: resolvedCandidate.model, // e.g. 'gemini-4-live' or 'gemini-3.8-live'
  config: {
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: agent.voiceName || 'Puck',
          },
        },
      },
    },
    systemInstruction: {
      parts: [{ text: compiledSystemPrompt }],
    },
    tools: [
      {
        functionDeclarations: [leadToolDeclaration],
      },
    ],
  },
});
```

### 3. Audio Chunk Streaming & Downsampling
- **Client to Server**: The browser downsamples microphone audio to 16kHz PCM16, encodes it as Base64, and sends:
  ```json
  { "type": "audio", "data": "BASE64_PCM16_CHUNK" }
  ```
- The server forwards this real-time chunk to Gemini Live via `session.send({ realtimeInput: { mediaChunks: [...] } })`.
- **Server to Client**: Gemini returns 24kHz PCM16 audio packets. The server immediately pushes them to the browser:
  ```json
  { "type": "audio", "data": "BASE64_AUDIO_CHUNK" }
  ```

### 4. Real-Time Tool Calling: Lead Capture (`submit_lead`)
The model is provided with the `submit_lead` tool declaration. During conversation:
1. When the caller states their contact information, Gemini generates a `toolCall` event with arguments `{ name, phone, email, summary, urgency }`.
2. The server executes `handleLeadToolCall(siteId, args)`:
   - Persists the new lead to Firestore (`leads` collection).
   - Updates lead counter metrics.
   - Dispatches an instant HTML alert email to the business owner via `resendService`.
3. The server immediately returns a `toolResponse` back to Gemini:
   ```json
   { "output": { "status": "success", "message": "Lead captured successfully" } }
   ```
4. Gemini smoothly continues speaking to the user: *"Thank you, I've noted down your information and our team will be in touch shortly."*

### 5. Barge-In / Interruption Propagation
Gemini Live detects when the user starts speaking while the AI is responding. When Gemini emits an interruption event, the server broadcasts:
```json
{ "type": "interrupted" }
```
The browser immediately discards all scheduled audio buffers, stopping playback instantly.

### 6. Silence Watchdogs & Conversational Nudges
If the caller is silent for 10 seconds, the client watchdog notifies the server. The server can inject conversational nudges (*"Are you still with me?"* or *"Let me know if you need more details"*), simulating natural phone etiquette.

---

## 📧 Lead Generation & Outbound Email Engine (`services/resendService.ts`)

When a lead is captured during a live call, `resendService.ts` dispatches a high-deliverability HTML notification via the official **Resend SDK** (`resend`) with zero OAuth token expiration:

1. **Configuration Resolution**:
   - Checks the **Global Settings UI** override stored in Cloud Firestore (`settings/resend`, backed up locally in `server/data/resend-config.json`), then falls back cleanly to `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `RESEND_FROM_NAME` environment variables (injectable via **GCP Secret Manager** on Cloud Run).
2. **AutomateMind Agency Identity & Free Default**:
   - Uses `"AutomateMind Agency" <onboarding@resend.dev>` out of the box on Resend's free tier, and upgrades seamlessly to a verified custom agency domain (`leads@yourdomain.com`) from `.env` or the Global Settings modal.
3. **Automatic Caller `Reply-To` Header**:
   - Automatically sets `replyTo: lead.callerEmail` whenever the caller shares a valid email address, so replying to any alert email responds directly to the prospect.
4. **Formatted HTML Template**:
   - Includes caller name, phone number, email address, conversation summary, lead urgency badge, agent name, and timestamp.

---

## 💾 Data Models & Cloud Firestore Synchronization (`models/`)

All models implement a **resilient cache-first architecture**:

- **`siteModel.ts`**:
  - Manages voice agent records (name, persona prompt, voice, EQ settings, greeting, widget style).
  - Keeps an in-memory cache for ultra-fast sub-millisecond retrieval during WebSocket calls.
  - Automatically writes updates to Firestore (`sites` collection).
- **`leadModel.ts`**:
  - Manages CRM lead records (name, phone, email, summary, urgency, status: `'new'` | `'contacted'` | `'converted'`).
  - Writes to Firestore (`leads` collection).
- **`settingsModel.ts`**:
  - Stores the global BYAK key.
  - Masks keys before sending to frontend (`AIzaSy...4xT9`).

---

## 📋 REST API Endpoints Reference

### Sites & Agents (`/api/sites`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/sites` | List all voice agent profiles |
| `GET` | `/api/sites/:id` | Get agent by ID |
| `POST` | `/api/sites` | Create a new voice agent |
| `PUT` | `/api/sites/:id` | Update agent prompt, voice, or settings |
| `DELETE` | `/api/sites/:id` | Delete an agent |
| `POST` | `/api/sites/:id/clone` | Deep clone an existing agent |
| `GET` | `/api/sites/:id/public-config` | Sanitized configuration for embed widget (zero secrets) |

### Sessions & Security (`/api/sessions`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/sessions/token` | Mint a 60-minute ephemeral session token for live calls |
| `GET` | `/api/sessions/ratelimits` | Get rolling 60-second rate-limit telemetry |

### Leads CRM (`/api/leads`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/leads` | List all captured leads (supports `?siteId=xyz`) |
| `PATCH` | `/api/leads/:id/status` | Update lead status (`new`, `contacted`, `converted`) |
| `DELETE` | `/api/leads/:id` | Delete a lead |
| `POST` | `/api/leads/test-email` | Trigger a manual test lead notification email |

### Email Delivery (`/api/email`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/email/status` | Returns masked Resend API key, `fromEmail`, `fromName`, and `replyToMode` |
| `POST` | `/api/email/test-key` | Validates a Resend API key directly against Resend's `/domains` API |
| `PUT` / `POST` | `/api/email/config` | Saves Resend API key and agency sender identity to Firestore (`settings/resend`) |
| `POST` | `/api/email/reset` | Clears UI overrides and falls back to `RESEND_*` server environment variables |

### Voice & DSP Preview (`/api/preview`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/preview/voice` | Generate a quick TTS voice audition snippet |
| `POST` | `/api/preview/sample` | Synthesize custom text with specific Gemini voice |

### Global Settings & AI Logs (`/api/settings`, `/api/ai-logs`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/settings` | Get masked global Tier 3 fallback key, models, and status |
| `PUT` / `POST` | `/api/settings` | Save global Tier 3 fallback Gemini key and default models |
| `POST` | `/api/settings/test-key` / `test` | Validate API key + model pair against Google Gemini API |
| `POST` | `/api/settings/reset` | Revert to `.env` Tier 3 fallback key/models |
| `GET` | `/api/ai-logs` | List recent AI failover & error logs (200-entry auto-cap) + summary |
| `DELETE` | `/api/ai-logs` | Delete all AI failover logs to free Firestore storage |

### System & Embed (`/` & `/api/health`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | System health, uptime, active session count |
| `GET` | `/widget/embed.js` | Deliver standalone embed SDK script to external sites |
| `GET` | `/embed.js` | Convenient alias for embed script |

---

## 🛡️ Rate Limiting, Strict CORS & GCP Secret Manager

- **Rate Limiting (`models/metricsModel.ts`)**:
  - Implements a rolling 60-second sliding window counter.
  - Limits token minting to 30 requests per minute per IP to prevent DoS attacks.
- **Ephemeral Token TTL**:
  - Tokens expire strictly after 3600 seconds (60 minutes).
  - Expired tokens cannot connect to `/ws/live`.
- **Strict `CLIENT_URL` CORS**:
  - Admin/CRM/Settings endpoints only accept requests from origins listed in `CLIENT_URL` in production, while public widget endpoints (`/widget/*`, `/api/sites/:id/public-config`, `/api/sessions/token`) remain open for embedded client websites.
- **GCP Secret Manager Ready**:
  - Mount `GEMINI_API_KEY` and `RESEND_API_KEY` as Cloud Run secrets (`--set-secrets`), paired with `gcp-build` (`esbuild` + asset copy -> `dist/index.mjs`) with zero Dockerfile required.
- **Zero-Secret Public Config**:
  - The embed widget endpoint `/api/sites/:id/public-config` strips all API keys, webhook URLs, and private instructions. It returns only the UI theme, greeting, and agent name.

---

## 💡 Adding New Tools & Endpoints: Developer Guide

### Adding a New Tool for Gemini to Call During Calls
1. Open `server/services/liveVoiceService.ts`.
2. Define the tool declaration in `functionDeclarations`:
   ```typescript
   const bookAppointmentTool = {
     name: 'book_appointment',
     description: 'Books a calendar appointment for the caller.',
     parameters: {
       type: 'OBJECT',
       properties: {
         date: { type: 'STRING', description: 'YYYY-MM-DD' },
         time: { type: 'STRING', description: 'HH:MM AM/PM' },
       },
       required: ['date', 'time'],
     },
   };
   ```
3. In `handleToolCall(call)`, add a handler:
   ```typescript
   if (call.name === 'book_appointment') {
     // Save appointment to DB or Google Calendar
     return { status: 'confirmed', appointmentId: 'apt_123' };
   }
   ```
4. Return the result back to Gemini so the voice agent confirms the appointment aloud.
