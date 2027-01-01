/**
 * ============================================================================
 * AutomateMind Voice Platform - Embed & Integration Code Generator
 * ============================================================================
 * 
 * Purpose:
 *   Provides agency developers and client website engineers with drop-in,
 *   copy-paste snippets to integrate the real-time voice agent onto any website.
 * 
 * Available Integration Patterns:
 *   1. One-Line Script Tag: Easiest installation (WordPress, Webflow, Shopify, HTML).
 *   2. Headless JavaScript SDK: Programmatic control for custom trigger buttons & SPA frameworks.
 *   3. React / Next.js Component: Hook-based approach (`useAutomateMindVoice`) for modern apps.
 *   4. Direct Testing URL / Sandbox: Instant preview link to verify voice streaming.
 * 
 * Security & Data Flow Explanation for Beginners:
 *   When the embedded script runs on a client website:
 *     1. It fetches the public configuration from `/api/sites/:siteId/public-config`.
 *     2. It requests an ephemeral session token from `/api/sessions/token`.
 *        - The server checks if `document.location.origin` is permitted in `allowedOrigins`.
 *        - If allowed, it mints a 60-minute scoped token, preventing key exposure.
 *     3. The widget opens a secure WebSocket (`wss://<host>/ws/live?token=...`) directly
 *        to our backend gateway, which bridges bidirectional audio to Gemini Live API.
 * 
 * Architecture Role: Presentation Page / Code Generator (Frontend)
 */

import React, { useState } from 'react';
import {
  Code2,
  Copy,
  Check,
  Globe,
  ShieldCheck,
  Terminal,
  ExternalLink,
  Layers,
  Sparkles,
  Play
} from 'lucide-react';
import { API_BASE_URL } from '../config/api';

