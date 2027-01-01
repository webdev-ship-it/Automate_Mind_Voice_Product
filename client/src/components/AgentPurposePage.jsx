/**
 * ============================================================================
 * AutomateMind Voice Platform - Agent Purpose & Prompt Directive Page
 * ============================================================================
 * 
 * Purpose:
 *   Configures the core identity, intelligence, and spoken personality of a voice agent:
 *     1. Business Identity: Company name, virtual assistant name, category tags.
 *     2. Spoken Dialogue: Opening greeting, closing parting sentence, language.
 *     3. System Directives & FAQ: Detailed prompt rules and business knowledge base.
 *     4. Silence Watchdog Escalation: 3-strike human conversational recovery.
 *     5. Client API Key & BYAK Fallback: Custom key configuration with auto fallback.
 * 
 * Architecture Role: Agent Identity & Prompt Directive Editor (View Component)
 */

import React, { useState, useEffect } from 'react';
import {
  Save,
  RotateCcw,
  PhoneCall,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Clock,
  Sparkles,
  Volume2,
  MessageSquare,
  Key,
  Eye,
  EyeOff,
  Tag,
  Briefcase,
  Cpu,
  ShieldCheck
} from 'lucide-react';
import { GEMINI_VOICES } from '../constants/presets';
import { LIVE_MODEL_PRESETS } from '../constants/aiModels';
import ModelPicker from './ModelPicker';
import { apiFetch } from '../config/api';

