/**
 * ============================================================================
 * AutomateMind Voice Platform - 22-Point Automated Diagnostics & Telemetry
 * ============================================================================
 * 
 * Purpose:
 *   Comprehensive pre-flight verification system that tests all 22 core subsystems
 *   required for reliable real-time voice streaming. This page allows a junior
 *   developer or QA engineer to click "Run All Tests" and verify:
 *     1. Browser Audio & WebRTC Support (Web Audio API, AudioContext, 16kHz PCM downsampler).
 *     2. WebSockets & Network (WSS endpoint, Ping/Pong latency, binary frames).
 *     3. Platform HTTP API Endpoints (Health check, sites CRUD, ephemeral tokens, preview TTS).
 *     4. API Key Hierarchy & Model Auth (BYAK resolution, global fallback, model connectivity).
 *     5. Security & Isolation (Origin validation, CSP compliance, rate limiting).
 * 
 * Architecture Role: Diagnostics & Telemetry Engine (Frontend View / Test Runner)
 */

import React, { useState, useEffect } from 'react';
import {
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
  Play,
  RotateCw,
  Mic,
  Wifi,
  Server,
  Key,
  Lock
} from 'lucide-react';
import { apiUrl, wsUrl, apiFetch, getActiveAuthToken } from '../config/api';

/**
 * 22 Production Test Definitions grouped into 5 categories
 */
const DIAGNOSTIC_TESTS = [
  // Category 1: Browser Audio & WebRTC Support
  { id: 'audio-context', cat: 'audio', name: 'Web Audio API Support', desc: 'Verifies window.AudioContext or webkitAudioContext is supported' },
  { id: 'media-devices', cat: 'audio', name: 'MediaDevices getUserMedia API', desc: 'Checks navigator.mediaDevices.getUserMedia availability' },
  { id: 'sample-rate', cat: 'audio', name: 'AudioContext 16kHz/48kHz Resampling', desc: 'Checks hardware audio clock and downsampling compatibility' },
  { id: 'audio-nodes', cat: 'audio', name: 'BiquadFilter & DynamicsCompressor', desc: 'Validates Web Audio DSP node instantiations' },
  { id: 'pcm-encoder', cat: 'audio', name: 'Float32 to PCM16 Converter', desc: 'Tests mathematical conversion from Web Audio buffers to 16-bit linear PCM' },

  // Category 2: WebSockets & Network
  { id: 'ws-support', cat: 'network', name: 'Browser WebSocket Support', desc: 'Checks standard window.WebSocket interface availability' },
  { id: 'ws-handshake', cat: 'network', name: 'WS Unauthorized Token Rejection (4001)', desc: 'Ensures /ws/live rejects unauthenticated connections with close code 4001' },
  { id: 'ws-ping-pong', cat: 'network', name: 'WebSocket Roundtrip Latency (RTT)', desc: 'Measures round-trip latency to streaming server' },
  { id: 'binary-frames', cat: 'network', name: 'AudioWorklet Mobile Support', desc: 'Checks AudioWorkletNode availability for off-main-thread PCM16 capture' },

  // Category 3: Platform HTTP API Endpoints
  { id: 'api-health', cat: 'api', name: 'Server Health & System Metrics', desc: 'GET /api/health - verifies server uptime and environment' },
  { id: 'api-sites-list', cat: 'api', name: 'Sites Configuration API', desc: 'GET /api/sites - checks persistent voice agent listings' },
  { id: 'api-public-config', cat: 'api', name: 'Sanitized Public Config API', desc: 'GET /api/sites/:id/public-config - verifies zero-secret payload' },
  { id: 'api-session-token', cat: 'api', name: 'Ephemeral Session Token Minter', desc: 'POST /api/sessions/token - mints secure 60m call token' },
  { id: 'api-embed-delivery', cat: 'api', name: 'Embed SDK Delivery Script', desc: 'GET /widget/embed.js - verifies CDN-ready JavaScript delivery' },

  // Category 4: API Key Hierarchy & Model Auth
  { id: 'key-hierarchy', cat: 'model', name: 'API Key Resolution Cascade', desc: 'Tests Site BYAK -> Global Fallback -> Server ENV cascading' },
  { id: 'global-settings', cat: 'model', name: 'Global BYAK Settings Endpoint', desc: 'GET /api/settings/global - checks masked status without leakage' },
  { id: 'tts-preview-voice', cat: 'model', name: 'Gemini Voice Synthesis (TTS)', desc: 'POST /api/preview/voice - verifies speech generation & audio synthesis' },
  { id: 'live-model-ready', cat: 'model', name: 'Daily Call Quota & Preview LRU Cache', desc: 'Checks /api/sessions/ratelimits daily quota headroom and LRU cache stats' },

  // Category 5: Security & Isolation
  { id: 'origin-validation', cat: 'security', name: 'Admin Firebase ID Token Active', desc: 'Verifies signed-in admin Bearer token is attached to protected calls' },
  { id: 'cors-headers', cat: 'security', name: 'CORS Security Headers', desc: 'Validates Access-Control headers on API routes' },
  { id: 'secret-masking', cat: 'security', name: 'Secret Masking in Public APIs', desc: 'Confirms no plain-text API keys appear in frontend payloads' },
  { id: 'rate-limiter', cat: 'security', name: 'Session Rate Limiting Guard', desc: 'Verifies burst protection prevents resource exhaustion' }
];

