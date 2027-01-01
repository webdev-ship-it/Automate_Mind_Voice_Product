# AutomateMind Voice Engine - Comprehensive Feature Explanation & External Tooling Manual (`explanation.md`)

> **The Definitive Engineering & Architecture Guide**  
> This document explains **why** every feature in the AutomateMind platform was implemented, **what** external tools, APIs, and libraries are utilized, **why** those specific tools were chosen over alternatives, **how to acquire and configure** each external tool (portals, accounts, keys, console click-paths, environment variables), and **exact code citations** across the project folders.

---

## 📑 Table of Contents

1. [Architectural Overview & Global External Stack](#-architectural-overview--global-external-stack)
2. [Feature 1: Multi-Agent Agency Directory & Tenant Lifecycle Management](#feature-1-multi-agent-agency-directory--tenant-lifecycle-management)
3. [Feature 2: Business Purpose, Persona Directives & Knowledge Base Guardrails](#feature-2-business-purpose-persona-directives--knowledge-base-guardrails)
4. [Feature 3: Voice Studio, 5-Band Parametric DSP Equalizer & Call Center Ambience](#feature-3-voice-studio-5-band-parametric-dsp-equalizer--call-center-ambience)
5. [Feature 4: Bi-Directional Low-Latency Streaming, 16kHz Resampling & Instant Barge-In](#feature-4-bi-directional-low-latency-streaming-16khz-resampling--instant-barge-in)
6. [Feature 5: Automated In-Call Tool Calling, Live Lead Capture CRM & Instant Email Alerts](#feature-5-automated-in-call-tool-calling-live-lead-capture-crm--instant-email-alerts)
7. [Feature 6: Standalone Zero-Dependency Embed SDK & Interactive Widget Customizer](#feature-6-standalone-zero-dependency-embed-sdk--interactive-widget-customizer)
8. [Feature 7: Bring-Your-Own-API-Key (BYAK), Security Masking & Ephemeral Session Tokens](#feature-7-bring-your-own-api-key-byak-security-masking--ephemeral-session-tokens)
9. [Feature 8: 22-Point Telemetry & Diagnostics Telemetry Suite](#feature-8-22-point-telemetry--diagnostics-telemetry-suite)
10. [Global External Tooling Acquisition Index](#-global-external-tooling-acquisition-index)

---

## 🏛️ Architectural Overview & Global External Stack

AutomateMind is a full-stack, decoupled AI voice telephony and web telephony engine designed for agency operators and enterprise client deployments. The platform bridges client-side hardware digital signal processing (Web Audio API) directly to Google Cloud neural speech models via bi-directional WebSockets.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                 CLIENT LAYER (Browser / React)                         │
│                                                                                        │
│  ┌───────────────────────┐   ┌──────────────────────────┐   ┌────────────────────────┐ │
│  │   Agency Dashboard    │   │   Voice Studio & DSP     │   │   Standalone Embed     │ │
│  │   (Agents / Leads CRM)│   │  (5-Band EQ / Ambience)  │   │   Widget (/embed.js)   │ │
│  └───────────┬───────────┘   └────────────┬─────────────┘   └───────────┬────────────┘ │
│              │                            │                             │              │
│              ▼                            ▼                             ▼              │
│  ┌───────────────────────┐   ┌──────────────────────────┐   ┌────────────────────────┐ │
│  │ Tailwind CSS v4       │   │ Web Audio API (Hardware) │   │ Vanilla JS Shadow DOM  │ │
│  │ Lucide React Icons    │   │ 16kHz Resampler PCM16    │   │ Canvas Waveform Visual │ │
│  └───────────┬───────────┘   └────────────┬─────────────┘   └───────────┬────────────┘ │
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

## Feature 1: Multi-Agent Agency Directory & Tenant Lifecycle Management

### 1. Why It Was Implemented
In agency voice operations, an agency serves multiple client companies (e.g., *Apex Roofing*, *Downtown Dental Clinic*, *Harbor Law Group*). Each client business has entirely different objectives, operating hours, pricing structures, voice personas, and embed widget aesthetics.
- **The Problem**: Legacy bots force operators into a single global configuration or require launching entirely separate server instances for each client.
- **The Solution**: The Multi-Agent Directory implements complete tenant isolation (`siteId`). It enables operators to view all client agents, check their operational health, deep-clone high-performing configurations (copying prompts, voice pitch, EQ curves, greetings, and widget styles), and delete decommissioned bots instantly without server restarts.

### 2. External Tools, APIs & Libraries Used
- **Google Cloud Firestore (`@google-cloud/firestore` / `firebase`)**: Multi-tenant document database storing agent configurations under the `sites` collection.
- **React 19 (`react`, `react-dom`)**: Modern concurrent frontend UI rendering dynamic agent cards and state transitions.
- **Tailwind CSS v4 (`@tailwindcss/vite`)**: Modern CSS framework for agency dashboards with zero custom CSS bloat.
- **Lucide React (`lucide-react`)**: High-clarity vector UI icons for status badges, search bars, and action menus.

### 3. Why Each Tool Was Chosen
- **Google Cloud Firestore**: Provides schemaless JSON persistence with sub-50ms document reads. When thousands of external callers visit embedded sites simultaneously, Firestore handles massive concurrent read spikes automatically without connection pooling limits.
- **React 19 & Tailwind v4**: Delivers instant reactivity for real-time search filtering across hundreds of agent profiles with zero UI stutter.
- **Lucide React**: Clean, accessible SVGs with tree-shaking that keep initial bundle sizes minimal.

### 4. How to Acquire & Setup
1. **Google Cloud / Firebase Console**:
   - Navigate to [https://console.firebase.google.com](https://console.firebase.google.com) or [https://console.cloud.google.com](https://console.cloud.google.com).
   - Create a project or select your existing project.
   - Click **Build** → **Firestore Database** → **Create Database** (choose **Native Mode**).
   - Set region to `us-central1` or your nearest region.
2. **Environment Variables**:
   - If deploying on Google Cloud (Cloud Run / AI Studio), Firestore authenticates automatically via Application Default Credentials (ADC).
   - For standalone clouds (Render/Railway), provide `FIREBASE_PROJECT_ID` or service account credentials in `server/.env`.

### 5. Code Citations in Project Folders
| Layer | File Path & Function Citation | Description / Role |
| :--- | :--- | :--- |
| **Frontend UI** | [`client/src/components/ClientAgentsDirectory.jsx`](./client/src/components/ClientAgentsDirectory.jsx)<br>• `fetchSites()`<br>• `handleDuplicate()`<br>• `handleDelete()` | Agency dashboard grid, search filtering, duplicate/delete operations. |
| **Frontend Modal** | [`client/src/components/CreateAgentModal.jsx`](./client/src/components/CreateAgentModal.jsx)<br>• `handleCreateAgent()` | Wizard capturing business niche, name, voice selection, and initial directives. |
| **Backend Controller** | [`server/controllers/siteController.ts`](./server/controllers/siteController.ts)<br>• `getAllSites`<br>• `getSiteById`<br>• `createSite`<br>• `updateSite`<br>• `deleteSite` | Validates agent payloads, handles deep cloning, and executes CRUD logic. |
| **Backend REST Routes** | [`server/routes/siteRoutes.ts`](./server/routes/siteRoutes.ts)<br>• `GET /api/sites`<br>• `POST /api/sites`<br>• `PUT /api/sites/:id`<br>• `DELETE /api/sites/:id` | Express router endpoints dispatching to siteController handlers. |
| **Data Model & Schema** | [`server/models/siteModel.ts`](./server/models/siteModel.ts)<br>• `SiteConfig` interface<br>• `DEFAULT_SITE_CONFIG`<br>• `saveSiteConfig()`<br>• `listAllSites()` | Data contract and Firestore driver methods for agent storage. |
| **Database Collection** | Cloud Firestore Collection: `sites` | Document Key: `siteId` (e.g., `default`, `apex-roofing`). |

---

## Feature 2: Business Purpose, Persona Directives & Knowledge Base Guardrails

### 1. Why It Was Implemented
AI voice agents must never go "off the rails," invent fabricated company policies, or behave unnaturally when handling customer objections.
- **The Problem**: Generic system prompts cause conversational drifting, hallucinated pricing, and unnatural turn openings where the AI remains silent until spoken to.
- **The Solution**: The Business Purpose engine structures prompts into four distinct operational layers:
  1. **Persona & Goal Directives**: Rules governing tone, permitted topics, objection handling, and appointment booking.
  2. **Immediate Welcome Greeting**: Audio synthesized and delivered the millisecond the call connects.
  3. **Structured FAQ Guardrails**: Verified domain knowledge injected into context.
  4. **Isolated Client BYAK**: Binding client-specific Gemini keys so agencies don't absorb client inference costs.

### 2. External Tools, APIs & Libraries Used
- **Google Gen AI TypeScript SDK (`@google/genai`)**: Supplies the official `systemInstruction` interface for the Gemini neural model.
- **Google Cloud Firestore**: Persists prompts, greetings, and FAQ knowledge lists under `sites/{siteId}`.

### 3. Why Each Tool Was Chosen
- **`@google/genai` TypeScript SDK**: The modern official SDK from Google provides native `systemInstruction` support. Unlike legacy prompt stuffing, instructions are treated as high-priority behavioral invariants by the neural model.

### 4. How to Acquire & Setup
1. **Google AI Studio API Key**:
   - Go to [https://aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey).
   - Sign in with your Google account.
   - Click **Create API Key** and copy the resulting string (starts with `AIzaSy...`).
2. **Configuration in App**:
   - Paste into `/.env` or `server/.env` as `GEMINI_API_KEY=AIzaSy...`
   - Alternatively, operators can configure site-specific keys directly inside the Agent Purpose UI.

### 5. Code Citations in Project Folders
| Layer | File Path & Function Citation | Description / Role |
| :--- | :--- | :--- |
| **Frontend UI View** | [`client/src/components/AgentPurposePage.jsx`](./client/src/components/AgentPurposePage.jsx)<br>• `handleSave()`<br>• `handleTestGreeting()` | Directives editor, greeting audio previewer, FAQ knowledge item manager. |
| **Backend Controller** | [`server/controllers/siteController.ts`](./server/controllers/siteController.ts)<br>• `updateSite` | Persists prompt directives, greetings, and knowledge pairs to database. |
| **Data Model Fields** | [`server/models/siteModel.ts`](./server/models/siteModel.ts)<br>• `SiteConfig.systemInstructions`<br>• `SiteConfig.greeting`<br>• `SiteConfig.knowledgeFaqs` | Schema definitions governing prompts and knowledge lists. |
| **AI Session Bridge** | [`server/services/liveVoiceService.ts`](./server/services/liveVoiceService.ts)<br>• `attachLiveVoiceService()` | Injects `systemInstruction: { parts: [{ text: effectiveInstruction }] }` into live stream. |

---

## Feature 3: Voice Studio, 5-Band Parametric DSP Equalizer & Call Center Ambience

### 1. Why It Was Implemented
Standard synthetic text-to-speech sounds sterile, flat, and robotic. When callers hear absolute digital silence between turns, they immediately recognize the bot as synthetic and hang up.
- **The Problem**: Robotic vocal tone, lack of telephony intelligibility, and artificial "dead silence."
- **The Solution**: AutomateMind routes all audio through an authentic hardware-grade Web Audio API processing chain:
  - **10+ Gemini Voice Personas**: High-expressiveness neural voices (*Puck, Charon, Aoede, Fenrir, Kore, Leda, Orus, Zephyr*).
  - **5-Band Parametric Equalizer**: Low shelf (100Hz), Low-mid (400Hz), Mid (1000Hz), High-mid (3000Hz), High shelf (8000Hz).
  - **Warmth Shaper**: Algorithmic `WaveShaperNode` applying even-harmonic saturation simulating tube preamps.
  - **Call Center Ambience Simulator**: Seamlessly loops authentic office background noise (`office_background_noise_b58532d6.mp3`) at 1%–100% volume to recreate a real human call center environment.

### 2. External Tools, APIs & Libraries Used
- **Web Audio API (`window.AudioContext`, `BiquadFilterNode`, `WaveShaperNode`, `GainNode`)**: Native browser hardware audio DSP.
- **Express Static Engine (`express.static`)**: Delivers high-bitrate audio assets (`/assets/*.mp3`) directly from server storage.
- **Google Gen AI TTS Preview Engine**: Synthesizes rapid audio previews when testing voice profiles.

### 3. Why Each Tool Was Chosen
- **Client-Side Web Audio API**: Operates on client hardware at 0ms network latency. Applying equalizer filters on the server would require heavy CPU/GPU DSP transcoding nodes. Running in the browser costs $0 in server compute.
- **Native Gemini Voices**: Built into the `@google/genai` Live API, providing emotional inflection and breath pauses without third-party TTS subscriptions (saving $0.15/minute compared to ElevenLabs).

### 4. How to Acquire & Setup
1. **Web Audio API**:
   - Native standard supported across all modern browsers (Chrome, Edge, Safari, Firefox). Zero external accounts or npm packages required.
2. **Ambience MP3 Audio**:
   - High-fidelity ambient office loop asset is pre-bundled in `client/public/assets/office_background_noise_b58532d6.mp3` and served via Express on `/assets`.

### 5. Code Citations in Project Folders
| Layer | File Path & Function Citation | Description / Role |
| :--- | :--- | :--- |
| **Frontend UI View** | [`client/src/components/VoiceStudioPage.jsx`](./client/src/components/VoiceStudioPage.jsx)<br>• `applyPreset()`<br>• `testEqualizer()` | Interactive 5-band slider rack, voice persona picker, ambience volume dial. |
| **DSP Audio Engine** | [`client/src/services/voiceEngine.js`](./client/src/services/voiceEngine.js)<br>• `buildDspChain()`<br>• `realOfficeAmbience()`<br>• `playAudioThroughDsp()` | Configures `BiquadFilterNode` cascade, `WaveShaperNode`, and ambient audio gain. |
| **Preset Constants** | [`client/src/constants/presets.js`](./client/src/constants/presets.js)<br>• `VOCAL_PRESETS` | Pre-engineered presets: Warm Studio, FM Radio, Crisp Telephony, Intimate Podcaster. |
| **Backend Audio Controller**| [`server/controllers/previewController.ts`](./server/controllers/previewController.ts)<br>• `generateVoicePreview()` | Synthesizes immediate audio samples for real-time auditioning. |
| **Backend Presets API** | [`server/controllers/presetController.ts`](./server/controllers/presetController.ts)<br>• `getPresets()`, `savePreset()` | REST endpoints (`GET/POST /api/presets`) persisting user audio presets in Firestore. |
| **Static Audio Asset** | [`client/public/assets/office_background_noise_b58532d6.mp3`](./client/public/assets/office_background_noise_b58532d6.mp3) | 48kHz audio loop simulating realistic human office environment. |

---

## Feature 4: Bi-Directional Low-Latency Streaming, 16kHz Resampling & Instant Barge-In

### 1. Why It Was Implemented
Traditional conversational voice bots use a 3-step sequential chain:
`Speech-to-Text (Whisper) ➔ Text Prompt (GPT-4) ➔ Text-to-Speech (ElevenLabs)`
- **The Problem**: This sequential chain causes 3 to 6 seconds of latency. Furthermore, if the caller tries to speak while the bot is talking, the bot cannot hear them and keeps babbling over the caller.
- **The Solution**: AutomateMind uses Google Gemini Live bi-directional WebSocket streaming:
  - **Sub-500ms Voice-to-Voice Latency**: Direct neural audio streaming.
  - **16kHz Hardware Resampling**: Resamples browser 44.1kHz/48kHz audio down to Linear PCM16 before transmission.
  - **Instant Barge-In**: When the caller interrupts, Gemini emits `interrupted: true`, and the client terminates all playing audio buffer sources in under 10 milliseconds.

### 2. External Tools, APIs & Libraries Used
- **Google Gen AI Live API (`gemini-4-live` / `gemini-3.8-live` via `@google/genai`)**: Real-time multi-modal streaming model (with `gemini-3.8-flash-lite-tts` for TTS previews and `gemini-helium` for key tests/helpers).
- **WebSocket Protocol & `ws` Library (`ws`, `@types/ws`)**: High-throughput, bi-directional socket communication.
- **Web Audio API (`ScriptProcessorNode` / `AudioContext`)**: Downsamples microphone audio to 16kHz PCM16 in real time.

### 3. Why Each Tool Was Chosen
- **Gemini Live API**: Unlike standard REST LLMs that process completed turns, Gemini Live streams audio chunks incrementally over persistent sockets. The neural model hears human inflections directly without transcription errors.
- **`ws` for Node.js**: The fastest, most battle-tested WebSocket implementation in the Node.js ecosystem, consuming minimal memory per active socket connection.

### 4. How to Acquire & Setup
1. **Gemini Live Access**:
   - Access is included with the Google Gemini API key from [https://aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey).
   - Ensure the server `.env` includes `GEMINI_API_KEY=AIzaSy...`.
2. **Node.js WebSocket (`ws`)**:
   - Installed via `npm install ws` (already in `package.json`).

### 5. Code Citations in Project Folders
| Layer | File Path & Function Citation | Description / Role |
| :--- | :--- | :--- |
| **Client Streaming Engine** | [`client/src/services/liveCallSession.js`](./client/src/services/liveCallSession.js)<br>• `downsampleTo16kHzPCM()`<br>• `_startMicStreaming()`<br>• `_flushScheduledAudio()`<br>• `_handleIncomingServerMessage()` | Resamples mic audio to 16kHz PCM16, manages WebSocket state, flushes audio buffers on interruption. |
| **Interactive Call Modal** | [`client/src/components/LiveCallModal.jsx`](./client/src/components/LiveCallModal.jsx) | In-app call sandbox, audio waveform canvas animation, mute/hangup controls. |
| **Telephony Audio Chimes** | [`client/src/services/telecomAudio.js`](./client/src/services/telecomAudio.js)<br>• `playCallTone()`<br>• `playHangupChime()` | Dual-tone multi-frequency (DTMF) dial tones and call disconnect audio chimes. |
| **Server Live Bridge** | [`server/services/liveVoiceService.ts`](./server/services/liveVoiceService.ts)<br>• `attachLiveVoiceService()`<br>• `verifySessionToken()`<br>• `ai.aio.liveStream()` | Bridges client WebSockets to `@google/genai` Live Session, handles tool execution. |
| **WebSocket Server Gateway**| [`server/index.ts`](./server/index.ts) | Attaches `WebSocketServer` instance to HTTP server listening on `/ws/live`. |
| **Dynamic Gateway Config** | [`client/src/config/api.js`](./client/src/config/api.js)<br>• `WS_BASE_URL` | Automatically calculates `wss://` or `ws://` URL based on host location or `VITE_API_URL`. |

---

## Feature 5: Automated In-Call Tool Calling, Live Lead Capture CRM & Instant Email Alerts

### 1. Why It Was Implemented
The primary commercial objective of business voice agents is generating high-intent leads and booking appointments.
- **The Problem**: Human operators waste hours manually transcribing calls or entering lead details into CRMs. Traditional voice bots require post-call transcription analysis, which delays email alerts by minutes or hours.
- **The Solution**: AutomateMind equips the AI with an autonomous `submit_lead` structured tool declaration. During live conversation, the moment the caller speaks their name, telephone, email, or service request, the model invokes `submit_lead` mid-sentence. The server intercepts the call, writes the lead to Cloud Firestore, and immediately dispatches a reliable HTML alert email via **Resend** (`resendService.ts`) with automatic caller `Reply-To` headers—never failing due to expiring OAuth sessions.

### 2. External Tools, APIs & Libraries Used
- **Gemini Structured Function Calling (`tools: [{ functionDeclarations: [...] }]`)**: Real-time tool invocation within the Live API stream.
- **Resend (`resend` Node.js SDK)**: Modern, developer-first transactional email delivery engine supporting both `.env` / **GCP Secret Manager** secrets and **Global Settings UI** configuration (`settings/resend`).
- **Google Cloud Firestore**: Persists captured leads under the `leads` collection and synced Resend sender settings under `settings/resend`.

### 3. Why Each Tool Was Chosen
- **Gemini Function Calling**: The Live API executes tool calling natively in-stream. The model does not hang up or stutter; it sends the structured JSON payload to the server while seamlessly continuing the conversation.
- **Resend SDK**: Unlike browser-dependent Gmail OAuth tokens that expire frequently and silently drop alerts, Resend uses a persistent server-side API key (`re_...`), provides instant `onboarding@resend.dev` free-tier sending for `"AutomateMind Agency"` (upgradable to any custom verified domain), and supports native `replyTo` headers pointing straight to the captured caller's email address.

### 4. How to Acquire & Setup
1. **Resend Account & API Key**:
   - Visit [https://resend.com](https://resend.com) and create a free account (3,000 emails/month free tier).
   - Navigate to **API Keys** → **Create API Key** and copy the key (`re_...`).
2. **Configure in Server or Dashboard**:
   - **Environment / GCP Secret Manager**: Set `RESEND_API_KEY=re_...`, `RESEND_FROM_NAME="AutomateMind Agency"`, and `RESEND_FROM_EMAIL="onboarding@resend.dev"` (or your verified domain address).
   - **Global Settings UI**: Alternatively open **Global Settings → Resend Email Delivery**, paste your `RESEND_API_KEY`, click **Test Key**, customize sender identity, and save directly to Cloud Firestore.

### 5. Code Citations in Project Folders
| Layer | File Path & Function Citation | Description / Role |
| :--- | :--- | :--- |
| **Gemini Tool Declaration** | [`server/services/liveVoiceService.ts`](./server/services/liveVoiceService.ts)<br>• `leadToolDeclaration`<br>• `handleLeadToolCall()` | Defines JSON schema for `submit_lead`, extracts parameters, and replies with success status. |
| **Backend Lead & Email Controller** | [`server/controllers/leadController.ts`](./server/controllers/leadController.ts)<br>• `getLeads`, `createLead`, `updateLeadStatus`, `deleteLead`<br>• `getEmailStatus`, `testResendKey`, `saveResendConfig` | CRUD operations for captured leads plus `/api/email/*` Resend management endpoints. |
| **Backend REST Routes** | [`server/routes/leadRoutes.ts`](./server/routes/leadRoutes.ts)<br>• `GET /api/leads`, `POST /api/leads`, `POST /api/leads/test-email`<br>• `GET /api/email/status`, `PUT /api/email/config`, `POST /api/email/test-key` | Express endpoints powering the CRM inbox and Resend delivery configuration. |
| **Lead Model & Persistence**| [`server/models/leadModel.ts`](./server/models/leadModel.ts)<br>• `Lead` interface<br>• `saveLead()`<br>• `fetchLeadsBySite()` | Firestore database driver methods saving caller name, phone, email, summary, and urgency. |
| **Resend Alert Engine** | [`server/services/resendService.ts`](./server/services/resendService.ts)<br>• `sendLeadAlertEmail()`<br>• `saveResendConfig()`<br>• `testResendApiKey()` | Formats and sends HTML lead alerts with `replyTo: lead.callerEmail` and masked key security. |
| **Frontend Leads CRM View** | [`client/src/components/LeadsInboxPage.jsx`](./client/src/components/LeadsInboxPage.jsx) | Interactive lead management table, status tag selector (`New`, `Contacted`, `Converted`), CSV export. |
| **Alert & Global Settings UI** | [`client/src/components/LeadGenerationPage.jsx`](./client/src/components/LeadGenerationPage.jsx)<br>[`client/src/components/GlobalSettingsModal.jsx`](./client/src/components/GlobalSettingsModal.jsx) | Destination email setup, qualification rules, live Resend API key & sender configuration. |
| **Database Collection** | Cloud Firestore Collections: `leads`, `settings/resend` | Stores captured caller leads and encrypted/synced agency Resend sender settings. |

---

## Feature 6: Standalone Zero-Dependency Embed SDK & Interactive Widget Customizer

### 1. Why It Was Implemented
Agency clients use diverse website builders (WordPress, Webflow, Shopify, Wix, Squarespace, custom PHP, HTML).
- **The Problem**: Third-party website owners cannot install React packages, build tools, or complex dependencies. If an embed widget introduces CSS collisions, it can break the client's host website layout.
- **The Solution**: AutomateMind provides a standalone, zero-dependency client SDK delivered via `GET /widget/embed.js`:
  - **Single Script Tag**: Injected via one line of HTML.
  - **Isolated Shadow DOM**: Zero CSS collisions with host site styles.
  - **Interactive Widget Customizer**: A live visual sandbox in the agency dashboard allowing operators to customize colors, position, avatars, and auto-open behavior with immediate code snippet generation.

### 2. External Tools, APIs & Libraries Used
- **Vanilla JavaScript (ES6+)**: Self-contained script running natively in all browsers without React or bundlers.
- **Shadow DOM & CSS-in-JS**: Encapsulates widget styles from the host page.
- **Express Static Delivery (`server/controllers/widgetController.ts`)**: Serves `embed.js` with cached HTTP headers and CORS headers.

### 3. Why Each Tool Was Chosen
- **Vanilla JavaScript**: Guarantees zero installation overhead for host sites. At under 15KB compressed, it loads instantly without impacting host site Google Core Web Vitals or SEO scores.

### 4. How to Acquire & Setup
1. **Self-Hosted Script**:
   - The embed script is automatically compiled and hosted by your backend server at `https://your-backend.com/widget/embed.js`.
2. **Embedding on Client Websites**:
   - Paste the following snippet into the client's website `<head>` or before `</body>`:
   ```html
   <script src="https://your-backend.com/widget/embed.js" data-site-id="default" defer></script>
   ```

### 5. Code Citations in Project Folders
| Layer | File Path & Function Citation | Description / Role |
| :--- | :--- | :--- |
| **Standalone Embed SDK** | [`client/public/widget/embed.js`](./client/public/widget/embed.js)<br>• `AutomateMindWidget`<br>• `init()`<br>• `createDOMElements()`<br>• `startCall()` | Complete vanilla client: creates UI buttons, modal, handles mic, 16kHz DSP, and connects to `/ws/live`. |
| **Backend Script Handler** | [`server/controllers/widgetController.ts`](./server/controllers/widgetController.ts)<br>• `serveWidgetScript()`<br>• `getWidgetConfig()` | Serves `embed.js` script and delivers dynamic site branding configs (`/widget/config/:siteId`). |
| **Backend Widget Routes** | [`server/routes/widgetRoutes.ts`](./server/routes/widgetRoutes.ts)<br>• `GET /widget/embed.js`<br>• `GET /widget/config/:siteId` | Express routes for script delivery and JSON theme configuration. |
| **Visual Customizer UI** | [`client/src/components/WidgetCustomizer.jsx`](./client/src/components/WidgetCustomizer.jsx) | Live visual sandbox: color pickers, position toggles, avatar selectors, live test frame. |
| **Integration Guide UI** | [`client/src/components/EmbedIntegrationPage.jsx`](./client/src/components/EmbedIntegrationPage.jsx) | Copy-to-clipboard HTML snippet generator and CMS integration guides. |

---

## Feature 7: Bring-Your-Own-API-Key (BYAK), Security Masking & Ephemeral Session Tokens

### 1. Why It Was Implemented
Exposing raw Gemini API keys in client-side JavaScript is a catastrophic security vulnerability: malicious actors can scrape the key and run unauthorized models, billing thousands of dollars to the agency.
- **The Problem**: Public widgets on the web must communicate with Gemini without exposing master API keys.
- **The Solution**: AutomateMind enforces a zero-leakage security boundary:
  - **Three-Tier Key & Model Failover**: Agent Primary ➔ Agent Backup ➔ Global Override (`settings/global`) / `.env` Tier 3 (`GEMINI_API_KEY`, `GEMINI_LIVE_MODEL`, `GEMINI_TTS_MODEL`, `GEMINI_TEXT_MODEL`). All failovers are recorded (secret-free) in `aiLogs` (200-entry auto-cap + **Delete All**).
  - **Key Masking & Single-Admin Auth**: Keys are never transmitted in plaintext (masked as `AIzaSy...7Xq9`), and admin routes verify Firebase Auth ID tokens locked to `ADMIN_EMAIL`.
  - **60-Minute Ephemeral Tokens**: Callers must request a temporary signed session token (`POST /api/sessions/token`) before initiating a call.
  - **IP Rate Limiting & Daily Cap**: Enforces rolling 60-second IP limits plus `GLOBAL_DAILY_CALL_CAP` to protect free-tier quotas.

### 2. External Tools, APIs & Libraries Used
- **Node.js `crypto` Module**: Built-in cryptographic engine used for secure random byte token generation (`crypto.randomBytes(32).toString('hex')`) and SHA-256 fingerprinting.
- **Google Cloud Firestore**: Persists masked global settings under `settings/global`.

### 3. Why Each Tool Was Chosen
- **Node.js Native `crypto`**: Zero external dependencies, high entropy, and microsecond signing performance.
- **In-Memory Rolling Rate Limiter**: Sub-millisecond lookup latency without requiring an external Redis instance for single-node deployments.

### 4. How to Acquire & Setup
1. **Acquire Master Gemini Key**:
   - Obtain from [https://aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey).
2. **Configure in System**:
   - Provide in `.env` as `GEMINI_API_KEY`.
   - Alternatively, open the **Global Settings Modal** in the dashboard and paste the key. The server validates the key against Gemini before persisting it securely in Firestore.

### 5. Code Citations in Project Folders
| Layer | File Path & Function Citation | Description / Role |
| :--- | :--- | :--- |
| **Session Token Controller**| [`server/controllers/sessionController.ts`](./server/controllers/sessionController.ts)<br>• `mintSessionToken()`<br>• `validateToken()`<br>• `RATE_LIMIT_WINDOW_MS` | Mints 60-minute cryptographic tokens and enforces rolling IP rate limits. |
| **Session Routes** | [`server/routes/sessionRoutes.ts`](./server/routes/sessionRoutes.ts)<br>• `POST /api/sessions/token`<br>• `GET /api/sessions/validate` | Endpoints for minting and validating temporary tokens. |
| **Global Settings Controller**| [`server/controllers/settingsController.ts`](./server/controllers/settingsController.ts)<br>• `getGlobalSettings()`<br>• `saveGlobalApiKey()`<br>• `testApiKey()` | Validates, masks, and saves agency-wide master API keys. |
| **Settings Security Model** | [`server/models/settingsModel.ts`](./server/models/settingsModel.ts)<br>• `maskKey()`<br>• `validateGeminiKey()`<br>• `saveGlobalKey()` | Masks keys (`AIzaSy...7Xq9`), executes live Gemini test pings, and saves to Firestore. |
| **Settings Modal UI** | [`client/src/components/GlobalSettingsModal.jsx`](./client/src/components/GlobalSettingsModal.jsx) | Modal dialog for entering agency keys and running instant validation tests. |
| **Database Document** | Cloud Firestore Document: `settings/global` | Stores masked key metadata, notification emails, and agency configurations. |

---

## Feature 8: 22-Point Telemetry & Diagnostics Telemetry Suite

### 1. Why It Was Implemented
Real-time voice streaming applications rely on synchronized cooperation across multiple subsystems: browser microphone permissions, Web Audio API resampling, server HTTP routes, WebSocket handshakes, AI model responsiveness, and cloud databases.
- **The Problem**: When a call fails, non-technical operators cannot determine if the failure was caused by a blocked microphone, network firewall, invalid API key, or Firestore permission error.
- **The Solution**: The 22-Point Diagnostics Suite automates comprehensive end-to-end telemetry across 5 distinct test domains, providing immediate pass/fail badges, latency measurements, and exact remediation advice.

### 2. External Tools, APIs & Libraries Used
- **Web Audio API Hardware Testing (`AudioContext`, `MediaDevices`)**: Tests microphone authorization, sample rates, and PCM resampling.
- **Browser Fetch API & WebSocket API**: Tests REST latency and `/ws/live` socket handshakes.
- **Express System Controller (`server/controllers/systemController.ts`)**: Delivers `/api/health`, `/api/system/metrics`, and `/api/system/db`.
- **Node.js Process Telemetry (`process.memoryUsage()`, `process.uptime()`)**: Reports RAM usage, active calls, and server health.

### 3. Why Each Tool Was Chosen
- **In-App Automated Test Runner**: Operators can diagnose issues in one click without opening browser developer consoles or reading server terminal logs.

### 4. How to Acquire & Setup
- **Zero External Setup Required**: The diagnostics suite runs entirely on native browser and server capabilities already present in the codebase.

### 5. Code Citations in Project Folders
| Layer | File Path & Function Citation | Description / Role |
| :--- | :--- | :--- |
| **Diagnostics Runner UI** | [`client/src/components/DiagnosticsPage.jsx`](./client/src/components/DiagnosticsPage.jsx)<br>• `DIAGNOSTIC_TESTS` (22 test array)<br>• `runAllTests()`<br>• `runSingleCategory()` | Interactive test runner executing 22 checks across Hardware, API, AI, Latency, and DB. |
| **System Health Controller**| [`server/controllers/systemController.ts`](./server/controllers/systemController.ts)<br>• `getHealth()`<br>• `getMetrics()`<br>• `getDbStatus()` | Handlers returning server uptime, active calls, memory usage, and Firestore connection health. |
| **System REST Routes** | [`server/routes/systemRoutes.ts`](./server/routes/systemRoutes.ts)<br>• `GET /api/health`<br>• `GET /api/system/metrics`<br>• `GET /api/system/db` | Express endpoints queried by the diagnostics engine. |
| **Telemetry Metrics Model** | [`server/models/metricsModel.ts`](./server/models/metricsModel.ts)<br>• `recordCallMetric()`<br>• `getSystemMetrics()` | Records call durations, latency, and active session counters. |
| **Database Collection** | Cloud Firestore Collection: `metrics` | Stores operational logs, telemetry pings, and error records. |

---

## 🔑 Global External Tooling Acquisition Index

Quick reference table for developers to acquire every external service, account, and SDK used across the entire platform:

| External Tool / Service | Purpose in AutomateMind | Where to Get (Portal / URL) | Required Credentials & Env Vars | Cost / Tier |
| :--- | :--- | :--- | :--- | :--- |
| **Google Gemini API** | Live bidirectional voice streaming & tool calling | [https://aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) | `GEMINI_API_KEY` in `.env` | Free tier available / Pay-as-you-go |
| **Google Cloud Firestore**| Multi-tenant persistence (`sites`, `leads`, `presets`) | [https://console.firebase.google.com](https://console.firebase.google.com) | `FIREBASE_PROJECT_ID` or ADC | Free tier (50k reads/day) |
| **Resend Email API** | Instant HTML lead alert emails with caller `Reply-To` | [https://resend.com](https://resend.com) | `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_FROM_NAME` | Free tier (3,000 emails/month) |
| **Google Cloud Run & Secret Manager** | Zero-Dockerfile backend hosting (`npm run build` Buildpacks) & encrypted keys | [https://console.cloud.google.com](https://console.cloud.google.com) | `GEMINI_API_KEY`, `RESEND_API_KEY`, `CLIENT_URL` | Free tier / Pay-as-you-go |
| **Firebase Hosting** | Global CDN hosting for React SPA (`client/dist`) | [https://console.firebase.google.com](https://console.firebase.google.com) | `VITE_API_URL`, `VITE_FIREBASE_*` | Free Spark tier / Pay-as-you-go |
| **Node.js (v20+)** | Server runtime for Express, WebSockets, and Gemini SDK | [https://nodejs.org](https://nodejs.org) | None (Local / Server installation) | Open Source / Free |
| **Web Audio API** | Hardware 16kHz resampling, 5-band EQ, ambience loop | Built into Chrome, Safari, Edge, Firefox | None (Native Browser API) | Free |
| **WebSocket (`ws`)** | Low-latency binary audio streaming (`/ws/live`) | `npm install ws` | None | Open Source / Free |
| **Tailwind CSS v4** | Modern responsive agency UI styling | `npm install tailwindcss` | None | Open Source / Free |

---

## 🎯 Summary for New Developers

To run this platform from scratch in **VS Code**:
1. Install standalone dependencies in both terminals:
   ```bash
   cd server && npm install
   cd client && npm install
   ```
2. Get a Google Gemini API Key ([https://aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)) and a Resend API Key ([https://resend.com](https://resend.com)).
3. Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env` and populate `GEMINI_API_KEY` and `RESEND_API_KEY`.
4. Ensure your Firebase Firestore database is active (in Native Mode).
5. Launch both terminals (`cd server && npm run dev` and `cd client && npm run dev`) or press `F5` in VS Code.
6. Open `http://localhost:5173` (Vite proxy) or `http://localhost:3000` and run the **Diagnostics Suite** to verify all checks pass!
