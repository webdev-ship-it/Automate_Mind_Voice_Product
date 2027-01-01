# AutomateMind Voice Platform - Complete Project Overview & Feature Guide

> **The Definitive Onboarding Guide for New Developers**  
> Everything you need to understand the platform's vision, architecture, features, data flow, and codebase in one comprehensive document.

---

## 🧭 Executive Summary

**AutomateMind Voice Platform** is a white-label, enterprise-ready AI Voice Agent engine built for agencies, call centers, and service businesses. It enables users to deploy realistic, bi-directional, conversational voice bots directly onto any website or web application.

### Why It's Built Differently
Most voice bots in the market chain three disconnected services together:
`Speech-to-Text (Whisper) -> Large Language Model (GPT-4) -> Text-to-Speech (ElevenLabs)`  
This causes awkward 3-to-6 second latency pauses, robotic interruptions, and lost conversational context.

AutomateMind utilizes **Gemini Live Bi-Directional Streaming** via the official `@google/genai` TypeScript SDK:
- **Zero Turn Lag**: Streams raw 16kHz audio directly to the neural network and receives 24kHz audio in real time.
- **Natural Human Barge-In**: The instant the caller speaks, the AI's audio buffer is flushed with sub-millisecond precision.
- **In-Call Tool Calling**: Automatically captures CRM leads (name, phone, email, urgency) while talking, writes them to Cloud Firestore, and dispatches instant email alerts.
- **Parametric Studio DSP**: Real-time 5-band EQ and realistic background office chatter so calls sound authentic.

---

## 🌟 Complete Feature Catalog with Explicit Code Citations

For any new developer joining the project, here is the comprehensive catalog of all 8 platform features, detailing how each feature operates under the hood alongside precise code citations across the frontend, backend, models, and cloud database.

---

### 1. Multi-Agent Agency Directory & Lifecycle Management

#### Deep Technical Explanation
The Agency Directory is the multi-tenant management interface where agency operators orchestrate voice agents across distinct client businesses. Each agent represents an isolated entity with its own system prompt, voice model, greeting, parametric audio equalizer curves, and custom embed widget styling.

Key capabilities include:
- **Tenant Isolation**: Every agent is assigned an immutable `siteId` (e.g., `default`, `dental-clinic`, `roofing-pros`).
- **Deep Agent Cloning**: Operators can duplicate proven high-converting agents. The clone routine performs a deep copy of system instructions, voice models, DSP equalizer frequencies, and widget configuration, creating a new Firestore document instantly.
- **Search & Filtering**: Real-time filtering by business niche, agent status (`Active`, `Testing`, `Draft`), and name query.

#### Code Citations
| Component / Layer | Exact File Path & Symbol | Function / Responsibility |
| :--- | :--- | :--- |
| **Frontend UI View** | [`client/src/components/ClientAgentsDirectory.jsx`](./client/src/components/ClientAgentsDirectory.jsx) | Dashboard cards, search/filter inputs, agent clone/delete buttons (`fetchSites`, `handleDuplicate`, `handleDelete`). |
| **Frontend Modal** | [`client/src/components/CreateAgentModal.jsx`](./client/src/components/CreateAgentModal.jsx) | Multi-step agent setup modal (`handleCreateAgent`). |
| **Backend Controller** | [`server/controllers/siteController.ts`](./server/controllers/siteController.ts) | REST handlers: `getAllSites`, `getSiteById`, `createSite`, `updateSite`, `deleteSite`. |
| **Backend REST Routes** | [`server/routes/siteRoutes.ts`](./server/routes/siteRoutes.ts) | Route definitions: `GET /api/sites`, `POST /api/sites`, `PUT /api/sites/:id`, `DELETE /api/sites/:id`. |
| **Data Model & Schema** | [`server/models/siteModel.ts`](./server/models/siteModel.ts) | `SiteConfig` interface, `DEFAULT_SITE_CONFIG`, `saveSiteConfig`, `listAllSites`, `deleteSiteConfig`. |
| **Database Persistence** | Cloud Firestore Collection: `sites` | Document key: `siteId` (schema includes `name`, `systemInstructions`, `greeting`, `voiceConfig`, `dspSettings`, `widgetTheme`). |

