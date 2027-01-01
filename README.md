# AutomateMind Voice Engine - Master Developer Guide & System Overview

> **Production-grade, real-time AI Voice Agent Platform for agencies and enterprises.**  
> Powered by the official Google `@google/genai` TypeScript SDK, Gemini Live bi-directional audio streaming, Web Audio DSP pipelines, automated live tool calling for lead capture, and Firestore cloud synchronization.

---

## 📑 Table of Contents
1. [Executive Summary & Core Mission](#-executive-summary--core-mission)
2. [High-Level Architecture](#-high-level-architecture)
3. [Key Features Breakdown](#-key-features-breakdown--explicit-code-citations)
4. [Master Feature & Tooling Guide (`explanation.md`)](./explanation.md)
5. [Real-Time Audio & AI Streaming Pipeline](#-real-time-audio--ai-streaming-pipeline)
6. [End-to-End Data Flow](#-end-to-end-data-flow)
7. [Repository & Directory Structure](#-repository--directory-structure)
8. [Security, BYAK & Ephemeral Session Tokens](#-security-byak--ephemeral-session-tokens)
9. [Developer Quickstart & Local Setup](#-developer-quickstart--local-setup)
10. [Independent Deployment (Frontend & Backend)](#-independent-deployment-frontend--backend)
11. [Troubleshooting & Diagnostics Suite](#-troubleshooting--diagnostics-suite)

---

## 🎯 Executive Summary & Core Mission

**AutomateMind Voice Engine** is a full-stack, white-label AI voice telephony and web-call solution. It enables agencies and businesses to create, customize, and deploy conversational voice agents to websites in minutes.

Unlike traditional text-based chatbots or turn-based voice bots that suffer from 3–5 second latency (speech-to-text → LLM → text-to-speech), AutomateMind uses **Gemini Live Bi-directional WebSocket Streaming**:
- **Sub-500ms voice-to-voice latency**.
- **Native speech understanding and vocal nuance** (tone, pacing, pauses, emotion).
- **True barge-in and instantaneous interruption** (when the user speaks, the AI stops speaking immediately with zero audio buffer lag).
- **Live Tool Calling for CRM Lead Capture** (extracts caller contact information in real-time during live speech and delivers email alerts instantly).
- **Embedded Studio DSP**: Custom parametric equalization (5-band EQ), warm presence, and authentic office background noise to simulate real human call centers.

---

## 🏛️ High-Level Architecture

The platform is designed with a **decoupled, modular architecture** that runs cleanly in **VS Code** (two standalone `client/` and `server/` packages) and deploys independently to **Google Cloud Platform** without Docker (Frontend on **Firebase Hosting**, Backend on **Google Cloud Run** via Buildpacks).

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                 CLIENT LAYER (Browser / React)                         │
│                                                                                        │
│  ┌───────────────────────┐   ┌──────────────────────────┐   ┌────────────────────────┐ │
│  │   Agency Dashboard    │   │   Voice Studio & DSP     │   │   Standalone Embed     │ │
│  │   (Agents / Leads CRM)│   │  (5-Band EQ / Ambience)  │   │   Widget (/embed.js)   │ │
│  └───────────┬───────────┘   └────────────┬─────────────┘   └───────────┬────────────┘ │
│              │                            │                             │              │
│              │                            ▼                             │              │
│              │             ┌──────────────────────────────┐             │              │
│              │             │  Web Audio Hardware Pipeline │             │              │
│              │             │  (16kHz Downsampler / PCM16) │             │              │
│              │             └──────────────┬───────────────┘             │              │
└──────────────┼────────────────────────────┼─────────────────────────────┼──────────────┘
               │ HTTPS (REST API)           │ WSS (Bidirectional Audio)  │ HTTPS
               ▼                            ▼                             ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              SERVER LAYER (Node.js / Express / WSS)                    │
│                                                                                        │
│  ┌────────────────────────┐  ┌──────────────────────────────┐  ┌─────────────────────┐ │
│  │ Express REST Gateway   │  │ LiveVoiceService (/ws/live)  │  │ Rate Limiting & Auth│ │
│  │ (Sites / Settings / CRM│  │ (Gemini Live Session Bridge) │  │ (Token Minter, CORS)│ │
│  └───────────┬────────────┘  └──────────────┬───────────────┘  └──────────┬──────────┘ │
│              │                              │                             │            │
│              ▼                              ▼                             ▼            │
│  ┌────────────────────────┐  ┌──────────────────────────────┐  ┌─────────────────────┐ │
│  │ Google Cloud Firestore │  │ @google/genai TypeScript SDK │  │   Resend SDK        │ │
│  │ (Persistence + aiLogs) │  │ (gemini-4-live / 3.8-live)   │  │ (24/7 Email Alerts) │ │
│  └────────────────────────┘  └──────────────────────────────┘  └─────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🌟 Key Features Breakdown & Explicit Code Citations

Each feature in the AutomateMind platform is architected for modularity, low-latency execution, and zero-leakage security. Below is the in-depth architectural breakdown and code citations for every capability.

---

### 1. Multi-Agent Agency Directory & Lifecycle Management

#### What It Does & How It Works
The Agency Directory serves as the mission control hub for agency operators managing multiple client brands from a single interface. Operators can create isolated voice agents for diverse niches (e.g., dental clinics, real estate brokers, emergency roofers), duplicate proven high-converting agent setups with one click (deep-cloning system instructions, voice models, parametric equalizer gains, greetings, and widget branding), and monitor deployment status in real time.

When an agent is created or modified, the frontend submits the payload through the REST API gateway. The backend validates required fields, sets sane defaults for audio frequencies, and persists the profile into Google Cloud Firestore in the `sites` collection. When an agent is cloned, the server generates a unique UUID-based identifier (`siteId`), clones all sub-objects (including DSP equalizer settings and widget theme options), and returns the new profile immediately.

#### Explicit Code Citations
| Architectural Layer | File Path & Symbol Citation | Description / Role |
| :--- | :--- | :--- |
| **Frontend UI View** | [`client/src/components/ClientAgentsDirectory.jsx`](./client/src/components/ClientAgentsDirectory.jsx) | Agency grid dashboard, site search filtering, status badges, clone/delete handlers. |
| **Frontend Modal** | [`client/src/components/CreateAgentModal.jsx`](./client/src/components/CreateAgentModal.jsx) | Multi-step agent creation wizard capturing business niche, initial prompt, and voice. |
| **Backend Controller** | [`server/controllers/siteController.ts`](./server/controllers/siteController.ts) | `getAllSites`, `getSiteById`, `createSite`, `updateSite`, `deleteSite`. |
| **Backend REST Routes** | [`server/routes/siteRoutes.ts`](./server/routes/siteRoutes.ts) | `GET /api/sites`, `POST /api/sites`, `PUT /api/sites/:id`, `DELETE /api/sites/:id`. |
| **Data Model & Schema** | [`server/models/siteModel.ts`](./server/models/siteModel.ts) | `SiteConfig` interface, `DEFAULT_SITE_CONFIG`, `saveSiteConfig`, `listAllSites`, `deleteSiteConfig`. |
| **Cloud Persistence** | Cloud Firestore Collection: `sites` | Document ID: `siteId` (stores persona, voice, greeting, DSP eq, widget styling). |

---

### 2. Business Purpose, Persona Directives & Knowledge Base Guardrails

#### What It Does & How It Works
Voice agents succeed or fail based on conversational boundaries and behavioral consistency. The Business Purpose engine allows non-technical operators to define:
1. **Persona & Goal Directives**: Explicit instructions governing tone (e.g., empathetic, authoritative, energetic), allowed conversation boundaries, pricing policies, and call objectives (e.g., "Always steer the caller towards booking an inspection").
2. **Immediate Welcome Greeting**: An instant audio greeting synthesized and delivered the millisecond the caller connects (e.g., *"Thanks for calling Apex Roofing! My name is Jordan, how can I help you today?"*).
3. **Structured FAQ Guardrails**: Injected question-answer pairs and domain knowledge that ground the model and prevent hallucinated answers regarding hours, warranties, or services.
4. **Isolated Client BYAK**: Option to associate a specific client Gemini API key to that specific agent to ensure billing isolation between agency clients.

When a live call begins, `LiveVoiceService` merges the agent's `systemInstructions`, knowledge FAQ entries, and tool definitions into the Gemini Live session initialization payload (`systemInstruction: { parts: [{ text: effectiveInstruction }] }`).

#### Explicit Code Citations
| Architectural Layer | File Path & Symbol Citation | Description / Role |
| :--- | :--- | :--- |
| **Frontend UI View** | [`client/src/components/AgentPurposePage.jsx`](./client/src/components/AgentPurposePage.jsx) | Directive editor, greeting tester, FAQ manager, site key configuration. |
| **Backend Controller** | [`server/controllers/siteController.ts`](./server/controllers/siteController.ts) (`updateSite`) | Handles persistence of prompt directives, greetings, and knowledge documents. |
| **Model Fields** | [`server/models/siteModel.ts`](./server/models/siteModel.ts) | `SiteConfig.systemInstructions`, `SiteConfig.greeting`, `SiteConfig.customApiKey`. |
| **Gemini Context Injection** | [`server/services/liveVoiceService.ts`](./server/services/liveVoiceService.ts) (`attachLiveVoiceService`) | Injects persona directives and greeting triggers into `@google/genai` session. |
| **Cloud Persistence** | Cloud Firestore Collection: `sites/{siteId}` | Stores `systemInstructions`, `greeting`, `knowledgeFaqs`. |

---

### 3. Voice Studio, 5-Band Parametric DSP Equalizer & Call Center Ambience

#### What It Does & How It Works
Standard TTS audio sounds sterile, flat, and immediately exposes an AI caller as synthetic. AutomateMind solves this with an authentic audio hardware processing chain running in the browser Web Audio API:
1. **Google Gemini Live Voices**: Instant selection between 10+ expressive, low-latency official voices (*Puck, Charon, Aoede, Fenrir, Kore, Leda, Orus, Zephyr*).
2. **5-Band Parametric Equalizer**: Audio chunks from the AI pass through an in-memory `BiquadFilterNode` cascade:
   - **Band 1 (100 Hz Low Shelf)**: Filters out mic sub-rumble or adds rich chest warmth.
   - **Band 2 (400 Hz Peaking)**: Controls body and vocal proximity thickness.
   - **Band 3 (1000 Hz Peaking)**: Core speech fundamentals and nasal clarity.
   - **Band 4 (3000 Hz Peaking)**: High-definition telephony consonant intelligibility (critical for hearing letters/numbers clearly).
   - **Band 5 (8000 Hz High Shelf)**: Adds natural vocal air and open presence.
3. **Warmth Shaper**: An algorithmic `WaveShaperNode` applying subtle even-harmonic polynomial saturation to emulate classic vacuum tube broadcast preamps.
4. **Authentic Call Center Ambience Simulator**: A continuous, seamless 48kHz audio loop (`office_background_noise_b58532d6.mp3`) running on an independent gain node (1% to 100% volume). This recreates the subconscious background murmur of keyboard clatter, soft footsteps, and distant murmur, eliminating artificial "dead silence".

#### Explicit Code Citations
| Architectural Layer | File Path & Symbol Citation | Description / Role |
| :--- | :--- | :--- |
| **Frontend UI View** | [`client/src/components/VoiceStudioPage.jsx`](./client/src/components/VoiceStudioPage.jsx) | Voice selector, interactive 5-band slider rack, ambience volume, real-time audio test. |
| **DSP Audio Engine** | [`client/src/services/voiceEngine.js`](./client/src/services/voiceEngine.js) | `buildDspChain`, `realOfficeAmbience`, `playAudioThroughDsp`, `updateDspParams`. |
| **Preset Definitions** | [`client/src/constants/presets.js`](./client/src/constants/presets.js) | `VOCAL_PRESETS` (Warm Studio, FM Radio, Crisp Telephony, Intimate Podcaster). |
| **Ambience Asset** | [`client/public/assets/office_background_noise_b58532d6.mp3`](./client/public/assets/office_background_noise_b58532d6.mp3) | 48kHz stereo ambience loop served statically by Express at `/assets/*.mp3`. |
| **Backend TTS Preview** | [`server/controllers/previewController.ts`](./server/controllers/previewController.ts) (`generateVoicePreview`) | Synthesizes immediate voice audio samples for live evaluation. |
| **Preset Routes & Controller** | [`server/controllers/presetController.ts`](./server/controllers/presetController.ts), [`server/routes/presetRoutes.ts`](./server/routes/presetRoutes.ts) | `GET /api/presets`, `POST /api/presets` - stores user-curated audio EQ presets. |
| **Cloud Persistence** | Cloud Firestore Collection: `presets` | Document ID: preset slug (stores gain values for low, lowMid, mid, highMid, high). |

---

### 4. Bi-Directional Low-Latency Streaming, Resampling & Instant Barge-In

#### What It Does & How It Works
Traditional voice bots suffer from 3–6 second latency due to sequential chunk processing (STT → LLM → TTS). AutomateMind utilizes a unified bi-directional WebSocket streaming pipeline with sub-500ms voice-to-voice response times:
1. **Client Audio Capture & Downsampling**: The browser captures microphone audio at native hardware rates (44.1kHz or 48kHz Float32). A dedicated `ScriptProcessorNode` / `AudioWorklet` downsamples the raw stream to **16,000 Hz Linear PCM16** via ratio-interpolated sample stepping.
2. **WebSocket Audio Ingestion**: Resampled PCM chunks are converted to Base64 and transmitted over `wss://backend/ws/live?siteId=xyz&token=abc` in 100ms intervals.
3. **Gemini Live Bridge**: Node.js `LiveVoiceService` pipes the PCM stream directly into `@google/genai` Live Session (`ai.aio.liveStream`). The Gemini neural model perceives user speech directly (tone, hesitation, volume) without converting to intermediate text.
4. **Incoming Audio Scheduling**: Gemini returns 24kHz Linear PCM16 audio chunks. `liveCallSession.js` decodes them into Float32 arrays, feeds them through the 5-band EQ DSP chain, and schedules them sequentially onto the `AudioContext` timeline (`scheduledTime = Math.max(audioCtx.currentTime, nextStartTime)`), guaranteeing gapless, click-free playback.
5. **Instant Barge-In (Interruption)**: When the caller speaks while the agent is talking, the Gemini model emits an `interrupted: true` event. The server forwards this interrupt flag to the client. The client immediately calls `_flushScheduledAudio()`, which calls `.stop(0)` on all active audio buffer sources and resets playback pointers within 10 milliseconds.

#### Explicit Code Citations
| Architectural Layer | File Path & Symbol Citation | Description / Role |
| :--- | :--- | :--- |
| **Client Live Session Engine** | [`client/src/services/liveCallSession.js`](./client/src/services/liveCallSession.js) | `downsampleTo16kHzPCM`, `_startMicStreaming`, `_flushScheduledAudio`, `_handleIncomingServerMessage`. |
| **Client Modal UI** | [`client/src/components/LiveCallModal.jsx`](./client/src/components/LiveCallModal.jsx) | In-app visualizer, caller mute/unmute, waveform oscillation, call disconnect. |
| **Telephony Sound FX** | [`client/src/services/telecomAudio.js`](./client/src/services/telecomAudio.js) | Dual-tone multi-frequency (DTMF) dial tones, ringing oscillations, hangup clicks. |
| **Server Live WebSocket Bridge** | [`server/services/liveVoiceService.ts`](./server/services/liveVoiceService.ts) | `attachLiveVoiceService`, `verifySessionToken`, `ai.aio.liveStream`, Gemini session lifecycle. |
| **WebSocket Gateway Entry** | [`server/index.ts`](./server/index.ts) | Attaches `WebSocketServer` to HTTP server on `/ws/live`, parses query parameters. |
| **API Config & Dynamic WS URL** | [`client/src/config/api.js`](./client/src/config/api.js) | Computes `WS_BASE_URL` dynamically from `window.location` or `VITE_API_URL`. |

---

### 5. Automated In-Call Tool Calling, Live Lead Capture CRM & Instant Alerts

#### What It Does & How It Works
During live telephone or web conversations, the AI agent dynamically extracts structured customer details without disrupting the conversation flow:
1. **Tool Schema Registration**: The agent's Gemini Live session is configured with the `submit_lead` tool declaration:
   ```json
   {
     "name": "submit_lead",
     "description": "Submits caller contact information captured during the live voice conversation.",
     "parameters": {
       "type": "OBJECT",
       "properties": {
         "name": { "type": "STRING", "description": "Full name of the caller" },
         "phone": { "type": "STRING", "description": "Phone number or callback contact" },
         "email": { "type": "STRING", "description": "Email address" },
         "summary": { "type": "STRING", "description": "Concise summary of caller inquiry, needs, or booking" },
         "urgency": { "type": "STRING", "enum": ["low", "medium", "high"], "description": "Urgency rating" }
       },
       "required": ["name", "summary"]
     }
   }
   ```
2. **Autonomous Tool Trigger**: When the caller provides their contact information or requests service, Gemini halts audio generation momentarily, constructs the arguments, and emits a `toolCall` payload.
3. **Server Ingestion & Lead Storage**: `liveVoiceService.ts` detects the tool call, validates the parameters, saves the lead into Cloud Firestore in the `leads` collection, and responds to Gemini with `{ status: "success", leadId: "..." }`. The agent seamlessly tells the caller, *"Thank you, John! I've logged your request for tomorrow morning."*
4. **Instant Resend Email Alerts**: The server triggers `resendService.ts` (`resend` SDK) to send a formatted HTML lead notification email containing caller name, phone, email, urgency badge, and AI summary to the agency owner's inbox—automatically attaching `replyTo: callerEmail` so replying responds straight to the prospect.
5. **Leads CRM Inbox**: Operators manage inbound prospects in `LeadsInboxPage.jsx`, updating lead statuses (`New` → `Contacted` → `Converted` → `Archived`) and exporting CSV reports.

#### Explicit Code Citations
| Architectural Layer | File Path & Symbol Citation | Description / Role |
| :--- | :--- | :--- |
| **Gemini Tool Declaration** | [`server/services/liveVoiceService.ts`](./server/services/liveVoiceService.ts) (`leadToolDeclaration`, `handleLeadToolCall`) | Defines schema, executes tool handler, returns confirmation to live session. |
| **Backend Lead Controller** | [`server/controllers/leadController.ts`](./server/controllers/leadController.ts) | `getLeads`, `createLead`, `updateLeadStatus`, `deleteLead`, `getEmailStatus`, `saveResendConfig`. |
| **Backend Lead Routes** | [`server/routes/leadRoutes.ts`](./server/routes/leadRoutes.ts) | `GET/POST /api/leads`, `PATCH /api/leads/:id/status`, `/api/email/*`. |
| **Lead Model & Firestore CRUD** | [`server/models/leadModel.ts`](./server/models/leadModel.ts) | `Lead` interface, `saveLead`, `fetchLeadsBySite`, `updateLeadStatusInDb`, `deleteLeadFromDb`. |
| **Resend Email Alert Engine** | [`server/services/resendService.ts`](./server/services/resendService.ts) | `sendLeadAlertEmail`, `saveResendConfig`, `testResendApiKey` - dispatches 24/7 HTML notifications via Resend. |
| **Frontend CRM View** | [`client/src/components/LeadsInboxPage.jsx`](./client/src/components/LeadsInboxPage.jsx) | Lead filter table, status badge editor, lead details drawer, CSV export. |
| **Alert & Resend Settings UI** | [`client/src/components/LeadGenerationPage.jsx`](./client/src/components/LeadGenerationPage.jsx), [`client/src/components/GlobalSettingsModal.jsx`](./client/src/components/GlobalSettingsModal.jsx) | Destination email setup, qualification rules, live Resend API key & sender settings. |
| **Cloud Persistence** | Cloud Firestore Collections: `leads`, `settings/resend` | Stores captured caller leads and synced Resend sender settings. |

---

### 6. Standalone Zero-Dependency Embed SDK & Interactive Widget Customizer

#### What It Does & How It Works
To enable zero-friction adoption, the platform delivers a self-contained, vanilla JavaScript client SDK that can be dropped into any website without requiring React, npm, or build tools:
1. **Single-Line Host Script**:
   ```html
   <script src="https://your-backend-api.com/widget/embed.js" data-site-id="default" defer></script>
   ```
2. **DOM Injection & Audio Sandboxing**: `embed.js` automatically creates an isolated shadow container, renders an animated floating call button in the configured corner, injects an interactive modal with real-time SVG waveform animation, handles microphone authorization, downsamples audio to 16kHz PCM, and maintains the WebSocket live connection directly with the backend.
3. **Visual Widget Customizer**: Agency operators configure widget appearance in `WidgetCustomizer.jsx`—selecting primary branding colors, placement (`bottom-right` or `bottom-left`), call-to-action text, custom agent avatar, and auto-open triggers. The visual sandbox previews modifications live.
4. **Dynamic Config Delivery**: The embed script queries `GET /widget/config/:siteId` upon initialization to fetch the latest agent theme, greeting, and voice profile from Firestore.

#### Explicit Code Citations
| Architectural Layer | File Path & Symbol Citation | Description / Role |
| :--- | :--- | :--- |
| **Standalone Embed SDK** | [`client/public/widget/embed.js`](./client/public/widget/embed.js) | Self-contained vanilla JS client: DOM injection, 16kHz DSP, WebSocket handler, UI modal. |
| **Backend Script Controller** | [`server/controllers/widgetController.ts`](./server/controllers/widgetController.ts) (`serveWidgetScript`, `getWidgetConfig`) | Streams `/widget/embed.js` with proper MIME headers and serves site configuration. |
| **Backend Widget Routes** | [`server/routes/widgetRoutes.ts`](./server/routes/widgetRoutes.ts) | `GET /widget/embed.js`, `GET /widget/config/:siteId`. |
| **Visual Customizer UI** | [`client/src/components/WidgetCustomizer.jsx`](./client/src/components/WidgetCustomizer.jsx) | Interactive design sandbox, color pickers, avatar selection, live preview iframe. |
| **Integration Guide UI** | [`client/src/components/EmbedIntegrationPage.jsx`](./client/src/components/EmbedIntegrationPage.jsx) | Copyable HTML snippet, CMS platform guides (WordPress, Webflow, Shopify, Wix, Squarespace). |

---

### 7. Bring-Your-Own-API-Key (BYAK), Security Masking & Ephemeral Session Tokens

#### What It Does & How It Works
Public voice bots face serious abuse vectors: if Gemini API keys were exposed in browser JavaScript, malicious users could steal them and incur thousands of dollars in AI compute costs. AutomateMind enforces a strict zero-leakage security boundary:
1. **Three-Tier Key & Model Failover Hierarchy (`server/services/aiResolver.ts`)**:
   - **Tier 1 (Agent Primary)**: Per-agent primary API key & model (dropdown or custom model name).
   - **Tier 2 (Agent Backup)**: Per-agent backup API key & model triggered automatically on quota (`429`), key (`401`/`403`), model (`404`), or connection errors.
   - **Tier 3 (Global Fallback)**: Global Settings UI override in Firestore (`settings/global`), else `.env` (`GEMINI_API_KEY`, `GEMINI_LIVE_MODEL`, `GEMINI_TTS_MODEL`, `GEMINI_TEXT_MODEL`).
   - All failover events are logged without secrets in the **AI Logs** page (`aiLogs` collection, 200-log auto-cap + **Delete All**).
2. **Strict Key Masking & Single-Admin Google Auth**:
   - Raw API keys are **never** returned to the browser. Endpoints return masked strings (e.g., `AIzaSy...7Xq9`).
   - Protected admin endpoints verify Google Sign-In ID tokens via zero-IAM `firebase-admin/auth` (`verifyIdToken()`) restricted to `ADMIN_EMAIL`.
3. **Ephemeral 60-Minute Session Tokens**: Before opening a WebSocket call, the browser requests a temporary signed token via `POST /api/sessions/token`. The server validates `siteId`, enforces rolling per-IP rate limits and `GLOBAL_DAILY_CALL_CAP`, and rejects unauthenticated or expired WebSocket connections with code `4001`.

#### Explicit Code Citations
| Architectural Layer | File Path & Symbol Citation | Description / Role |
| :--- | :--- | :--- |
| **Session Token Controller** | [`server/controllers/sessionController.ts`](./server/controllers/sessionController.ts) | `mintSessionToken`, `validateToken`, `RATE_LIMIT_WINDOW_MS` (60s), `MAX_TOKENS_PER_IP` (20). |
| **Session Token Routes** | [`server/routes/sessionRoutes.ts`](./server/routes/sessionRoutes.ts) | `POST /api/sessions/token`, `GET /api/sessions/validate`. |
| **Agency Settings Controller** | [`server/controllers/settingsController.ts`](./server/controllers/settingsController.ts) | `getGlobalSettings`, `saveGlobalApiKey`, `testApiKey`. |
| **Agency Settings Routes** | [`server/routes/settingsRoutes.ts`](./server/routes/settingsRoutes.ts) | `GET /api/settings`, `POST /api/settings/key`, `POST /api/settings/test`. |
| **Key Masking & Verification** | [`server/models/settingsModel.ts`](./server/models/settingsModel.ts) | `maskKey` (`AIzaSy...7Xq9`), `validateGeminiKey`, `saveGlobalKey`, `getGlobalKey`. |
| **Settings Modal UI** | [`client/src/components/GlobalSettingsModal.jsx`](./client/src/components/GlobalSettingsModal.jsx) | Secure modal to input agency API key, run live key test, and configure email credentials. |
| **Cloud Persistence** | Cloud Firestore Collection: `settings/global` | Encrypted/protected document storing agency-wide settings. |

---

### 8. 22-Point Telemetry & Diagnostics Suite

#### What It Does & How It Works
Voice applications depend on tight synchronization across browser hardware, network latency, WebSockets, AI APIs, and databases. The Diagnostics Suite executes 22 automated end-to-end tests across 5 categories to provide instant root-cause analysis:
1. **Browser Hardware & Audio Subsystem (5 Tests)**: Validates `AudioContext` availability, microphone hardware permission, 16kHz linear PCM resampling, audio worklet support, and speaker output routing.
2. **Network & REST API Connectivity (5 Tests)**: Checks server health check (`/api/health`), site list API, public configuration sanitizer, ephemeral session token minter, and rate-limit enforcement.
3. **AI Model & Voice Engine (4 Tests)**: Verifies Gemini API key resolution, TTS preview generation, Gemini Live WebSocket handshake, and voice persona model availability.
4. **Latency & Benchmarking (4 Tests)**: Measures ephemeral token round-trip latency, WebSocket ping-pong time, audio buffer jitter, and barge-in flush timing.
5. **Cloud Persistence Layer (4 Tests)**: Verifies Firestore read access, Firestore write/update permissions, security rules compliance, and lead capture sync.

#### Explicit Code Citations
| Architectural Layer | File Path & Symbol Citation | Description / Role |
| :--- | :--- | :--- |
| **Diagnostics Runner UI** | [`client/src/components/DiagnosticsPage.jsx`](./client/src/components/DiagnosticsPage.jsx) | `DIAGNOSTIC_TESTS` (22 test suite array), `runAllTests`, `runSingleCategory`, telemetry cards. |
| **System Health Controller** | [`server/controllers/systemController.ts`](./server/controllers/systemController.ts) | `getHealth` (`/api/health`), `getMetrics` (`/api/system/metrics`), `getDbStatus` (`/api/system/db`). |
| **System REST Routes** | [`server/routes/systemRoutes.ts`](./server/routes/systemRoutes.ts) | `GET /api/health`, `GET /api/system/metrics`, `GET /api/system/db`. |
| **Telemetry & Metrics Model** | [`server/models/metricsModel.ts`](./server/models/metricsModel.ts) | `recordCallMetric`, `getSystemMetrics`, system memory, active calls, and token counters. |
| **Cloud Persistence** | Cloud Firestore Collection: `metrics` | Stores historical call durations, latency logs, and error rates. |

---

---

## 🎙️ Real-Time Audio & AI Streaming Pipeline

```text
[Browser Microphone]
        │
        ▼ (44.1kHz / 48kHz Float32 raw browser audio)
[AudioContext / ScriptProcessor]
        │
        ▼ (Downsampling DSP: ratio-interpolated 16kHz Linear PCM16)
[WebSocket Client (Base64 Packets)]
        │
        ▼ (WSS /ws/live?siteId=xyz&token=abc)
[Node.js LiveVoiceService]
        │
        ▼ (Validate token, fetch agent prompt, attach submit_lead tool)
[@google/genai TypeScript SDK -> Gemini Live WebSockets]
        │
        ▼ (Gemini streams 24kHz Linear PCM16 audio chunks + text transcripts)
[Client LiveCallSession Queue]
        │
        ▼ (Dynamic Web Audio API timing schedule - zero gap clicks)
[5-Band Parametric EQ & Warmth DSP Chain]
        │
        ▼
[Speaker Output + Office Ambience Loop]
```

### Barge-In / Instant Interruption Handling
When the user speaks while the AI is responding:
1. The client detects mic energy above the noise gate threshold.
2. The server receives user audio and notifies the client with `interrupted: true`.
3. `liveCallSession.js` instantly invokes `stopAllQueuedAudioSources()` and flushes its playback schedule to ensure zero sound overlap.

---

## 🔄 End-to-End Data Flow

### 1. Initiating a Call
1. User clicks **"Start Live Call"** on the dashboard or website widget.
2. Client requests an ephemeral token: `POST /api/sessions/token { siteId }`.
3. Server validates site configuration, checks rolling 60-second rate limits, mints a token with 60-minute expiry, and returns `{ token, expiresIn }`.
4. Client requests browser microphone permission (`navigator.mediaDevices.getUserMedia`).
5. Client opens bidirectional WebSocket connection: `wss://your-backend.com/ws/live?siteId=xyz&token=abc`.

### 2. Audio Streaming & Live Conversation
1. Server validates token and pulls the agent profile from Firestore.
2. Server connects to the Gemini Live session using the `@google/genai` TypeScript SDK:
   - Voice selection: Puck, Charon, Aoede, etc.
   - Persona system prompt with FAQ guardrails.
   - Initial greeting prompt.
3. Microphone audio captured in browser is resampled to 16kHz PCM16, converted to Base64, and streamed through the WebSocket.
4. Incoming Gemini audio chunks (24kHz PCM16) are decoded and scheduled on the client's `AudioContext` timeline through the 5-band EQ.

### 3. Lead Capture & Outbound Alert
1. When the user provides contact information, Gemini calls `submit_lead`.
2. The server validates contact details, creates a new record in Firestore (`leads` collection), and records metrics.
3. The server triggers `resendService` to dispatch an HTML lead notification email via Resend to the agent's target address (with `replyTo` set to the caller's email).
4. The caller hears a confirmation response seamlessly from the agent.

---

## 📁 Repository & Directory Structure

```text
├── client/                               # Frontend React + Vite SPA
│   ├── public/                           # Static public assets
│   │   ├── _redirects                    # Netlify/Cloudflare SPA rewrite rule
│   │   ├── assets/                       # Background audio loops (.mp3)
│   │   └── widget/embed.js               # Standalone embed SDK for external websites
│   ├── src/
│   │   ├── components/                   # UI Page components & Modals
│   │   │   ├── ClientAgentsDirectory.jsx # Agency agent management directory
│   │   │   ├── AgentPurposePage.jsx      # System instructions & persona prompts
│   │   │   ├── VoiceStudioPage.jsx       # Studio 5-band EQ & ambience customizer
│   │   │   ├── WidgetCustomizer.jsx      # Real-time widget designer & sandbox
│   │   │   ├── EmbedIntegrationPage.jsx  # Snippets, HTML embed tags, SDK guide
│   │   │   ├── LeadGenerationPage.jsx    # Lead capture settings & email alerts
│   │   │   ├── LeadsInboxPage.jsx        # CRM inbox, status filters, CSV export
│   │   │   ├── DiagnosticsPage.jsx       # 22-point telemetry testing suite
│   │   │   ├── LiveCallModal.jsx         # In-browser interactive test call modal
│   │   │   ├── GlobalSettingsModal.jsx   # Agency BYAK key & email settings
│   │   │   └── CreateAgentModal.jsx      # Multi-step wizard to create new agents
│   │   ├── config/
│   │   │   └── api.js                    # Dynamic API_BASE_URL & WS_BASE_URL gateway
│   │   ├── services/
│   │   │   ├── liveCallSession.js        # Web Audio DSP & Gemini Live audio client
│   │   │   ├── voiceEngine.js            # 5-Band EQ builder & office ambience player
│   │   │   ├── telecomAudio.js           # Call-drop tones, hangup chimes
│   │   │   └── firebase.ts               # Firestore & Firebase Auth client singleton
│   │   ├── App.jsx                       # Root view orchestrator & navigation
│   │   ├── main.jsx                      # React entry point
│   │   └── index.css                     # Tailwind CSS entry point
│   ├── package.json                      # Standalone frontend dependencies & scripts (Vite 8)
│   ├── vite.config.ts                    # Local proxy (/api, /ws -> port 3000) & SPA build
│   ├── tsconfig.json                     # Client TypeScript configuration
│   └── .env.example                      # Client environment variables documentation
│
├── server/                               # Backend Node.js / Express / WSS
│   ├── package.json                      # Standalone backend deps, esbuild & Cloud Run gcp-build
│   ├── tsconfig.json                     # Server TypeScript configuration
│   ├── .gcloudignore                     # Cloud Run source deployment exclusions
│   ├── .env.example                      # Server environment variables template
│   ├── app.ts                            # Express app, strict CLIENT_URL CORS, static assets
│   ├── index.ts                          # Server entry point, HTTP server, WSS gateway
│   ├── config/
│   │   ├── env.ts                        # PORT binding, Gemini & Resend environment resolution
│   │   └── firebase.ts                   # Env-first Firestore connector with JSON fallback
│   ├── controllers/
│   │   ├── siteController.ts             # CRUD operations for agent profiles
│   │   ├── sessionController.ts          # Ephemeral token minter & rate limits
│   │   ├── leadController.ts             # Live lead capture, Resend config & email triggers
│   │   ├── presetController.ts           # Vocal equalization presets
│   │   ├── previewController.ts          # Instant TTS voice preview synthesis
│   │   ├── settingsController.ts         # Global agency BYAK key manager
│   │   ├── systemController.ts           # /api/health and environment metrics
│   │   └── widgetController.ts           # Delivers /widget/embed.js script
│   ├── models/
│   │   ├── siteModel.ts                  # Site data structures & Firestore sync
│   │   ├── leadModel.ts                  # Lead schemas & Firestore persistence
│   │   ├── settingsModel.ts              # Global key storage & masking
│   │   ├── presetModel.ts                # Audio EQ preset definitions
│   │   └── metricsModel.ts               # Rolling 60s rate limits & session counters
│   ├── routes/                           # Express route definitions
│   │   ├── siteRoutes.ts
│   │   ├── sessionRoutes.ts
│   │   ├── leadRoutes.ts
│   │   ├── presetRoutes.ts
│   │   ├── previewRoutes.ts
│   │   ├── settingsRoutes.ts
│   │   ├── systemRoutes.ts
│   │   └── widgetRoutes.ts
│   ├── scripts/
│   │   └── copy-assets.mjs               # Copies widget & audio assets into dist/public
│   └── services/
│       ├── liveVoiceService.ts           # Gemini Live bi-directional WSS engine
│       └── resendService.ts              # Resend transactional email dispatcher + Reply-To
│
├── .vscode/                              # VS Code tasks, launch debugger & extensions
├── .env.example                          # Unified environment variables template
├── DEPLOYMENT_SEPARATE.md                # Zero-Docker GCP (Firebase Hosting + Cloud Run) guide
├── firebase.json                         # Firebase Hosting (client/dist) + Firestore rules
├── .firebaserc                           # Default Firebase project alias
├── firebase-applet-config.json           # Fallback Firebase project identifiers
├── firestore.rules                       # Firestore security rules
├── package.json                          # Root workspace convenience scripts & dependencies
├── tsconfig.json                         # Root TypeScript compiler configuration
└── vite.config.ts                        # Root Vite SPA configuration
```

---

## 🔐 Security, BYAK & Ephemeral Session Tokens

1. **Client-Side Key Immunity**:
   - The frontend never has access to the raw `GEMINI_API_KEY` or `RESEND_API_KEY`.
   - All voice and email dispatches execute server-side.
2. **Ephemeral Session Tokens (`/api/sessions/token`)**:
   - Every live call session requires an ephemeral token with a 60-minute time-to-live.
   - The token is cryptographically generated and stored with timestamp validation.
   - Expired or malformed tokens result in immediate WebSocket termination (`code: 4001`).
3. **Rolling Rate-Limiting**:
   - Built-in rolling 60-second window tracker limits concurrent call attempts per IP/site to prevent API quota exhaustion.
4. **Strict `CLIENT_URL` CORS Isolation**:
   - In production, dashboard/CRM/settings endpoints enforce strict origin matching against `CLIENT_URL` (e.g. `https://your-project.web.app`), while public embed script endpoints (`/widget/*`, `/api/sites/:id/public-config`, `/api/sessions/token`) remain open for external client websites.

---

## ⚡ Developer Quickstart & Local Setup (VS Code Two-Terminal Workflow)

### Prerequisites
- **Node.js**: v20.x or v22.x LTS installed.
- **npm**: v10+ installed.
- A free **Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey) and a **Resend API Key** from [Resend](https://resend.com).

### 1. Install Standalone Dependencies
Open two terminals in VS Code:
```bash
# Terminal 1 (Backend)
cd server && npm install

# Terminal 2 (Frontend)
cd client && npm install
```

### 2. Configure Environment Variables
Copy the `.env.example` files in both directories:
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
In `server/.env`, set your keys:
```env
GEMINI_API_KEY="AIzaSyYourActualApiKeyHere"
GEMINI_LIVE_MODEL="gemini-4-live"
GEMINI_TTS_MODEL="gemini-3.8-flash-lite-tts"
GEMINI_TEXT_MODEL="gemini-helium"
ADMIN_EMAIL="villanvillan073@gmail.com"
GLOBAL_DAILY_CALL_CAP=150
RESEND_API_KEY="re_YourResendApiKeyHere"
RESEND_FROM_NAME="AutomateMind Agency"
RESEND_FROM_EMAIL="onboarding@resend.dev"
PORT=3000
NODE_ENV=development
STANDALONE_BACKEND=true
CLIENT_URL="http://localhost:5173,http://localhost:3000"
```

### 3. Run Both Terminals (or Press `F5` in VS Code)
```bash
# Terminal 1 (Express + WebSockets on port 3000)
cd server && npm run dev

# Terminal 2 (Vite React SPA on port 5173 with proxy to port 3000)
cd client && npm run dev
```
Open `http://localhost:5173` in your browser!

### 4. Verify System Health
```bash
curl http://localhost:3000/api/health
```

---

## 🚀 Independent GCP Deployment (Zero Dockerfile)

### Backend Deployment (`server/` → Google Cloud Run via Buildpacks)
- Deploys directly from `server/` using `gcloud run deploy --source .` with **GCP Secret Manager** (`GEMINI_API_KEY`, `RESEND_API_KEY`), `--timeout=3600`, `--session-affinity`, and strict `CLIENT_URL` CORS.

### Frontend Deployment (`client/` → Firebase Hosting)
- Build standalone SPA (`cd client && VITE_API_URL=https://your-cloud-run-url npm run build`) and deploy via `firebase deploy --only hosting`.

*For exact step-by-step gcloud and Firebase CLI commands, see [`DEPLOYMENT_SEPARATE.md`](./DEPLOYMENT_SEPARATE.md).*

---

## 🩺 Troubleshooting & Diagnostics Suite

Whenever you modify audio code, prompts, or API endpoints, open the **Diagnostics** tab in the dashboard. The built-in automated test suite runs 22 comprehensive checks:
1. **Microphone Access**: Tests browser audio capture and permissions.
2. **AudioWorklet / DSP Resampler**: Verifies downsampling to 16kHz PCM integer arrays.
3. **REST API Health**: Confirms `/api/health`, `/api/sites`, and `/api/settings`.
4. **Token Minter**: Tests minting an ephemeral token.
5. **Gemini Live Handshake**: Opens a temporary WebSocket and validates bidirectional audio streaming.
6. **Firestore Persistence**: Tests real-time read and write operations.
