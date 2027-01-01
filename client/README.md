# AutomateMind Voice Platform - Client Frontend Architecture Guide

> **Deep technical documentation for developers working on the frontend client application (`client/`).**

---

## 📑 Table of Contents
1. [Frontend Tech Stack](#-frontend-tech-stack)
2. [Folder & File Layout](#-folder--file-layout)
3. [Component Hierarchy & UI Navigation](#-component-hierarchy--ui-navigation)
4. [Real-Time Audio DSP Pipeline (`services/`)](#-real-time-audio-dsp-pipeline-services)
   - [Microphone Capture & 16kHz Downsampler](#1-microphone-capture--16khz-downsampler)
   - [5-Band Equalizer & Vocal Warmth Engine](#2-5-band-equalizer--vocal-warmth-engine)
   - [Instant Barge-In & Queue Flushing](#3-instant-barge-in--queue-flushing)
   - [Office Ambience Soundscape Player](#4-office-ambience-soundscape-player)
5. [Decoupled API & WebSocket Gateway (`config/api.js`)](#-decoupled-api--websocket-gateway-configapijs)
6. [External Embed Widget SDK (`public/widget/embed.js`)](#-external-embed-widget-sdk-publicwidgetembedjs)
7. [Cloud Database & Auth (`services/firebase.ts`)](#-cloud-database--auth-servicesfirebasets)
8. [Adding New Features: Developer Recipes](#-adding-new-features-developer-recipes)

---

## 🛠️ Frontend Tech Stack

- **Framework**: React 19 (Functional components, React Hooks).
- **Build Tool**: Vite 8 with `@vitejs/plugin-react` and `@tailwindcss/vite`.
- **Styling**: Tailwind CSS v4 (`@import "tailwindcss";` in `client/src/index.css`).
- **Icons**: `lucide-react` (clean, unified iconography).
- **Audio DSP**: Native Web Audio API (`AudioContext`, `BiquadFilterNode`, `WaveShaperNode`, `GainNode`, `ScriptProcessorNode`).
- **Database / Auth**: Firebase Client SDK v13 (`firebase/app`, `firebase/firestore`, `firebase/auth`).

---

## 📂 Folder & File Layout

```text
client/
├── public/
│   ├── _redirects                  # Netlify / Cloudflare SPA rewrite rule (/* /index.html 200)
│   ├── assets/                     # Real office ambience loops (office_background_noise_b58532d6.mp3)
│   └── widget/
│       └── embed.js                # Standalone external embed SDK for 3rd-party websites
├── src/
│   ├── components/                 # Page Views & Interactive Modals
│   │   ├── ClientAgentsDirectory.jsx   # Grid of client voice agents with search & status badges
│   │   ├── AgentPurposePage.jsx        # System instructions prompt editor, greeting, FAQs
│   │   ├── VoiceStudioPage.jsx         # 5-Band Equalizer, warmth boost, Gemini voice selector
│   │   ├── WidgetCustomizer.jsx        # Live widget preview sandbox, theme colors, position
│   │   ├── EmbedIntegrationPage.jsx    # Embed HTML tags, React SDK hooks, direct headless API
│   │   ├── LeadGenerationPage.jsx      # Lead capture settings, email destination, test alerts
│   │   ├── LeadsInboxPage.jsx          # Captured leads CRM table, status tags, CSV export
│   │   ├── AdminAuthGate.jsx           # Single-admin Google Sign-In gate
│   │   ├── AiLogsPage.jsx              # 3-tier AI failover & error log monitor (200-cap + Delete All)
│   │   ├── ModelPicker.jsx             # Dropdown + custom model name input component
│   │   ├── DiagnosticsPage.jsx         # 22-point real-time automated system health telemetry
│   │   ├── LiveCallModal.jsx           # Interactive testing modal with animated audio visualizer
│   │   ├── CreateAgentModal.jsx        # Multi-step wizard to create or clone voice agents
│   │   └── GlobalSettingsModal.jsx     # Agency-wide Tier 3 fallback key, models & Resend settings
│   ├── constants/
│   │   └── aiModels.js                 # Free-tier live/TTS/text model presets
│   ├── config/
│   │   └── api.js                      # Dynamic API_BASE_URL, WS_BASE_URL & apiFetch() auth helper
│   ├── services/
│   │   ├── liveCallSession.js          # Web Audio AudioWorklet/DSP downsampler & Gemini Live client
│   │   ├── voiceEngine.js              # Parametric EQ node graph & background noise player
│   │   ├── telecomAudio.js             # Telecom hangup chimes & call-drop frequencies
│   │   └── firebase.ts                 # Cloud Firestore client singleton & Auth provider
│   ├── App.jsx                         # Left sidebar rail layout, state orchestrator & auth gate
│   ├── main.jsx                        # React entry point mounts to index.html
│   └── index.css                       # Tailwind CSS global styles
├── index.html                          # HTML entry point (viewport, title, root container)
├── vercel.json                         # Vercel SPA rewrites & security headers
├── .env.example                        # Documentation of client environment variables
└── .env                                # Local development environment configuration
```

---

## 🧭 Component Hierarchy & UI Navigation

The root component is **`App.jsx`**. It holds the authoritative application state:
- `sites`: Array of all voice agents fetched from `/api/sites` and synchronized with Firestore.
- `selectedSiteId`: Currently active agent being edited across pages.
- `activeTab`: Current top-level view:
  - `'directory'` → `ClientAgentsDirectory.jsx`
  - `'purpose'` → `AgentPurposePage.jsx`
  - `'studio'` → `VoiceStudioPage.jsx`
  - `'widget'` → `WidgetCustomizer.jsx`
  - `'leads'` → `LeadsInboxPage.jsx`
  - `'leadgen'` → `LeadGenerationPage.jsx`
  - `'embed'` → `EmbedIntegrationPage.jsx`
  - `'ailogs'` → `AiLogsPage.jsx`
  - `'diagnostics'` → `DiagnosticsPage.jsx`
- `globalKeySummary`: Masked status of the agency Tier 3 fallback key and models.
- `currentUser`: Verified single-admin Google account (via Firebase Auth, locked to `VITE_ADMIN_EMAIL`).

### Modals Managed in `App.jsx`
- **`CreateAgentModal`**: Opens when clicking **"+ Create Agent"**.
- **`GlobalSettingsModal`**: Opens when clicking the top-bar BYAK key status pill or Resend Email status pill.
- **`LiveCallModal`**: Opens when clicking **"Test Live Agent"** anywhere in the app to initiate a real-time call.

---

## 🎧 Real-Time Audio DSP Pipeline (`services/`)

The audio pipeline in AutomateMind is engineered for **sub-500ms voice-to-voice communication** using low-level Web Audio API primitives.

### 1. Microphone Capture & 16kHz Downsampler (`liveCallSession.js`)
Gemini Live models require **16kHz, 16-bit Mono Linear PCM** audio. Standard browser microphones operate at 44.1kHz or 48kHz Float32.
1. The client requests microphone stream:
   ```javascript
   navigator.mediaDevices.getUserMedia({
     audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
   });
   ```
2. A `ScriptProcessorNode` (buffer size: 2048) captures Float32 chunks.
3. The downsampler converts Float32 (-1.0 to +1.0) into 16-bit integers (`Int16Array`) using linear sample interpolation:
   ```javascript
   function downsampleTo16kHzPCM(float32Array, inputSampleRate, targetSampleRate = 16000) {
     const ratio = inputSampleRate / targetSampleRate;
     const newLength = Math.round(float32Array.length / ratio);
     const pcm16 = new Int16Array(newLength);
     for (let i = 0; i < newLength; i++) {
       const srcIndex = Math.min(Math.floor(i * ratio), float32Array.length - 1);
       const s = Math.max(-1, Math.min(1, float32Array[srcIndex]));
       pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
     }
     return pcm16;
   }
   ```
4. Converted packets are Base64 encoded and sent over the WebSocket to `/ws/live`.

### 2. 5-Band Equalizer & Vocal Warmth Engine (`voiceEngine.js`)
Incoming Gemini voice chunks (24kHz PCM16) pass through a parametric equalizer before reaching the user's speakers:
- **Band 1 (Low Shelf, 100 Hz)**: Body & rumble control.
- **Band 2 (Peaking, 400 Hz)**: Vocal warmth.
- **Band 3 (Peaking, 1000 Hz)**: Midrange clarity.
- **Band 4 (Peaking, 3000 Hz)**: Telephony intelligibility and crispness.
- **Band 5 (High Shelf, 8000 Hz)**: Air and breathiness.
- **Warmth Shaper (`WaveShaperNode`)**: Adds subtle even-harmonic saturation to simulate vacuum tube analog preamplifiers.

### 3. Instant Barge-In & Queue Flushing
When the user speaks over the AI:
- The server sends a control message: `{"type": "interrupted"}`.
- `liveCallSession.js` executes:
  ```javascript
  _flushScheduledAudio() {
    for (const source of this.scheduledAudioSources) {
      try { source.stop(); source.disconnect(); } catch {}
    }
    this.scheduledAudioSources = [];
    this.nextAudioPlayTime = this.audioOutputCtx.currentTime;
  }
  ```
- All queued speech stops instantly with zero latency, recreating natural human conversation.

### 4. Office Ambience Soundscape Player (`voiceEngine.js`)
To eliminate the unnatural "dead silence" of AI phone calls, the platform includes authentic background office noise (`/assets/aistudio/office_background_noise_b58532d6.mp3`):
- Managed via `realOfficeAmbience.play(volumePercent)` and `realOfficeAmbience.stop()`.
- Uses gentle 400ms exponential volume fading to prevent sudden audio cutoffs.

---

## 🌐 Decoupled API & WebSocket Gateway (`config/api.js`)

To support running Frontend and Backend on separate cloud domains without hardcoding URLs:

```javascript
// Automatically reads remote URL in decoupled mode; falls back to '' in unified mode
export const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

// Derives wss:// from https:// or uses window.location in unified mode
export const WS_BASE_URL = import.meta.env.VITE_WS_URL
  ? import.meta.env.VITE_WS_URL.replace(/\/+$/, '')
  : (API_BASE_URL
      ? API_BASE_URL.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:')
      : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`);
```

### Explicit `apiFetch()` Helper (Safe Read-Only `window.fetch`)
`api.js` exports `apiFetch()`, which prefixes `/api/...` routes with `API_BASE_URL` and automatically attaches the Firebase Auth `Authorization: Bearer <idToken>` header for protected admin endpoints—without mutating `window.fetch`.

---

## 📦 External Embed Widget SDK (`public/widget/embed.js`)

The embed script allows any external website to host the voice agent widget:
- **Zero Dependencies**: Pure vanilla JavaScript (no React, no jQuery, no external libraries).
- **Auto Host Detection**: Detects `document.currentScript.src` to determine the backend server origin automatically.
- **Iframe-free Floating UI**: Injects a sleek, responsive call button into the host website's bottom-right corner.
- **Built-in Ambience**: Bundles its own office ambience loop and Web Audio DSP engine.

---

## ☁️ Cloud Database & Auth (`services/firebase.ts`)

- **Singleton Pattern**: Ensures only one Firebase App and Firestore instance exist across React hot-reloads.
- **Custom Firestore Database ID**: Automatically binds to `(firebaseConfig).firestoreDatabaseId`.
- **Environment Variable Overrides**: Respects `VITE_FIREBASE_*` variables with clean fallback to `firebase-applet-config.json` when deploying to Firebase Hosting.
- **Single-Admin Google Auth**: Protects dashboard routes via Firebase Auth locked to `VITE_ADMIN_EMAIL` (lead alert emails dispatch 24/7 via backend **Resend** API instead of expiring OAuth tokens).

---

## 💡 Adding New Features: Developer Recipes

### Adding a New Voice or Sound Setting
1. Open `client/src/constants/` or `client/src/components/VoiceStudioPage.jsx`.
2. Add your voice option to the voices array:
   ```javascript
   { id: 'Enceladus', name: 'Enceladus', gender: 'Male', tone: 'Authoritative & Calm' }
   ```
3. The server's `@google/genai` Live session dynamically passes the voice identifier to Gemini.

### Adding a New Diagnostics Test
1. Open `client/src/components/DiagnosticsPage.jsx`.
2. Add the test definition to `DIAGNOSTIC_TESTS` array.
3. In `runAllTests()`, add the async test logic and call `updateTestStatus(id, 'passed', 'Description', latencyMs)`.