export default function EmbedIntegrationPage({ site }) {
  // Active code snippet tab: 'script' | 'headless' | 'react'
  const [activeTab, setActiveTab] = useState('script');
  const [copiedTab, setCopiedTab] = useState(null);

  // Derive backend host dynamically so decoupled Firebase Hosting snippets still point to Cloud Run
  const currentHost = API_BASE_URL || window.location.origin;
  const siteId = site?.id || site?.siteId || 'default';
  const siteName = site?.name || site?.siteName || site?.businessName || 'Voice Agent';

  /**
   * Snippet 1: One-Line Async Script Tag
   * Suitable for HTML, WordPress, Squarespace, Wix, Webflow, Shopify.
   */
  const scriptTagCode = `<!-- AutomateMind Voice Agent (${siteName}) -->
<script
  src="${currentHost}/widget/embed.js"
  data-site-id="${siteId}"
  async>
</script>`;

  /**
   * Snippet 2: Headless JavaScript SDK
   * Suitable for custom buttons, event listening, or programmatic triggers.
   */
  const headlessJsCode = `<!-- 1. Load the AutomateMind SDK -->
<script src="${currentHost}/widget/embed.js" data-site-id="${siteId}" async></script>

<!-- 2. Programmatic Controls via window.AutomateMind -->
<script>
  window.addEventListener('load', () => {
    // Check when SDK is ready
    if (window.AutomateMind) {
      console.log('AutomateMind SDK ready for site:', '${siteId}');

      // Optional: Hook into live call events
      window.AutomateMind.on('callStart', () => {
        console.log('User started voice conversation');
      });

      window.AutomateMind.on('callEnd', () => {
        console.log('Voice call ended');
      });
    }
  });

  // Example: Attach call trigger to your custom contact button
  function startVoiceCall() {
    if (window.AutomateMind) {
      window.AutomateMind.startCall();
    }
  }
</script>`;

  /**
   * Snippet 3: React / Next.js Component Hook
   * Suitable for modern React, Next.js, Remix, Vite web applications.
   */
  const reactCode = `import { useEffect } from 'react';

/**
 * AutomateMind Voice Agent Integration Hook
 * Drop this component into your root layout or specific landing pages.
 */
export function VoiceAgentWidget() {
  useEffect(() => {
    // Avoid double injection in React 18 StrictMode
    const existingScript = document.getElementById('automatemind-sdk');
    if (existingScript) return;

    const script = document.createElement('script');
    script.id = 'automatemind-sdk';
    script.src = '${currentHost}/widget/embed.js';
    script.dataset.siteId = '${siteId}';
    script.async = true;

    document.body.appendChild(script);

    return () => {
      // Optional cleanup on unmount
      const scriptEl = document.getElementById('automatemind-sdk');
      if (scriptEl) scriptEl.remove();
    };
  }, []);

  return null;
}`;

  /**
   * Copies code to user clipboard with temporary visual feedback
   */
  const handleCopy = (code, tabKey) => {
    navigator.clipboard.writeText(code);
    setCopiedTab(tabKey);
    setTimeout(() => setCopiedTab(null), 2000);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Code2 className="w-5 h-5 text-indigo-400" />
            Website Embed Script & Integration SDK
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Embed <span className="text-indigo-400 font-semibold">{siteName}</span> onto your client's website with zero configuration.
          </p>
        </div>

        {/* Quick status pill */}
        <div className="flex items-center gap-2 text-xs bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl self-start md:self-auto">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span className="text-slate-400">Site ID:</span>
          <code className="text-slate-200 font-mono font-bold">{siteId}</code>
        </div>
      </div>

      {/* Architecture Architecture Explainer for Freshers */}
      <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-xl space-y-3">
        <h3 className="text-xs font-bold text-slate-300 flex items-center gap-2 uppercase tracking-wider">
          <Layers className="w-3.5 h-3.5 text-indigo-400" />
          How the Embed Pipeline Operates in Production
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 bg-slate-950/80 border border-slate-800/80 rounded-lg space-y-1">
            <div className="font-bold text-indigo-300">1. Client Request</div>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              Script loads asynchronously without blocking DOM rendering or PageSpeed scores.
            </p>
          </div>
          <div className="p-3 bg-slate-950/80 border border-slate-800/80 rounded-lg space-y-1">
            <div className="font-bold text-indigo-300">2. Ephemeral Token</div>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              Domain origin is verified against allowed origins. Mints a short-lived 60m token. API keys are never exposed.
            </p>
          </div>
          <div className="p-3 bg-slate-950/80 border border-slate-800/80 rounded-lg space-y-1">
            <div className="font-bold text-indigo-300">3. Full Duplex Audio</div>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              WebSocket connects with 16kHz PCM16 audio packets directly to Gemini Live streaming backend.
            </p>
          </div>
        </div>
      </div>

      {/* Snippet Selection Tabs */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('script')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'script'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            Standard Script Tag (HTML / CMS)
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('headless')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'headless'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Headless JavaScript API
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('react')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'react'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            React / Next.js Component
          </button>
        </div>

        {/* Tab 1: Script Tag */}
        {activeTab === 'script' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Paste inside the <code className="text-indigo-300 font-mono">&lt;body&gt;</code> or <code className="text-indigo-300 font-mono">&lt;head&gt;</code> of any HTML page:
              </span>
              <button
                type="button"
                onClick={() => handleCopy(scriptTagCode, 'script')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                {copiedTab === 'script' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Snippet</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 bg-slate-950 border border-slate-800 rounded-xl font-mono text-xs text-indigo-300 overflow-x-auto selection:bg-indigo-500/30">
              {scriptTagCode}
            </pre>
          </div>
        )}

        {/* Tab 2: Headless API */}
        {activeTab === 'headless' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Use when you want your own custom trigger buttons and lifecycle event listeners:
              </span>
              <button
                type="button"
                onClick={() => handleCopy(headlessJsCode, 'headless')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                {copiedTab === 'headless' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Snippet</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 bg-slate-950 border border-slate-800 rounded-xl font-mono text-xs text-slate-300 overflow-x-auto selection:bg-indigo-500/30">
              {headlessJsCode}
            </pre>
          </div>
        )}

        {/* Tab 3: React Hook */}
        {activeTab === 'react' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">
                TypeScript / JavaScript compatible component for Next.js (App Router or Pages Router) and Vite:
              </span>
              <button
                type="button"
                onClick={() => handleCopy(reactCode, 'react')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                {copiedTab === 'react' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Snippet</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 bg-slate-950 border border-slate-800 rounded-xl font-mono text-xs text-slate-300 overflow-x-auto selection:bg-indigo-500/30">
              {reactCode}
            </pre>
          </div>
        )}
      </div>

      {/* Security & Domain Whitelist Notice */}
      <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <h4 className="font-bold text-white">Origin Verification & Content Security Policy (CSP)</h4>
          <p className="text-slate-400 leading-relaxed">
            Ensure your client's domain is listed in <strong className="text-slate-300">Allowed Origins</strong> under the Agent Purpose tab.
            If the client website uses strict CSP headers, whitelist <code className="text-indigo-300 font-mono">{currentHost}</code> in <code className="text-indigo-300 font-mono">script-src</code> and <code className="text-indigo-300 font-mono">connect-src</code>.
          </p>
        </div>
      </div>
    </div>
  );
}