---

### 2. Business Purpose, Persona Directives & Knowledge Base Guardrails

#### Deep Technical Explanation
The conversational intelligence and personality of each agent are governed by the Business Purpose engine. Rather than relying on simple prompts, AutomateMind structures prompt directives into four operational layers:
1. **Persona & Goal Directives**: Dictates the conversational boundary, tone (empathetic, consultative, authoritative), qualification requirements, and conversation closure tactics.
2. **Immediate Welcome Greeting**: An audio greeting synthesized and delivered the moment the call connects (e.g., *"Thanks for calling Apex Legal! My name is Jordan, how can I assist you today?"*).
3. **Structured FAQ Guardrails**: Injected question-answer pairs and domain documents that prevent hallucinated pricing, service lists, or guarantees.
4. **Site-Level BYAK Isolation**: Allows assigning a client-specific Gemini API key directly to an agent, ensuring that API usage is billed to the client's own Google Cloud billing account.

During call setup, `server/services/liveVoiceService.ts` concatenates the `systemInstructions` and FAQ entries into the Live Session initialization payload passed to the `@google/genai` TypeScript SDK.

#### Code Citations
| Component / Layer | Exact File Path & Symbol | Function / Responsibility |
| :--- | :--- | :--- |
| **Frontend UI View** | [`client/src/components/AgentPurposePage.jsx`](./client/src/components/AgentPurposePage.jsx) | Directive editor, greeting tester, FAQ manager, site key configuration (`handleSave`, `handleTestGreeting`). |
| **Backend Controller** | [`server/controllers/siteController.ts`](./server/controllers/siteController.ts) | `updateSite` handles saving prompt directives, greetings, and knowledge documents. |
| **Data Model Fields** | [`server/models/siteModel.ts`](./server/models/siteModel.ts) | `SiteConfig.systemInstructions`, `SiteConfig.greeting`, `SiteConfig.customApiKey`. |
| **AI Session Bridge** | [`server/services/liveVoiceService.ts`](./server/services/liveVoiceService.ts) | `attachLiveVoiceService` injects directives into `systemInstruction.parts[0].text`. |
| **Database Persistence** | Cloud Firestore Collection: `sites/{siteId}` | Document fields: `systemInstructions`, `greeting`, `knowledgeFaqs`. |

---

### 3. Voice Studio, 5-Band Parametric DSP Equalizer & Call Center Ambience

#### Deep Technical Explanation
To overcome the "uncanny valley" of robotic AI audio, AutomateMind combines Gemini's expressive neural voices with a professional hardware-grade DSP audio pipeline inside the browser's Web Audio API:
- **10+ Gemini Live Voices**: Real-time selection of Google's official expressive voices: *Puck, Charon, Aoede, Fenrir, Kore, Leda, Orus, Zephyr*.
- **5-Band Parametric Equalizer**: Audio chunks flow through a series of five Web Audio `BiquadFilterNode` instances:
  - **Band 1 (100 Hz Low Shelf)**: Eliminates mic plosive rumble or adds rich proximity warmth.
  - **Band 2 (400 Hz Peaking)**: Enhances vocal body and chest resonance.
  - **Band 3 (1000 Hz Peaking)**: Core speech fundamentals and nasal clarity.
  - **Band 4 (3000 Hz Peaking)**: Telephony consonant intelligibility (ensures numbers and names are crisp).
  - **Band 5 (8000 Hz High Shelf)**: Adds natural vocal air and open presence.
