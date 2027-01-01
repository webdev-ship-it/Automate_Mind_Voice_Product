/**
 * ============================================================================
 * AutomateMind Voice Platform - Global Platform Settings Modal
 * ============================================================================
 * 
 * Purpose:
 *   Configures agency-wide root services and authorization credentials:
 *     1. BYAK Global Gemini API Key: Shared fallback key across all client voice agents.
 *     2. Key Validation & Verification: Test-ping Gemini model directly from UI.
 *     3. Resend Email Delivery Integration: Configure RESEND_API_KEY, Agency Sender
 *        Display Name, and From Email (`onboarding@resend.dev` free tier or verified
 *        custom domain) with automatic Caller Email Reply-To routing.
 * 
 * Architecture Role: Platform Administration & Integration Modal (Component)
 */

import React, { useState, useEffect } from 'react';
import {
  Key,
  ShieldCheck,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Sparkles,
  Database,
  Mail,
  ExternalLink,
  Reply
} from 'lucide-react';
import { fetchEmailDeliveryStatus } from '../services/firebase';
import { apiFetch } from '../config/api';
import ModelPicker from './ModelPicker';
import { LIVE_MODEL_PRESETS, TTS_MODEL_PRESETS, TEXT_MODEL_PRESETS } from '../constants/aiModels';