export default function AgentPurposePage({
  site,
  onSave,
  onOpenTestModal,
  isSaving,
  saveStatus,
}) {
  const [draft, setDraft] = useState({ ...site });
  const [errors, setErrors] = useState({});
  const [isDirty, setIsDirty] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [newCustomApiKey, setNewCustomApiKey] = useState('');
  const [clearCustomApiKey, setClearCustomApiKey] = useState(false);
  const [showFallbackKey, setShowFallbackKey] = useState(false);
  const [newFallbackApiKey, setNewFallbackApiKey] = useState('');
  const [clearFallbackApiKey, setClearFallbackApiKey] = useState(false);
  const [testingTier, setTestingTier] = useState(null); // 'primary' | 'agent_backup' | null
  const [tierTestResults, setTierTestResults] = useState({}); // { primary?: {...}, agent_backup?: {...} }

  useEffect(() => {
    setDraft({ ...site });
    setNewCustomApiKey('');
    setClearCustomApiKey(false);
    setNewFallbackApiKey('');
    setClearFallbackApiKey(false);
    setTestingTier(null);
    setTierTestResults({});
    setIsDirty(false);
    setErrors({});
  }, [site]);

  const handleChange = (field, value) => {
    setDraft((prev) => {
      const next = { ...prev, [field]: value };
      setIsDirty(true);
      return next;
    });
    // Clear field-specific validation error
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validate = () => {
    const errs = {};
    if (!draft.agentName || !draft.agentName.trim()) {
      errs.agentName = 'Agent name is required';
    }
    if (!draft.businessName || !draft.businessName.trim()) {
      errs.businessName = 'Business or website name is required';
    }
    if (!draft.welcomeGreeting || !draft.welcomeGreeting.trim()) {
      errs.welcomeGreeting = 'Welcome greeting is required';
    }
    if (!draft.closingGreeting || !draft.closingGreeting.trim()) {
      errs.closingGreeting = 'Closing greeting is required';
    }
    if (draft.maxCallDurationMinutes < 1 || draft.maxCallDurationMinutes > 60) {
      errs.maxCallDurationMinutes = 'Duration must be between 1 and 60 minutes';
    }
    if (draft.silenceTimeoutSeconds < 2 || draft.silenceTimeoutSeconds > 30) {
      errs.silenceTimeoutSeconds = 'Silence timeout must be between 2 and 30 seconds';
    }
    if (draft.dailyCallCap != null && (draft.dailyCallCap < 1 || draft.dailyCallCap > 1000)) {
      errs.dailyCallCap = 'Daily call cap must be between 1 and 1000';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = () => {
    if (!validate()) return;
    const payload = { ...draft };
    // Never overwrite saved keys with masked display metadata
    delete payload.customApiKey;
    delete payload.hasCustomApiKey;
    delete payload.maskedCustomApiKey;
    delete payload.fallbackApiKey;
    delete payload.hasFallbackApiKey;
    delete payload.maskedFallbackApiKey;
    if (clearCustomApiKey) {
      payload.clearCustomApiKey = true;
    } else if (newCustomApiKey.trim()) {
      payload.customApiKey = newCustomApiKey.trim();
    }
    if (clearFallbackApiKey) {
      payload.clearFallbackApiKey = true;
    } else if (newFallbackApiKey.trim()) {
      payload.fallbackApiKey = newFallbackApiKey.trim();
    }
    onSave(payload);
  };

  const handleTestTier = async (tier) => {
    setTestingTier(tier);
    setTierTestResults((prev) => ({ ...prev, [tier]: null }));
    try {
      const candidateKey = tier === 'agent_backup' ? newFallbackApiKey.trim() : newCustomApiKey.trim();
      const targetModel = tier === 'agent_backup'
        ? (draft.fallbackModel || draft.model || 'gemini-4-live')
        : (draft.model || 'gemini-4-live');

      const res = await apiFetch('/api/ai-logs/test-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: candidateKey || undefined,
          model: targetModel,
          siteId: site?.id,
          tier,
          mode: 'live',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.valid) {
        setTierTestResults((prev) => ({
          ...prev,
          [tier]: { valid: true, message: data.message || `Connected to ${data.model} (${data.latencyMs}ms)` },
        }));
      } else {
        setTierTestResults((prev) => ({
          ...prev,
          [tier]: { valid: false, message: data.error || 'Key/model test failed' },
        }));
      }
    } catch (err) {
      setTierTestResults((prev) => ({
        ...prev,
        [tier]: { valid: false, message: err?.message || 'Network error testing key/model' },
      }));
    } finally {
      setTestingTier(null);
    }
  };

  const handleReset = () => {
    setDraft({ ...site });
    setNewCustomApiKey('');
    setClearCustomApiKey(false);
    setNewFallbackApiKey('');
    setClearFallbackApiKey(false);
    setTierTestResults({});
    setIsDirty(false);
    setErrors({});
  };

  return (
    <div className="space-y-5 w-full pb-8">
      {/* Page Header & Action Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-white tracking-tight">Agent Purpose & Instructions</h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                isDirty
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                  : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${isDirty ? 'bg-amber-400' : 'bg-emerald-400'}`}
              ></span>
              {isDirty ? 'Unsaved Changes' : 'Saved to Firestore'}
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Configure agent identity, authoritative system instructions, opening & closing speech, and turn-taking rules.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleReset}
            disabled={!isDirty || isSaving}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          <button
            type="button"
            onClick={() => onOpenTestModal(draft)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-indigo-200 bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-700/60 rounded-lg transition-colors cursor-pointer"
          >
            <PhoneCall className="w-3.5 h-3.5 text-indigo-400" />
            Test Live Agent
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || isSaving}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:hover:bg-indigo-600 rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {isSaving ? 'Saving...' : 'Save Configuration'}
          </button>
        </div>
      </div>

      {/* Save Status Banners */}
      {saveStatus && saveStatus.success && (
        <div className="bg-emerald-950/40 border border-emerald-800/80 rounded-lg p-4 flex items-center gap-3 text-emerald-300 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>{saveStatus.message || 'Configuration permanently saved to Firestore DB. Active for all new calls.'}</span>
        </div>
      )}
      {saveStatus && saveStatus.error && (
        <div className="bg-rose-950/40 border border-rose-800/80 rounded-lg p-4 flex items-center gap-3 text-rose-300 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          <span>Save failed: {saveStatus.error}</span>
        </div>
      )}

      {/* Grid of Configuration Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Core Identity & Voice Settings */}
        <div className="space-y-6">
          {/* Freelancer Client Assignment Box */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-indigo-400" />
                Client Account & Grouping
              </span>
              <span className="text-[10px] font-mono text-slate-500 uppercase">Freelancer Workspace</span>
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Client Business Name
              </label>
              <input
                type="text"
                value={draft.clientName || draft.businessName || ''}
                onChange={(e) => handleChange('clientName', e.target.value)}
                placeholder="e.g. Apex Dental Clinic, Summit Law"
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none"
              />
              <p className="text-[11px] text-slate-500 mt-1">Identifies which client company owns this voice agent.</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1 flex items-center justify-between">
                <span>Client Category Tag</span>
                <span className="text-[10px] font-mono text-indigo-400 lowercase">#{draft.clientTag || 'general'}</span>
              </label>
              <div className="relative">
                <Tag className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3" />
                <input
                  type="text"
                  value={draft.clientTag || ''}
                  onChange={(e) => handleChange('clientTag', e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                  placeholder="e.g. dental, legal, ecommerce, realestate"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg pl-8 pr-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none font-mono text-xs"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Short tag for filtering agents on your agency dashboard.</p>
            </div>
          </div>

          {/* 3-Tier Gemini AI Keys & Model Fallback Configuration */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-indigo-400" />
                  AI Keys & Model Fallback
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Calls automatically fail over on quota (429), key, model, or connection errors.
                </p>
              </div>
              <span className="text-[11px] font-mono text-emerald-400 whitespace-nowrap">
                3-Tier Chain
              </span>
            </div>

            {/* Tier 1: Primary */}
            <div className="pt-3 border-t border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">Tier 1 · Primary API Key & Model</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleTestTier('primary')}
                    disabled={testingTier === 'primary' || (!newCustomApiKey.trim() && (!site?.hasCustomApiKey || clearCustomApiKey))}
                    className="text-[11px] font-medium text-indigo-400 hover:text-indigo-300 disabled:opacity-40 cursor-pointer"
                  >
                    {testingTier === 'primary' ? 'Testing...' : 'Test Primary'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="text-[11px] text-slate-400 hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    {showApiKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {showApiKey ? 'Hide' : 'Reveal'}
                  </button>
                </div>
              </div>

              <div className="relative">
                <Key className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type={showApiKey ? 'text' : 'password'}
                  value={newCustomApiKey}
                  onChange={(e) => {
                    setNewCustomApiKey(e.target.value);
                    setClearCustomApiKey(false);
                    setIsDirty(true);
                  }}
                  placeholder={
                    site?.hasCustomApiKey && !clearCustomApiKey
                      ? `Saved: ${site.maskedCustomApiKey || '••••••'} (type to replace)`
                      : 'AIzaSy... (leave blank to use Backup / Global .env)'
                  }
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-100 placeholder-slate-600 font-mono focus:outline-none"
                />
              </div>

              {site?.hasCustomApiKey && (
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono text-emerald-400">
                    {clearCustomApiKey
                      ? 'Will clear on Save'
                      : `Saved: ${site.maskedCustomApiKey || '••••'}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setClearCustomApiKey((prev) => !prev);
                      setNewCustomApiKey('');
                      setIsDirty(true);
                    }}
                    className="text-rose-400 hover:text-rose-300 underline cursor-pointer"
                  >
                    {clearCustomApiKey ? 'Keep saved key' : 'Clear key'}
                  </button>
                </div>
              )}

              <ModelPicker
                label="Primary Live Voice Model"
                value={draft.model || 'gemini-4-live'}
                onChange={(val) => handleChange('model', val)}
                presets={LIVE_MODEL_PRESETS}
                placeholder="Enter custom live model ID..."
              />

              {tierTestResults.primary && (
                <p className={`text-[11px] font-medium ${tierTestResults.primary.valid ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {tierTestResults.primary.message}
                </p>
              )}
            </div>

            {/* Tier 2: Agent Backup */}
            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">Tier 2 · Backup API Key & Model</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleTestTier('agent_backup')}
                    disabled={testingTier === 'agent_backup' || (!newFallbackApiKey.trim() && (!site?.hasFallbackApiKey || clearFallbackApiKey))}
                    className="text-[11px] font-medium text-indigo-400 hover:text-indigo-300 disabled:opacity-40 cursor-pointer"
                  >
                    {testingTier === 'agent_backup' ? 'Testing...' : 'Test Backup'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFallbackKey(!showFallbackKey)}
                    className="text-[11px] text-slate-400 hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    {showFallbackKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {showFallbackKey ? 'Hide' : 'Reveal'}
                  </button>
                </div>
              </div>

              <div className="relative">
                <Key className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type={showFallbackKey ? 'text' : 'password'}
                  value={newFallbackApiKey}
                  onChange={(e) => {
                    setNewFallbackApiKey(e.target.value);
                    setClearFallbackApiKey(false);
                    setIsDirty(true);
                  }}
                  placeholder={
                    site?.hasFallbackApiKey && !clearFallbackApiKey
                      ? `Saved: ${site.maskedFallbackApiKey || '••••••'} (type to replace)`
                      : 'Optional second free Gemini API key (AIzaSy...)'
                  }
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-100 placeholder-slate-600 font-mono focus:outline-none"
                />
              </div>

              {site?.hasFallbackApiKey && (
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono text-emerald-400">
                    {clearFallbackApiKey
                      ? 'Will clear on Save'
                      : `Saved: ${site.maskedFallbackApiKey || '••••'}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setClearFallbackApiKey((prev) => !prev);
                      setNewFallbackApiKey('');
                      setIsDirty(true);
                    }}
                    className="text-rose-400 hover:text-rose-300 underline cursor-pointer"
                  >
                    {clearFallbackApiKey ? 'Keep saved key' : 'Clear key'}
                  </button>
                </div>
              )}

              <ModelPicker
                label="Backup Live Voice Model"
                value={draft.fallbackModel || ''}
                onChange={(val) => handleChange('fallbackModel', val)}
                presets={LIVE_MODEL_PRESETS}
                allowEmpty
                emptyLabel="Use same model as Primary / Global"
                placeholder="Enter custom backup model ID..."
              />

              {tierTestResults.agent_backup && (
                <p className={`text-[11px] font-medium ${tierTestResults.agent_backup.valid ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {tierTestResults.agent_backup.message}
                </p>
              )}
            </div>

            {/* Active Failover Chain Explainer */}
            <div className="pt-3 border-t border-slate-800 text-[11px] text-slate-400 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-slate-200">Tier 3 Global Fallback:</span> If both keys/models above fail, calls automatically fall back to your global key and model from <span className="font-mono text-slate-300">.env</span> / Global Settings. Every switch is recorded in <span className="text-indigo-300">AI Logs</span>.
              </div>
            </div>
          </div>

          {/* Identity Box */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              Agent Identity
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Agent Name <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                value={draft.agentName || ''}
                onChange={(e) => handleChange('agentName', e.target.value)}
                placeholder="e.g. Aura, Alex, Sophia"
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none"
              />
              {errors.agentName && <p className="text-xs text-rose-400 mt-1">{errors.agentName}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Business or Website Name <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                value={draft.businessName || ''}
                onChange={(e) => handleChange('businessName', e.target.value)}
                placeholder="e.g. AutomateMind Corp"
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none"
              />
              {errors.businessName && <p className="text-xs text-rose-400 mt-1">{errors.businessName}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Primary Agent Purpose
              </label>
              <textarea
                rows={3}
                value={draft.purpose || ''}
                onChange={(e) => handleChange('purpose', e.target.value)}
                placeholder="Briefly state what this agent is responsible for..."
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none resize-none"
              />
            </div>
          </div>

          {/* Voice Model & Language */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-indigo-400" />
              Gemini Live Voice Model
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Default Voice <span className="text-indigo-400 font-mono text-[11px]">(Kore recommended)</span>
              </label>
              <select
                value={draft.voice || 'Kore'}
                onChange={(e) => handleChange('voice', e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none"
              >
                {GEMINI_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.gender}) - {v.tone.slice(0, 35)}...
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Powered by Gemini Live API voice synthesis. Sculpt acoustic nuances in the Voice Studio.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Language Preference
              </label>
              <select
                value={draft.language || 'en-US'}
                onChange={(e) => handleChange('language', e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none"
              >
                <option value="en-US">English (United States)</option>
                <option value="en-GB">English (United Kingdom)</option>
                <option value="es-ES">Spanish (Spain / LatAm)</option>
                <option value="fr-FR">French (France)</option>
                <option value="de-DE">German (Germany)</option>
                <option value="ja-JP">Japanese (Japan)</option>
              </select>
            </div>
          </div>

          {/* Call Session & Turn-Taking Rules */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-400" />
              Turn-Taking & Session Limits
            </h2>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Maximum Call Duration</span>
                <span className="font-mono text-indigo-400 font-semibold">{draft.maxCallDurationMinutes || 10} mins</span>
              </div>
              <input
                type="range"
                min="1"
                max="60"
                step="1"
                value={draft.maxCallDurationMinutes || 10}
                onChange={(e) => handleChange('maxCallDurationMinutes', Number(e.target.value))}
                className="w-full accent-indigo-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Prevents runaway usage. The agent will cleanly conclude the call at this cutoff.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-800">
              <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                <span>Daily Call Cap (Free-Tier Quota Shield)</span>
                <span className="font-mono text-emerald-400 font-semibold">{draft.dailyCallCap ?? 50} / day</span>
              </div>
              <input
                type="number"
                min="1"
                max="1000"
                value={draft.dailyCallCap ?? 50}
                onChange={(e) => handleChange('dailyCallCap', Math.max(1, Math.min(1000, Number(e.target.value) || 50)))}
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-100 focus:outline-none"
              />
              {errors.dailyCallCap && <p className="text-xs text-rose-400 mt-1">{errors.dailyCallCap}</p>}
              <p className="text-[11px] text-slate-500 mt-1">
                Resets automatically at 00:00 UTC. Protects your free Gemini quota from abuse spikes.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <label className="text-xs font-semibold text-slate-200 flex items-center gap-2">
                    <span>Silence Detection & Follow-up</span>
                  </label>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Engage callers who pause, with natural context-aware check-ins and 3-strike auto-disconnect.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.silenceFollowupEnabled !== false}
                  onChange={(e) => handleChange('silenceFollowupEnabled', e.target.checked)}
                  className="rounded bg-slate-950 border-slate-700 text-indigo-600 focus:ring-0 cursor-pointer"
                />
              </div>

              {draft.silenceFollowupEnabled !== false && (
                <div className="space-y-4 pt-1">
                  {/* Manual Silence Trigger Delay */}
                  <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-300">Silence Trigger Delay (Manual Setup)</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="3"
                          max="30"
                          value={draft.silenceTimeoutSeconds || 5}
                          onChange={(e) => handleChange('silenceTimeoutSeconds', Math.max(2, Math.min(60, Number(e.target.value))))}
                          className="w-14 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-xs font-mono text-center text-indigo-300 font-bold focus:outline-none focus:border-indigo-500"
                        />
                        <span className="font-mono text-slate-400 text-[11px]">sec</span>
                      </div>
                    </div>

                    <input
                      type="range"
                      min="3"
                      max="30"
                      step="1"
                      value={draft.silenceTimeoutSeconds || 5}
                      onChange={(e) => handleChange('silenceTimeoutSeconds', Number(e.target.value))}
                      className="w-full accent-indigo-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                    />

                    {/* Quick Pick Delay Presets */}
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-slate-500">Quick presets:</span>
                      <div className="flex items-center gap-1.5">
                        {[3, 5, 8, 10, 15, 20].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => handleChange('silenceTimeoutSeconds', sec)}
                            className={`px-2 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                              (draft.silenceTimeoutSeconds || 5) === sec
                                ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500/70 font-bold'
                                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Follow-up Mode Selector */}
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-300">
                      Follow-up Generation Mode
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleChange('silenceFollowupMode', 'dynamic')}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          (draft.silenceFollowupMode || 'dynamic') === 'dynamic'
                            ? 'bg-indigo-600/20 border-indigo-500 ring-1 ring-indigo-500 text-white'
                            : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:bg-slate-950 hover:text-slate-200'
                        }`}
                      >
                        <span className="text-xs font-semibold block">Dynamic Topic Follow-up</span>
                        <span className="text-[10px] text-indigo-400 font-mono mt-0.5">(Recommended)</span>
                        <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                          Generates unique human-like check-ins referencing the caller's ongoing topic.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleChange('silenceFollowupMode', 'custom')}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          draft.silenceFollowupMode === 'custom'
                            ? 'bg-indigo-600/20 border-indigo-500 ring-1 ring-indigo-500 text-white'
                            : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:bg-slate-950 hover:text-slate-200'
                        }`}
                      >
                        <span className="text-xs font-semibold block">Static Custom Prompt</span>
                        <span className="text-[10px] text-slate-500 font-mono mt-0.5">Fixed Sentence</span>
                        <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                          Always speaks an exact predetermined sentence upon silence.
                        </p>
                      </button>
                    </div>

                    {draft.silenceFollowupMode === 'custom' && (
                      <div className="pt-1">
                        <label className="block text-[11px] font-medium text-slate-300 mb-1">
                          Custom Silence Prompt
                        </label>
                        <input
                          type="text"
                          value={draft.silenceFollowupPrompt || ''}
                          onChange={(e) => handleChange('silenceFollowupPrompt', e.target.value)}
                          placeholder="e.g. Take your time. Is there anything else you'd like to know?"
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    )}
                  </div>

                  {/* 3-Strike Disconnect Escalation Policy Visualizer */}
                  <div className="bg-slate-950/90 border border-slate-800/90 rounded-lg p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-300">3-Strike Natural Escalation Flow:</span>
                      <span className="font-mono text-[10px] text-emerald-400">Continuous Loop Protected</span>
                    </div>

                    <div className="space-y-1.5 text-[11px] text-slate-400">
                      <div className="flex items-start gap-2">
                        <span className="font-mono text-indigo-400 font-bold shrink-0">1.</span>
                        <span><strong>1st Silence:</strong> Natural, brief follow-up referencing the recent topic.</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="font-mono text-indigo-400 font-bold shrink-0">2.</span>
                        <span><strong>2nd Silence:</strong> Gentle reminder check-in if the caller needs more time.</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="font-mono text-rose-400 font-bold shrink-0">3.</span>
                        <span><strong>3rd Silence:</strong> Speaks natural farewell greeting below and cleanly disconnects the call.</span>
                      </div>
                    </div>
                  </div>

                  {/* Closing Greeting Spoken on 3rd Silence */}
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      3rd-Strike Silence Farewell Message
                    </label>
                    <textarea
                      rows={2}
                      value={draft.silenceClosingMessage || "I haven't heard from you in a moment, so I'll let you go for now. Feel free to reach back out anytime. Have a wonderful day!"}
                      onChange={(e) => handleChange('silenceClosingMessage', e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-600 focus:outline-none resize-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleChange('silenceClosingMessage', "I haven't heard from you in a moment, so I'll let you go for now. Feel free to reach back out anytime. Have a wonderful day!")}
                      className="text-[11px] text-indigo-400 hover:text-indigo-300 mt-0.5 cursor-pointer"
                    >
                      Reset to default farewell
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Columns: Greetings & System Prompt */}
        <div className="lg:col-span-2 space-y-6">
          {/* Greetings Section */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-indigo-400" />
              Authoritative Spoken Greetings
            </h2>
            <p className="text-xs text-slate-400">
              These greetings are executed as genuine audible speech by Gemini Live. The initial greeting is spoken exactly once upon call start, and the closing greeting plays when the caller hangs up.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Welcome Greeting (Spoken upon connection) <span className="text-rose-400">*</span>
                </label>
                <textarea
                  rows={3}
                  value={draft.welcomeGreeting || ''}
                  onChange={(e) => handleChange('welcomeGreeting', e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none resize-none"
                />
                {errors.welcomeGreeting && <p className="text-xs text-rose-400 mt-1">{errors.welcomeGreeting}</p>}
                <button
                  type="button"
                  onClick={() => handleChange('welcomeGreeting', 'Hello! Welcome to AutomateMind. How can I help you today?')}
                  className="text-[11px] text-indigo-400 hover:text-indigo-300 mt-1 cursor-pointer"
                >
                  Reset to default greeting
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Closing Greeting (Spoken upon ending call) <span className="text-rose-400">*</span>
                </label>
                <textarea
                  rows={3}
                  value={draft.closingGreeting || ''}
                  onChange={(e) => handleChange('closingGreeting', e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none resize-none"
                />
                {errors.closingGreeting && <p className="text-xs text-rose-400 mt-1">{errors.closingGreeting}</p>}
                <button
                  type="button"
                  onClick={() => handleChange('closingGreeting', 'Thank you for your time. Have a great day!')}
                  className="text-[11px] text-indigo-400 hover:text-indigo-300 mt-1 cursor-pointer"
                >
                  Reset to default closing
                </button>
              </div>
            </div>
          </div>

          {/* Complete System Instructions */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <span>System Instructions & Behavioral Directives</span>
              </label>
              <span className="text-xs text-slate-500 font-mono">
                {(draft.systemInstructions || '').length} characters
              </span>
            </div>
            <p className="text-xs text-slate-400">
              This prompt is transmitted directly to the Gemini Live session on connection setup.
            </p>
            <textarea
              rows={8}
              value={draft.systemInstructions || ''}
              onChange={(e) => handleChange('systemInstructions', e.target.value)}
              placeholder="Define behavioral rules, tone of voice, boundaries, and brevity guidelines..."
              className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg p-3 text-sm font-mono text-slate-200 placeholder-slate-600 focus:outline-none leading-relaxed"
            />
          </div>

          {/* Business Knowledge & FAQ */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-indigo-400" />
                <span>Business Information & FAQ Reference</span>
              </label>
              <span className="text-xs text-slate-500 font-mono">
                {(draft.faq || '').length} characters
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Provide product details, pricing points, business hours, and common questions. The agent uses this as grounded context during calls.
            </p>
            <textarea
              rows={6}
              value={draft.faq || ''}
              onChange={(e) => handleChange('faq', e.target.value)}
              placeholder="Q: What services do you offer?&#10;A: We provide...&#10;&#10;Q: What are your office hours?&#10;A: Monday through Friday, 9am to 6pm EST."
              className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg p-3 text-sm text-slate-200 placeholder-slate-600 focus:outline-none leading-relaxed"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