- **Harmonic Warmth Shaper**: An algorithmic `WaveShaperNode` applying even-order polynomial curve distortion to simulate vintage analog tube console preamps.
- **Authentic Background Office Murmur**: Loops a high-fidelity 48kHz audio file (`office_background_noise_b58532d6.mp3`) at an adjustable volume (1% to 100%). This eliminates sterile "digital silence" between speech turns, recreating the subconscious environment of a real human office.

#### Code Citations
| Component / Layer | Exact File Path & Symbol | Function / Responsibility |
| :--- | :--- | :--- |
| **Frontend UI View** | [`client/src/components/VoiceStudioPage.jsx`](./client/src/components/VoiceStudioPage.jsx) | Interactive 5-band slider rack, voice audition, ambience volume control (`applyPreset`, `testEqualizer`). |
| **DSP Audio Engine** | [`client/src/services/voiceEngine.js`](./client/src/services/voiceEngine.js) | `buildDspChain`, `realOfficeAmbience`, `playAudioThroughDsp`, `updateDspParams`. |
| **Preset Definitions** | [`client/src/constants/presets.js`](./client/src/constants/presets.js) | Preset configs (`VOCAL_PRESETS`: Warm Studio, FM Radio, Crisp Telephony, Intimate Podcaster). |
| **Ambience Asset** | [`client/public/assets/office_background_noise_b58532d6.mp3`](./client/public/assets/office_background_noise_b58532d6.mp3) | 48kHz stereo ambience loop served statically by Express at `/assets/*.mp3`. |
| **Backend TTS Preview** | [`server/controllers/previewController.ts`](./server/controllers/previewController.ts), [`server/routes/previewRoutes.ts`](./server/routes/previewRoutes.ts) | `generateVoicePreview` via `POST /api/preview/voice`. |
| **Preset Routes & Controller** | [`server/controllers/presetController.ts`](./server/controllers/presetController.ts), [`server/routes/presetRoutes.ts`](./server/routes/presetRoutes.ts) | `GET /api/presets`, `POST /api/presets` - stores user-curated audio EQ presets. |
| **Database Persistence** | Cloud Firestore Collection: `presets` | Document key: preset slug (stores gain values for low, lowMid, mid, highMid, high). |

---

### 4. Bi-Directional Low-Latency Streaming, Resampling & Instant Barge-In

#### Deep Technical Explanation
AutomateMind replaces legacy turn-based architectures with real-time bi-directional streaming via WebSockets and `@google/genai` Live Session (`gemini-4-live` default, `gemini-3.8-live` compatible):
1. **Microphone Resampling**: Browser microphone capture (44.1kHz or 48kHz Float32) is resampled down to **16,000 Hz Linear PCM16** via ratio-interpolated sample stepping inside `downsampleTo16kHzPCM` in `liveCallSession.js`.
2. **WebSocket Streaming**: Resampled PCM chunks are base64-encoded and transmitted over `wss://backend/ws/live?siteId=xyz&token=abc` in 100ms bursts.
3. **Gemini Live Bridge**: Node.js `LiveVoiceService` pipes the audio chunks directly to Gemini via `ai.aio.liveStream`. The AI processes vocal nuances, pauses, and inflections in real-time.
4. **Playback Scheduling**: Gemini returns 24kHz Linear PCM16 audio. The client decodes and queues audio buffers on the `AudioContext` timeline (`scheduledTime = Math.max(audioCtx.currentTime, nextStartTime)`), eliminating gap clicks and buffer jitter.
5. **Instant Barge-In Interruption**: The instant the caller speaks while the agent is talking, Gemini detects user audio and emits an `interrupted: true` event. The server relays this to the client, which immediately invokes `_flushScheduledAudio()`, terminating all active `AudioBufferSourceNode` instances in under 10ms with zero sound lag.