export default function GlobalSettingsModal({ isOpen, onClose, onSettingsUpdated, initialTab = 'gemini' }) {
  const normalizedInitial = initialTab === 'gmail' ? 'resend' : (initialTab || 'gemini');
  const [activeTab, setActiveTab] = useState(normalizedInitial); // 'gemini' | 'resend'

  // BYAK Gemini state
  const [globalKeyInfo, setGlobalKeyInfo] = useState({
    configured: false,
    maskedKey: '',
    source: 'none',
    liveModel: 'gemini-4-live',
    liveModelSource: 'env',
    ttsModel: 'gemini-3.8-flash-lite-tts',
    ttsModelSource: 'env',
    textModel: 'gemini-helium',
    textModelSource: 'env',
    envLiveModel: 'gemini-4-live',
    envTtsModel: 'gemini-3.8-flash-lite-tts',
    envTextModel: 'gemini-helium',
  });
  const [candidateKey, setCandidateKey] = useState('');
  const [liveModelOverride, setLiveModelOverride] = useState('');
  const [ttsModelOverride, setTtsModelOverride] = useState('');
  const [textModelOverride, setTextModelOverride] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);

  // Resend Email state
  const [resendInfo, setResendInfo] = useState({
    configured: false,
    maskedApiKey: '',
    source: 'none',
    fromEmail: 'onboarding@resend.dev',
    fromName: 'AutomateMind Agency',
    replyToMode: 'caller_email',
    isUsingFreeDefaultDomain: true,
  });
  const [candidateResendKey, setCandidateResendKey] = useState('');
  const [showResendKey, setShowResendKey] = useState(false);
  const [fromEmailInput, setFromEmailInput] = useState('onboarding@resend.dev');
  const [fromNameInput, setFromNameInput] = useState('AutomateMind Agency');
  const [isSavingResend, setIsSavingResend] = useState(false);
  const [isTestingResend, setIsTestingResend] = useState(false);
  const [resendTestResult, setResendTestResult] = useState(null);
  const [resendMessage, setResendMessage] = useState(null);
  const [confirmingResetGemini, setConfirmingResetGemini] = useState(false);
  const [confirmingResetResend, setConfirmingResetResend] = useState(false);

  const fetchGlobalSettings = async () => {
    setIsLoading(true);
    try {
      const res = await apiFetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        setGlobalKeyInfo(data);
        setLiveModelOverride(data.liveModelSource === 'firestore' ? (data.liveModel || '') : '');
        setTtsModelOverride(data.ttsModelSource === 'firestore' ? (data.ttsModel || '') : '');
        setTextModelOverride(data.textModelSource === 'firestore' ? (data.textModel || '') : '');
      }
    } catch (err) {
      console.warn('Failed to load global key settings:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadResendDetails = async () => {
    try {
      const status = await fetchEmailDeliveryStatus();
      setResendInfo(status);
      setFromEmailInput(status.fromEmail || 'onboarding@resend.dev');
      setFromNameInput(status.fromName || 'AutomateMind Agency');
    } catch (e) {
      console.warn('Could not load Resend status:', e);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab === 'gmail' ? 'resend' : (initialTab || 'gemini'));
      fetchGlobalSettings();
      loadResendDetails();
      setCandidateKey('');
      setCandidateResendKey('');
      setTestResult(null);
      setStatusMessage(null);
      setResendTestResult(null);
      setResendMessage(null);
      setConfirmingResetGemini(false);
      setConfirmingResetResend(false);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  // Test candidate Gemini key
  const handleTestKey = async () => {
    const keyToTest = candidateKey.trim();
    if (!keyToTest) {
      setTestResult({ valid: false, error: 'Please enter a Gemini API key to test' });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await apiFetch('/api/settings/test-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: keyToTest }),
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        setTestResult({
          valid: true,
          message: 'Connected successfully! Gemini API key verified.',
        });
      } else {
        setTestResult({
          valid: false,
          error: data.error || 'Gemini rejected this API key. Verify permissions.',
        });
      }
    } catch (err) {
      setTestResult({ valid: false, error: 'Network failure during key verification: ' + err.message });
    } finally {
      setIsTesting(false);
    }
  };

  // Save candidate Gemini key and/or Tier 3 fallback models
  const handleSaveGlobalKey = async () => {
    const keyToSave = candidateKey.trim();

    setIsLoading(true);
    setStatusMessage(null);
    try {
      const payload = {
        geminiLiveModel: liveModelOverride.trim(),
        geminiTtsModel: ttsModelOverride.trim(),
        geminiTextModel: textModelOverride.trim(),
      };
      if (keyToSave) {
        payload.apiKey = keyToSave;
      }

      const res = await apiFetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to save global fallback settings');
      }

      const updatedData = await res.json();
      await fetchGlobalSettings();
      setCandidateKey('');
      setStatusMessage({
        success: true,
        text: keyToSave
          ? 'Global Tier 3 fallback key & models saved!'
          : 'Global Tier 3 fallback models saved!',
      });
      if (onSettingsUpdated) onSettingsUpdated(updatedData);
    } catch (err) {
      setStatusMessage({ success: false, text: err.message || 'Save failed' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = async () => {
    setConfirmingResetGemini(false);
    setIsLoading(true);
    try {
      const res = await apiFetch('/api/settings/reset', { method: 'POST' });
      if (res.ok) {
        const resetData = await res.json();
        await fetchGlobalSettings();
        setCandidateKey('');
        setStatusMessage({ success: true, text: 'Reset to server default successfully.' });
        if (onSettingsUpdated) onSettingsUpdated(resetData);
      }
    } catch (err) {
      setStatusMessage({ success: false, text: 'Reset failed' });
    } finally {
      setIsLoading(false);
    }
  };

  // Test Resend API Key
  const handleTestResendKey = async () => {
    const keyToTest = candidateResendKey.trim();
    if (!keyToTest) {
      setResendTestResult({ valid: false, error: 'Please enter a Resend API key (re_...) to test.' });
      return;
    }

    setIsTestingResend(true);
    setResendTestResult(null);
    try {
      const res = await apiFetch('/api/email/test-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: keyToTest }),
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        setResendTestResult({ valid: true, message: data.message || 'Resend API key verified successfully!' });
      } else {
        setResendTestResult({ valid: false, error: data.error || 'Resend rejected this API key.' });
      }
    } catch (err) {
      setResendTestResult({ valid: false, error: 'Network error testing Resend key: ' + err.message });
    } finally {
      setIsTestingResend(false);
    }
  };

  // Save Resend configuration
  const handleSaveResendConfig = async () => {
    setIsSavingResend(true);
    setResendMessage(null);
    try {
      const payload = {
        fromEmail: fromEmailInput.trim() || 'onboarding@resend.dev',
        fromName: fromNameInput.trim() || 'AutomateMind Agency',
      };
      if (candidateResendKey.trim()) {
        payload.apiKey = candidateResendKey.trim();
      }

      const res = await apiFetch('/api/email/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save Resend settings');
      }

      setResendInfo(data.status || data);
      setCandidateResendKey('');
      setResendMessage({ success: true, text: 'Resend email delivery settings saved to Firestore & active!' });
      window.dispatchEvent(new CustomEvent('email-status-updated', { detail: data.status || data }));
      if (onSettingsUpdated) onSettingsUpdated();
    } catch (err) {
      setResendMessage({ success: false, text: err.message || 'Save failed' });
    } finally {
      setIsSavingResend(false);
    }
  };

  // Reset Resend to server env
  const handleResetResend = async () => {
    setConfirmingResetResend(false);
    setIsSavingResend(true);
    setResendMessage(null);
    try {
      const res = await apiFetch('/api/email/reset', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        const nextStatus = data.status || data;
        setResendInfo(nextStatus);
        setFromEmailInput(nextStatus.fromEmail || 'onboarding@resend.dev');
        setFromNameInput(nextStatus.fromName || 'AutomateMind Agency');
        setCandidateResendKey('');
        setResendMessage({ success: true, text: 'Reverted Resend configuration to server .env defaults.' });
        window.dispatchEvent(new CustomEvent('email-status-updated', { detail: nextStatus }));
        if (onSettingsUpdated) onSettingsUpdated();
      }
    } catch (err) {
      setResendMessage({ success: false, text: 'Failed to reset Resend settings.' });
    } finally {
      setIsSavingResend(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-800 bg-slate-950/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <ShieldCheck className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">Global Agency Integrations</h2>
              <p className="text-xs text-slate-400">Master BYAK Gemini Key & Resend Email Delivery</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Tabs */}
        <div className="flex border-b border-slate-800 bg-slate-950/60 px-5 gap-4 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('gemini');
              setConfirmingResetResend(false);
            }}
            className={`py-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'gemini'
                ? 'border-indigo-500 text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Key className="w-4 h-4" />
            BYAK Fallback Gemini Key
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('resend');
              setConfirmingResetGemini(false);
            }}
            className={`py-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'resend'
                ? 'border-indigo-500 text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Mail className="w-4 h-4" />
            Resend Email Delivery
            <span
              className={`w-2 h-2 rounded-full ${
                resendInfo.configured ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {activeTab === 'gemini' ? (
            <>
              {/* Active Key Status Card */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Current Active Fallback
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-mono font-medium ${
                      globalKeyInfo.configured
                        ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/80'
                        : 'bg-amber-950/80 text-amber-400 border border-amber-800/80'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        globalKeyInfo.configured ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                    {globalKeyInfo.configured ? 'Active & Configured' : 'No Fallback Key'}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div className="font-mono text-sm text-indigo-300 font-bold tracking-wider">
                    {globalKeyInfo.maskedKey || 'No key set'}
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
                    <Database className="w-3 h-3 text-slate-500" />
                    Source: {globalKeyInfo.source === 'firestore' ? 'Firestore DB' : globalKeyInfo.source === 'env' ? 'Server Env (.env)' : 'None'}
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed pt-1 border-t border-slate-800/60">
                  When an individual client agent has no custom API key or hits quota limits, the engine immediately uses this fallback key.
                </p>
              </div>

              {/* Update Key Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-200">
                    Update Fallback Gemini API Key
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                  >
                    {showKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {showKey ? 'Hide' : 'Reveal'}
                  </button>
                </div>

                <input
                  type={showKey ? 'text' : 'password'}
                  value={candidateKey}
                  onChange={(e) => {
                    setCandidateKey(e.target.value);
                    setTestResult(null);
                    setStatusMessage(null);
                  }}
                  placeholder="AIzaSy..."
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-600 font-mono focus:outline-none transition-all"
                />

                <p className="text-[11px] text-slate-400">
                  Leave blank to keep using your current <span className="font-mono text-slate-300">.env</span> key. Stored safely server-side & synced to Firestore.
                </p>
              </div>

              {/* Tier 3 Default Fallback Models (.env vs Firestore override) */}
              <div className="pt-4 border-t border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    Tier 3 Default Fallback Models
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    Used when agent tiers fail
                  </span>
                </div>

                <ModelPicker
                  label={`Global Live Voice Model (${globalKeyInfo.liveModelSource === 'firestore' ? 'UI Override' : '.env'}: ${globalKeyInfo.liveModel || 'gemini-4-live'})`}
                  value={liveModelOverride}
                  onChange={setLiveModelOverride}
                  presets={LIVE_MODEL_PRESETS}
                  allowEmpty
                  emptyLabel={`Use .env default (${globalKeyInfo.envLiveModel || 'gemini-4-live'})`}
                  placeholder="Custom live model ID..."
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ModelPicker
                    label={`Global TTS Model (${globalKeyInfo.ttsModelSource === 'firestore' ? 'Override' : '.env'})`}
                    value={ttsModelOverride}
                    onChange={setTtsModelOverride}
                    presets={TTS_MODEL_PRESETS}
                    allowEmpty
                    emptyLabel={`.env (${globalKeyInfo.envTtsModel || 'gemini-3.8-flash-lite-tts'})`}
                    placeholder="Custom TTS model..."
                  />
                  <ModelPicker
                    label={`Global Text/Test Model (${globalKeyInfo.textModelSource === 'firestore' ? 'Override' : '.env'})`}
                    value={textModelOverride}
                    onChange={setTextModelOverride}
                    presets={TEXT_MODEL_PRESETS}
                    allowEmpty
                    emptyLabel={`.env (${globalKeyInfo.envTextModel || 'gemini-helium'})`}
                    placeholder="Custom text model..."
                  />
                </div>
              </div>

              {testResult && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                    testResult.valid
                      ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
                      : 'bg-rose-950/40 border-rose-800/60 text-rose-300'
                  }`}
                >
                  {testResult.valid ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1">
                    <span className="font-semibold block">
                      {testResult.valid ? 'Verification Passed' : 'Key Verification Failed'}
                    </span>
                    <span className="text-[11px] opacity-90">{testResult.message || testResult.error}</span>
                  </div>
                </div>
              )}

              {statusMessage && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                    statusMessage.success
                      ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
                      : 'bg-rose-950/40 border-rose-800/60 text-rose-300'
                  }`}
                >
                  {statusMessage.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 text-[11px] font-medium">{statusMessage.text}</div>
                </div>
              )}
            </>
          ) : (
            /* Resend Email Delivery Tab */
            <div className="space-y-4">
              {/* Resend Status Card */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Resend Transactional Mailer
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-mono font-medium ${
                      resendInfo.configured
                        ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/80'
                        : 'bg-amber-950/80 text-amber-400 border border-amber-800/80'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        resendInfo.configured ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                    {resendInfo.configured ? 'Resend Active' : 'API Key Missing'}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div className="font-mono text-sm text-indigo-300 font-bold tracking-wider">
                    {resendInfo.maskedApiKey || 'No Resend API key set'}
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
                    <Database className="w-3 h-3 text-slate-500" />
                    Source: {resendInfo.source === 'firestore' ? 'Firestore DB' : resendInfo.source === 'env' ? 'Server Env (.env)' : 'None'}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800/60 space-y-1 text-[11px]">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Sender Preview:</span>
                    <span className="font-mono text-slate-200 truncate max-w-[240px]">
                      "{resendInfo.fromName}" &lt;{resendInfo.fromEmail}&gt;
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Reply-To Header:</span>
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                      <Reply className="w-3 h-3" />
                      Captured Caller Email (Auto)
                    </span>
                  </div>
                </div>
              </div>

              {/* Resend API Key Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-200">
                    Resend API Key (Optional override over server .env)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowResendKey(!showResendKey)}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                  >
                    {showResendKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {showResendKey ? 'Hide' : 'Reveal'}
                  </button>
                </div>
                <input
                  type={showResendKey ? 'text' : 'password'}
                  value={candidateResendKey}
                  onChange={(e) => {
                    setCandidateResendKey(e.target.value);
                    setResendTestResult(null);
                    setResendMessage(null);
                  }}
                  placeholder={resendInfo.configured ? 'Leave blank to keep existing key, or paste re_...' : 're_...'}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-600 font-mono focus:outline-none transition-all"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Zero expiring OAuth tokens. Persistent 24/7 delivery.</span>
                  <a
                    href="https://resend.com/api-keys"
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1"
                  >
                    Get Key <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* Agency Sender Identity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-200">
                    Agency Display Name
                  </label>
                  <input
                    type="text"
                    value={fromNameInput}
                    onChange={(e) => setFromNameInput(e.target.value)}
                    placeholder="AutomateMind Agency"
                    className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-200">
                    Sender From Email
                  </label>
                  <input
                    type="email"
                    value={fromEmailInput}
                    onChange={(e) => setFromEmailInput(e.target.value)}
                    placeholder="onboarding@resend.dev"
                    className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-600 font-mono focus:outline-none"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                <strong>Free Tier Default:</strong> <code className="text-indigo-300">onboarding@resend.dev</code> works immediately at $0 cost with professional agency branding (<code className="text-slate-300">AutomateMind Agency</code>). Verify a custom domain in Resend anytime to send from e.g. <code className="text-slate-300">leads@automatemind.agency</code>.
              </p>

              {resendTestResult && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                    resendTestResult.valid
                      ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
                      : 'bg-rose-950/40 border-rose-800/60 text-rose-300'
                  }`}
                >
                  {resendTestResult.valid ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <span className="text-[11px]">{resendTestResult.message || resendTestResult.error}</span>
                </div>
              )}

              {resendMessage && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                    resendMessage.success
                      ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
                      : 'bg-rose-950/40 border-rose-800/60 text-rose-300'
                  }`}
                >
                  {resendMessage.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <span className="text-[11px] font-medium">{resendMessage.text}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        {activeTab === 'gemini' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-t border-slate-800 bg-slate-950/40 shrink-0">
            {confirmingResetGemini ? (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-rose-300">Reset to server default?</span>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isLoading || isTesting}
                  className="px-2.5 py-1 text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingResetGemini(false)}
                  className="px-2 py-1 text-[11px] font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingResetGemini(true)}
                disabled={isLoading || isTesting}
                className="text-xs font-medium text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
              >
                Reset to Server Default
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTestKey}
                disabled={isTesting || !candidateKey.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors cursor-pointer disabled:opacity-40"
              >
                {isTesting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-indigo-400" />}
                {isTesting ? 'Verifying...' : 'Test Connection'}
              </button>

              <button
                type="button"
                onClick={handleSaveGlobalKey}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-sm transition-colors cursor-pointer disabled:opacity-40"
              >
                {isLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                Save & Activate
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-t border-slate-800 bg-slate-950/40 shrink-0">
            {confirmingResetResend ? (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-rose-300">Revert to .env defaults?</span>
                <button
                  type="button"
                  onClick={handleResetResend}
                  disabled={isSavingResend || isTestingResend}
                  className="px-2.5 py-1 text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingResetResend(false)}
                  className="px-2 py-1 text-[11px] font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingResetResend(true)}
                disabled={isSavingResend || isTestingResend}
                className="text-xs font-medium text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
              >
                Reset to Server .env
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTestResendKey}
                disabled={isTestingResend || !candidateResendKey.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors cursor-pointer disabled:opacity-40"
              >
                {isTestingResend ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-indigo-400" />}
                {isTestingResend ? 'Checking...' : 'Verify Key'}
              </button>

              <button
                type="button"
                onClick={handleSaveResendConfig}
                disabled={isSavingResend}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-sm transition-colors cursor-pointer disabled:opacity-40"
              >
                {isSavingResend ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                Save Resend Config
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