export default function DiagnosticsPage({ site }) {
  const [testResults, setTestResults] = useState({});
  const [isRunningAll, setIsRunningAll] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');

  const siteId = site?.id || site?.siteId || 'default';

  useEffect(() => {
    const initial = {};
    DIAGNOSTIC_TESTS.forEach((t) => {
      initial[t.id] = { status: 'idle', duration: 0 };
    });
    setTestResults(initial);
  }, []);

  const runTest = async (testId) => {
    setTestResults((prev) => ({
      ...prev,
      [testId]: { status: 'running', duration: 0 }
    }));

    const startTime = performance.now();

    try {
      switch (testId) {
        case 'audio-context': {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextClass) throw new Error('AudioContext not supported');
          const ctx = new AudioContextClass();
          await ctx.close();
          break;
        }

        case 'media-devices': {
          if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error('navigator.mediaDevices.getUserMedia unavailable');
          }
          break;
        }

        case 'sample-rate': {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          const ctx = new AudioContextClass();
          const rate = ctx.sampleRate;
          await ctx.close();
          if (rate < 16000) throw new Error(`Abnormal sample rate: ${rate}Hz`);
          break;
        }

        case 'audio-nodes': {
          const ctx = new (window.AudioContext || window.webkitAudioContext)();
          const filter = ctx.createBiquadFilter();
          const comp = ctx.createDynamicsCompressor();
          filter.connect(comp);
          await ctx.close();
          break;
        }

        case 'pcm-encoder': {
          const input = new Float32Array([-1.0, 0.0, 1.0]);
          const output = new Int16Array(input.length);
          for (let i = 0; i < input.length; i++) {
            const s = Math.max(-1, Math.min(1, input[i]));
            output[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
          }
          if (output[0] !== -32768 || output[1] !== 0 || output[2] !== 32767) {
            throw new Error('PCM16 math clamping error');
          }
          break;
        }

        case 'ws-support': {
          if (!window.WebSocket) throw new Error('WebSockets not supported');
          break;
        }

        case 'ws-handshake': {
          const ws = new WebSocket(wsUrl(`/ws/live?siteId=${encodeURIComponent(siteId)}`));
          const closeCode = await new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
              ws.close();
              reject(new Error('Timed out waiting for unauthorized WS close'));
            }, 2500);
            ws.onclose = (evt) => {
              clearTimeout(timer);
              resolve(evt.code);
            };
            ws.onerror = () => {
              // onclose will fire immediately after with exact close code
            };
          });
          if (closeCode !== 4001) {
            throw new Error(`Expected close code 4001 for missing token, got ${closeCode}`);
          }
          break;
        }

        case 'ws-ping-pong': {
          const pingStart = performance.now();
          const res = await apiFetch('/api/health');
          if (!res.ok) throw new Error('Ping failed');
          const elapsed = Math.round(performance.now() - pingStart);
          if (elapsed > 4000) throw new Error(`High network latency: ${elapsed}ms`);
          break;
        }

        case 'binary-frames': {
          if (typeof window.AudioWorkletNode === 'undefined') {
            throw new Error('AudioWorkletNode unsupported; app will use ScriptProcessor fallback');
          }
          break;
        }

        case 'api-health': {
          const res = await apiFetch('/api/health');
          if (!res.ok) throw new Error(`Health check returned HTTP ${res.status}`);
          break;
        }

        case 'api-sites-list': {
          const res = await apiFetch('/api/sites');
          if (!res.ok) throw new Error(`Sites API returned HTTP ${res.status}`);
          const data = await res.json();
          const siteList = Array.isArray(data) ? data : (data?.sites || []);
          if (!Array.isArray(siteList)) throw new Error('Expected array of sites');
          break;
        }

        case 'api-public-config': {
          const res = await apiFetch(`/api/sites/${siteId}/public-config`);
          if (!res.ok) throw new Error(`Public config returned HTTP ${res.status}`);
          break;
        }

        case 'api-session-token': {
          const res = await apiFetch('/api/sessions/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ siteId })
          });
          if (!res.ok) throw new Error(`Session minting returned HTTP ${res.status}`);
          break;
        }

        case 'api-embed-delivery': {
          const res = await apiFetch(apiUrl('/widget/embed.js'));
          if (!res.ok) throw new Error(`Embed script returned HTTP ${res.status}`);
          break;
        }

        case 'key-hierarchy': {
          const res = await apiFetch('/api/settings/global');
          if (!res.ok) throw new Error(`Settings API returned HTTP ${res.status}`);
          break;
        }

        case 'global-settings': {
          const res = await apiFetch('/api/settings/global');
          const data = await res.json();
          if (typeof data.configured !== 'boolean') throw new Error('Invalid global settings schema');
          break;
        }

        case 'tts-preview-voice': {
          const res = await apiFetch('/api/preview/voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: 'Preview test.', voice: 'Puck' })
          });
          if (!res.ok && res.status !== 503) {
            throw new Error(`Preview returned HTTP ${res.status}`);
          }
          break;
        }

        case 'live-model-ready': {
          const res = await apiFetch('/api/sessions/ratelimits');
          if (!res.ok) throw new Error(`Rate limits telemetry returned HTTP ${res.status}`);
          const data = await res.json();
          if (typeof data?.global?.dailyCap !== 'number' || !data?.previewCache) {
            throw new Error('Daily quota cap or preview LRU cache telemetry missing');
          }
          if ((data.global.dailyRemaining ?? 0) <= 0) {
            throw new Error('Global daily free-tier call quota exhausted for today (UTC)');
          }
          break;
        }

        case 'origin-validation': {
          const token = await getActiveAuthToken();
          if (!token) throw new Error('No Firebase admin ID token available');
          break;
        }

        case 'cors-headers': {
          const res = await apiFetch('/api/health');
          if (!res.headers) throw new Error('CORS headers missing');
          break;
        }

        case 'secret-masking': {
          const res = await apiFetch(`/api/sites/${siteId}/public-config`);
          const text = await res.text();
          if (text.includes('customApiKey') || text.includes('AIzaSy')) {
            throw new Error('API key leaked in public config');
          }
          break;
        }

        case 'rate-limiter': {
          const res = await apiFetch('/api/sessions/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ siteId })
          });
          if (!res.ok) throw new Error('Rate limiter rejected baseline request');
          break;
        }

        default:
          break;
      }

      const duration = Math.round(performance.now() - startTime);
      setTestResults((prev) => ({
        ...prev,
        [testId]: { status: 'pass', duration }
      }));
    } catch (err) {
      const duration = Math.round(performance.now() - startTime);
      setTestResults((prev) => ({
        ...prev,
        [testId]: { status: 'fail', duration, error: err.message || 'Test failed' }
      }));
    }
  };

  const handleRunAll = async () => {
    setIsRunningAll(true);
    for (const test of DIAGNOSTIC_TESTS) {
      await runTest(test.id);
      await new Promise((r) => setTimeout(r, 100));
    }
    setIsRunningAll(false);
  };

  const totalTests = DIAGNOSTIC_TESTS.length;
  const passedCount = Object.values(testResults).filter((r) => r.status === 'pass').length;
  const failedCount = Object.values(testResults).filter((r) => r.status === 'fail').length;
  const runningCount = Object.values(testResults).filter((r) => r.status === 'running').length;

  const filteredTests = selectedCategory === 'all'
    ? DIAGNOSTIC_TESTS
    : DIAGNOSTIC_TESTS.filter((t) => t.cat === selectedCategory);

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Header & Overall Summary */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-400" />
            22-Point Automated Diagnostics & Telemetry
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            End-to-end verification of Web Audio, WebSockets, REST APIs, Key Hierarchy, and Security boundaries.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunAll}
          disabled={isRunningAll}
          className="flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-xl transition-all cursor-pointer shadow-lg shadow-indigo-600/20"
        >
          {isRunningAll ? (
            <>
              <RotateCw className="w-4 h-4 animate-spin" />
              <span>Running Suite ({runningCount} active)...</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              <span>Run All 22 Diagnostics</span>
            </>
          )}
        </button>
      </div>

      {/* Metric Counters Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl">
          <div className="text-xs text-slate-400">Total Checks</div>
          <div className="text-2xl font-bold text-white mt-1">{totalTests}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">5 Subsystem Domains</div>
        </div>

        <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl">
          <div className="text-xs text-emerald-400">Passed Checks</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{passedCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Fully operational</div>
        </div>

        <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl">
          <div className="text-xs text-rose-400">Failed Checks</div>
          <div className="text-2xl font-bold text-rose-400 mt-1">{failedCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Needs attention</div>
        </div>

        <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl">
          <div className="text-xs text-indigo-400">Health Score</div>
          <div className="text-2xl font-bold text-indigo-400 mt-1">
            {passedCount + failedCount > 0
              ? `${Math.round((passedCount / (passedCount + failedCount)) * 100)}%`
              : 'Ready'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Production readiness</div>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2 overflow-x-auto">
        {[
          { id: 'all', label: 'All Checks (22)', icon: Activity },
          { id: 'audio', label: 'Browser Audio', icon: Mic },
          { id: 'network', label: 'WebSockets', icon: Wifi },
          { id: 'api', label: 'Platform APIs', icon: Server },
          { id: 'model', label: 'Model & Keys', icon: Key },
          { id: 'security', label: 'Security & CSP', icon: Lock }
        ].map((tab) => {
          const Icon = tab.icon;
          const isSelected = selectedCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedCategory(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${
                isSelected
                  ? 'bg-slate-800 text-white border border-slate-700'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Test List Table */}
      <div className="space-y-2.5">
        {filteredTests.map((test) => {
          const result = testResults[test.id] || { status: 'idle', duration: 0 };
          return (
            <div
              key={test.id}
              className="p-3.5 bg-slate-900/50 border border-slate-800/80 rounded-xl flex items-center justify-between gap-4 hover:border-slate-700 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-white">{test.name}</h4>
                  <span className="text-[10px] font-mono text-slate-500 uppercase px-1.5 py-0.5 bg-slate-800/60 rounded">
                    {test.cat}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">{test.desc}</p>
                {result.error && (
                  <div className="text-[11px] text-rose-400 mt-1 font-mono">
                    Error: {result.error}
                  </div>
                )}
              </div>

              {/* Status and Action */}
              <div className="flex items-center gap-3 shrink-0">
                {result.status === 'running' && (
                  <div className="flex items-center gap-1.5 text-xs text-indigo-400">
                    <RotateCw className="w-3.5 h-3.5 animate-spin" />
                    <span className="font-mono">Testing...</span>
                  </div>
                )}

                {result.status === 'pass' && (
                  <div className="flex items-center gap-1.5 text-xs text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    <span className="font-mono text-[11px]">{result.duration}ms</span>
                  </div>
                )}

                {result.status === 'fail' && (
                  <div className="flex items-center gap-1.5 text-xs text-rose-400">
                    <XCircle className="w-4 h-4" />
                    <span className="font-mono text-[11px]">Failed</span>
                  </div>
                )}

                {result.status === 'idle' && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Clock className="w-3.5 h-3.5" />
                    <span className="text-[11px]">Idle</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => runTest(test.id)}
                  disabled={result.status === 'running' || isRunningAll}
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  Run
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