#### Code Citations
| Component / Layer | Exact File Path & Symbol | Function / Responsibility |
| :--- | :--- | :--- |
| **Client Live Session Engine** | [`client/src/services/liveCallSession.js`](./client/src/services/liveCallSession.js) | `downsampleTo16kHzPCM`, `_startMicStreaming`, `_flushScheduledAudio`, `_handleIncomingServerMessage`. |
| **Client Modal UI** | [`client/src/components/LiveCallModal.jsx`](./client/src/components/LiveCallModal.jsx) | Real-time audio waveform visualizer, mute/unmute toggles, disconnect button. |
| **Telephony Sound FX** | [`client/src/services/telecomAudio.js`](./client/src/services/telecomAudio.js) | Dual-tone multi-frequency (DTMF) dial tones, ringing oscillations, hangup chimes. |
| **Server Live WebSocket Bridge** | [`server/services/liveVoiceService.ts`](./server/services/liveVoiceService.ts) | `attachLiveVoiceService`, `verifySessionToken`, `ai.aio.liveStream`, Gemini session lifecycle. |
| **WebSocket Gateway Entry** | [`server/index.ts`](./server/index.ts) | Attaches `WebSocketServer` to HTTP server on `/ws/live`, parses query parameters. |
| **API Config & Dynamic WS URL** | [`client/src/config/api.js`](./client/src/config/api.js) | Computes `WS_BASE_URL` dynamically from `window.location` or `VITE_API_URL`. |

---

### 5. Automated In-Call Tool Calling, Live Lead Capture CRM & Instant Email Alerts

#### Deep Technical Explanation
While speaking with callers, the AI agent dynamically executes structured tool calls without breaking the conversational cadence:
1. **Tool Declaration**: During session handshake, `server/services/liveVoiceService.ts` registers the `submit_lead` schema requiring `name`, `phone`, `email`, `summary`, and `urgency`.
2. **Autonomous Tool Trigger**: When the caller states their contact details or requests a callback, Gemini halts vocal output momentarily and issues a `toolCall` payload with structured JSON arguments.
3. **Persistence & Lead Workflow**: The server intercepts the tool call, writes the record to Cloud Firestore (`leads` collection), logs metrics, and replies to Gemini with `{ status: "success", leadId: "..." }`. The agent resumes speaking naturally: *"Got it! I have your details logged and someone will call you shortly."*
4. **Resend Email Notification Engine**: The server triggers `resendService.ts` (`resend` SDK) to deliver an urgent HTML lead alert to the agency's notification inbox, automatically attaching `replyTo: callerEmail` so one reply reaches the caller directly.
5. **Leads CRM Dashboard**: Operators review captured leads in `LeadsInboxPage.jsx`, updating lead lifecycle tags (`New` → `Contacted` → `Converted` → `Archived`) and exporting CSV reports for import into external CRMs (HubSpot, GoHighLevel).

#### Code Citations
| Component / Layer | Exact File Path & Symbol | Function / Responsibility |
| :--- | :--- | :--- |
| **Gemini Tool Declaration** | [`server/services/liveVoiceService.ts`](./server/services/liveVoiceService.ts) (`leadToolDeclaration`, `handleLeadToolCall`) | Defines schema, executes tool handler, returns confirmation to live session. |
| **Backend Lead & Email Controller** | [`server/controllers/leadController.ts`](./server/controllers/leadController.ts) | `getLeads`, `createLead`, `updateLeadStatus`, `deleteLead`, `getEmailStatus`, `saveResendConfig`. |
| **Backend Lead & Email Routes** | [`server/routes/leadRoutes.ts`](./server/routes/leadRoutes.ts) | `GET/POST /api/leads`, `PATCH /api/leads/:id/status`, `/api/email/*`. |
| **Lead Model & Firestore CRUD** | [`server/models/leadModel.ts`](./server/models/leadModel.ts) | `Lead` interface, `saveLead`, `fetchLeadsBySite`, `updateLeadStatusInDb`, `deleteLeadFromDb`. |
| **Resend Email Alert Engine** | [`server/services/resendService.ts`](./server/services/resendService.ts) | `sendLeadAlertEmail`, `saveResendConfig`, `testResendApiKey` - dispatches 24/7 HTML alerts via Resend. |
| **Frontend CRM View** | [`client/src/components/LeadsInboxPage.jsx`](./client/src/components/LeadsInboxPage.jsx) | Lead filter table, status badge editor, lead details drawer, CSV export. |
| **Alert & Resend Settings UI** | [`client/src/components/LeadGenerationPage.jsx`](./client/src/components/LeadGenerationPage.jsx), [`client/src/components/GlobalSettingsModal.jsx`](./client/src/components/GlobalSettingsModal.jsx) | Destination email setup, qualification rules, live Resend API key & sender settings. |
| **Database Persistence** | Cloud Firestore Collections: `leads`, `settings/resend` | Stores captured caller leads and synced Resend sender settings. |

---

### 6. Standalone Zero-Dependency Embed SDK & Visual Customizer

#### Deep Technical Explanation
The platform includes an embeddable client SDK that allows businesses to embed the voice agent into any third-party website using a single HTML script tag:
1. **Single-Line Host Embed**:
   ```html
   <script src="https://your-backend-api.com/widget/embed.js" data-site-id="default" defer></script>
   ```
2. **Autonomous DOM & Audio Pipeline**: `embed.js` contains zero external dependencies. Upon loading, it injects an isolated DOM node, renders a floating button in the configured corner, opens an interactive voice call modal with SVG audio visualizers, requests mic access, downsamples audio to 16kHz PCM, and connects directly to `/ws/live`.
3. **Dynamic Widget Configuration**: The widget calls `GET /widget/config/:siteId` on boot to dynamically download the agent's theme color, avatar, greeting text, and placement settings without requiring script re-bundling.
4. **Visual Widget Customizer**: Agency operators configure widget styling in `WidgetCustomizer.jsx`—tweaking colors, position (`bottom-right` or `bottom-left`), button copy, and auto-open behavior with an interactive live sandbox.

#### Code Citations
| Component / Layer | Exact File Path & Symbol | Function / Responsibility |
| :--- | :--- | :--- |
| **Standalone Embed SDK** | [`client/public/widget/embed.js`](./client/public/widget/embed.js) | Self-contained vanilla JS client: DOM injection, 16kHz DSP, WebSocket handler, UI modal. |
| **Backend Script Controller** | [`server/controllers/widgetController.ts`](./server/controllers/widgetController.ts) (`serveWidgetScript`, `getWidgetConfig`) | Streams `/widget/embed.js` with proper MIME headers and serves site configuration. |
| **Backend Widget Routes** | [`server/routes/widgetRoutes.ts`](./server/routes/widgetRoutes.ts) | `GET /widget/embed.js`, `GET /widget/config/:siteId`. |
| **Visual Customizer UI** | [`client/src/components/WidgetCustomizer.jsx`](./client/src/components/WidgetCustomizer.jsx) | Interactive design sandbox, color pickers, avatar selection, live preview iframe. |
| **Integration Guide UI** | [`client/src/components/EmbedIntegrationPage.jsx`](./client/src/components/EmbedIntegrationPage.jsx) | Copyable HTML snippet, CMS platform guides (WordPress, Webflow, Shopify, Wix, Squarespace). |

---

### 7. Bring-Your-Own-API-Key (BYAK) & 60-Minute Ephemeral Session Tokens

#### Deep Technical Explanation
To protect agencies from key theft and unauthorized API usage, AutomateMind enforces a zero-leakage security boundary:
1. **Three-Tier Key & Model Failover Hierarchy**:
   - **Tier 1 (Agent Primary)**: Per-agent API key & model configured in Agent Purpose / Create Agent.
   - **Tier 2 (Agent Backup)**: Automatic fallback key & model on quota (`429`), key (`401`/`403`), model (`404`), or connection errors.
   - **Tier 3 (Global Fallback)**: Global Settings UI override (`settings/global`), else `.env` (`GEMINI_API_KEY`, `GEMINI_LIVE_MODEL`, `GEMINI_TTS_MODEL`, `GEMINI_TEXT_MODEL`).
   - All failover events are recorded without secrets in **AI Logs** (`aiLogs`, 200-entry auto-cap + **Delete All**).
2. **Zero Plaintext Leakage & Single-Admin Auth**: Raw API keys are never exposed in client bundles or network responses (masked as `AIzaSy...7Xq9`), and admin routes verify Google Sign-In ID tokens via `firebase-admin/auth` locked to `ADMIN_EMAIL`.
3. **Ephemeral Session Tokens**: Before opening a WebSocket call, the browser requests a temporary signed token via `POST /api/sessions/token`. The server validates `siteId`, enforces rolling IP rate limits + `GLOBAL_DAILY_CALL_CAP`, and rejects unauthorized WebSocket handshakes with code `4001`.

#### Code Citations
| Component / Layer | Exact File Path & Symbol | Function / Responsibility |
| :--- | :--- | :--- |
| **Session Token Controller** | [`server/controllers/sessionController.ts`](./server/controllers/sessionController.ts) | `mintSessionToken`, `validateToken`, `RATE_LIMIT_WINDOW_MS` (60s), `MAX_TOKENS_PER_IP` (20). |
| **Session Token Routes** | [`server/routes/sessionRoutes.ts`](./server/routes/sessionRoutes.ts) | `POST /api/sessions/token`, `GET /api/sessions/validate`. |
| **Agency Settings Controller** | [`server/controllers/settingsController.ts`](./server/controllers/settingsController.ts) | `getGlobalSettings`, `saveGlobalApiKey`, `testApiKey`. |
| **Agency Settings Routes** | [`server/routes/settingsRoutes.ts`](./server/routes/settingsRoutes.ts) | `GET /api/settings`, `POST /api/settings/key`, `POST /api/settings/test`. |
| **Key Masking & Verification** | [`server/models/settingsModel.ts`](./server/models/settingsModel.ts) | `maskKey` (`AIzaSy...7Xq9`), `validateGeminiKey`, `saveGlobalKey`, `getGlobalKey`. |
| **Settings Modal UI** | [`client/src/components/GlobalSettingsModal.jsx`](./client/src/components/GlobalSettingsModal.jsx) | Secure modal to input agency API key, run live key test, and configure email credentials. |
| **Database Persistence** | Cloud Firestore Collection: `settings/global` | Encrypted/protected document storing agency-wide settings. |

---

### 8. 22-Point Telemetry & Diagnostics Suite

#### Deep Technical Explanation
Voice streaming systems require synchronized health across the browser audio engine, REST API gateway, WebSocket bridge, Gemini neural models, and the database. The Diagnostics Suite runs 22 automated end-to-end telemetry checks across 5 functional domains:
1. **Browser Hardware & Audio Subsystem (5 Tests)**: Validates `AudioContext` availability, microphone hardware permission, 16kHz linear PCM resampling, audio worklet support, and speaker output routing.
2. **Network & REST API Connectivity (5 Tests)**: Checks server health check (`/api/health`), site list API, public configuration sanitizer, ephemeral session token minter, and rate-limit enforcement.
3. **AI Model & Voice Engine (4 Tests)**: Verifies Gemini API key resolution, TTS preview generation, Gemini Live WebSocket handshake, and voice persona model availability.
4. **Latency & Benchmarking (4 Tests)**: Measures ephemeral token round-trip latency, WebSocket ping-pong time, audio buffer jitter, and barge-in flush timing.
5. **Cloud Persistence Layer (4 Tests)**: Verifies Firestore read access, Firestore write/update permissions, security rules compliance, and lead capture sync.

#### Code Citations
| Component / Layer | Exact File Path & Symbol | Function / Responsibility |
| :--- | :--- | :--- |
| **Diagnostics Runner UI** | [`client/src/components/DiagnosticsPage.jsx`](./client/src/components/DiagnosticsPage.jsx) | `DIAGNOSTIC_TESTS` (22 test suite array), `runAllTests`, `runSingleCategory`, telemetry cards. |
| **System Health Controller** | [`server/controllers/systemController.ts`](./server/controllers/systemController.ts) | `getHealth` (`/api/health`), `getMetrics` (`/api/system/metrics`), `getDbStatus` (`/api/system/db`). |
| **System REST Routes** | [`server/routes/systemRoutes.ts`](./server/routes/systemRoutes.ts) | `GET /api/health`, `GET /api/system/metrics`, `GET /api/system/db`. |
| **Telemetry & Metrics Model** | [`server/models/metricsModel.ts`](./server/models/metricsModel.ts) | `recordCallMetric`, `getSystemMetrics`, system memory, active calls, and token counters. |
| **Database Persistence** | Cloud Firestore Collection: `metrics` | Stores historical call durations, latency logs, and error rates. |

---

---

## 🏗️ Architecture & Data Flow

```text
┌────────────────────────────────────────────────────────────────────────┐
│                        CLIENT LAYER (Browser)                          │
│                                                                        │
│  [User Speaks] ──> [Microphone Capture]                                │
│                            │                                           │
│                            ▼                                           │
│                    [16kHz Downsampler]                                 │
│                            │ (Base64 PCM16)                            │
│                            ▼                                           │
│                 [WebSocket Client /ws/live]                            │
└────────────────────────────┬───────────────────────────────────────────┘
                             │  WSS Connection
                             ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   BACKEND LAYER (Node.js / Express)                    │
│                                                                        │
│  [LiveVoiceService] ──> Validate Ephemeral Token & Pull Agent Config   │
│           │                                                            │
│           ▼                                                            │
│  [@google/genai Live Session] ──> gemini-4-live / gemini-3.8-live      │
│           │                                                            │
│           ├── Audio Chunks (24kHz PCM16) ──> Streamed to Client        │
│           │                                                            │
│           └── Tool Call (submit_lead) ──> Save Lead in Firestore       │
│                                       ──> Send Alert via Resend      │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 💻 Tech Stack Summary

| Domain | Technology | Key Usage |
| :--- | :--- | :--- |
| **Frontend UI** | React 19, Vite 8, Tailwind CSS v4 | Responsive dashboard, modals, and settings views (Firebase Hosting) |
| **Audio DSP** | Web Audio API (`AudioContext`, Biquad filters) | 16kHz resampling, 5-band EQ, ambience looping |
| **Backend Server**| Node.js 22, Express.js 4, `ws`, `esbuild` | HTTP REST API, WebSocket server on `/ws/live` (Google Cloud Run) |
| **AI Engine** | `@google/genai` TypeScript SDK | Gemini Live bidirectional audio streaming & tool calling |
| **Database** | Google Cloud Firestore | Persistent storage for voice agents, leads, and global settings |
| **Auth & Email**| Firebase Auth, Resend (`resend`) | Optional dashboard auth and 24/7 transactional lead email alerts |

---

## 🚀 Quick Reference Commands (VS Code Two-Terminal Workflow)

```bash
# Terminal 1: Backend Express + WebSocket server (port 3000)
cd server && npm install && npm run dev

# Terminal 2: Frontend Vite React SPA (port 5173 -> proxies API & WS to port 3000)
cd client && npm install && npm run dev

# Production builds (for GCP Cloud Run Buildpacks & Firebase Hosting)
cd server && npm run build
cd client && npm run build
```

---

## 📖 Deep-Dive Documentation Links

- **Comprehensive Feature & Tooling Guide**: [`explanation.md`](./explanation.md)
- **Frontend Client Architecture**: [`client/README.md`](./client/README.md)
- **Backend Server Architecture**: [`server/README.md`](./server/README.md)
- **Master Developer Guide**: [`README.md`](./README.md)
- **Zero-Docker Separate Cloud Deployment**: [`DEPLOYMENT_SEPARATE.md`](./DEPLOYMENT_SEPARATE.md)
