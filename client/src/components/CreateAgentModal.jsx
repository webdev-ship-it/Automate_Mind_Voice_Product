/**
 * ============================================================================
 * AutomateMind Voice Platform - Create Voice Agent Modal
 * ============================================================================
 * 
 * Purpose:
 *   Provides an intuitive, beginner-friendly wizard dialog for creating a brand-new
 *   client voice agent instance. When an agency onboards a new client (or a user adds
 *   a new website), this modal gathers:
 *     1. Basic Info: Site Name, Domain (for origin validation and CORS security).
 *     2. Industry Template: Pre-populates proven system directives, FAQ items, and voice.
 *     3. Voice Selection: Choose initial Gemini Live voice (Puck, Charon, Kore, Fenrir, Aoede).
 *     4. Initial Greeting: What the agent says immediately upon connection.
 *     5. Optional Client API Key (BYAK): Allow client to provide their own key or fallback.
 * 
 * Architecture Role: Presentation Modal / Form Controller (Frontend)
 */

import React, { useState } from 'react';
import ModelPicker from './ModelPicker';
import { LIVE_MODEL_PRESETS } from '../constants/aiModels';
import {
  X,
  Sparkles,
  Building2,
  Globe,
  Mic2,
  Key,
  MessageSquare,
  Briefcase,
  AlertCircle
} from 'lucide-react';
import { GEMINI_VOICES } from '../constants/presets';

/**
 * Industry-specific Starter Templates:
 * Gives beginner developers and agencies instant boilerplate prompt setups.
 */
const INDUSTRY_TEMPLATES = [
  {
    id: 'dental',
    name: 'Healthcare & Dental',
    icon: '🦷',
    description: 'Patient appointment scheduling, insurance verification, dental emergencies.',
    defaultGreeting: 'Hello! Thank you for calling Pearl Dental Care. How can I help you today?',
    defaultVoice: 'Aoede',
    directives: 'You are the friendly receptionist for Pearl Dental Care. Help patients schedule, reschedule, or check available openings. Be warm, empathetic, and professional. Collect patient full name, callback number, and reason for visit.'
  },
  {
    id: 'legal',
    name: 'Legal & Law Firm',
    icon: '⚖️',
    description: 'Intake qualification, consultation booking, case matter triage.',
    defaultGreeting: 'Thank you for calling Sterling & Associates. Are you looking to schedule an initial consultation?',
    defaultVoice: 'Fenrir',
    directives: 'You are the professional legal intake specialist at Sterling & Associates. Politely determine if the caller has an active case, collect their contact information, and offer a scheduled consultation. Do not give legal advice.'
  },
  {
    id: 'ecommerce',
    name: 'E-Commerce & Retail',
    icon: '🛍️',
    description: 'Order tracking, return policies, product recommendations.',
    defaultGreeting: 'Hi there! Welcome to Aurora Boutique support. Do you need help with an order or product?',
    defaultVoice: 'Kore',
    directives: 'You are Aurora Boutique customer support. Assist customers with finding order details, return windows (30 days), and sizing advice. Always remain energetic, concise, and helpful.'
  },
  {
    id: 'realestate',
    name: 'Real Estate & Property',
    icon: '🏡',
    description: 'Property tour scheduling, listing inquiries, pre-qualification.',
    defaultGreeting: 'Hello! You’ve reached Skyline Realty. Are you interested in touring one of our properties?',
    defaultVoice: 'Charon',
    directives: 'You are the leasing assistant for Skyline Realty. Inquire whether the caller is looking to buy, sell, or rent, note down their target budget and neighborhood, and book a tour.'
  },
  {
    id: 'custom',
    name: 'General / Custom',
    icon: '⚡',
    description: 'Blank template for custom business logic and workflows.',
    defaultGreeting: 'Hello! Thank you for calling. How can I assist you today?',
    defaultVoice: 'Puck',
    directives: 'You are an intelligent, articulate voice assistant for this company. Answer questions accurately and offer to take a message or schedule follow-ups.'
  }
];

export default function CreateAgentModal({ isOpen, onClose, onCreate }) {
  // Local form state
  const [siteName, setSiteName] = useState('');
  const [allowedOrigins, setAllowedOrigins] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('dental');
  const [selectedVoice, setSelectedVoice] = useState('Aoede');
  const [customGreeting, setCustomGreeting] = useState(INDUSTRY_TEMPLATES[0].defaultGreeting);
  const [customApiKey, setCustomApiKey] = useState('');
  const [primaryModel, setPrimaryModel] = useState('gemini-4-live');
  const [fallbackApiKey, setFallbackApiKey] = useState('');
  const [fallbackModel, setFallbackModel] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // If modal is closed, render nothing to keep DOM light
  if (!isOpen) return null;

  /**
   * Switches template and updates greeting & voice defaults
   */
  const handleTemplateChange = (templateId) => {
    setSelectedTemplate(templateId);
    const template = INDUSTRY_TEMPLATES.find((t) => t.id === templateId);
    if (template) {
      setSelectedVoice(template.defaultVoice);
      setCustomGreeting(template.defaultGreeting);
    }
  };

  /**
   * Submits form to create the agent on backend & Firestore
   */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Input validation
    const trimmedName = siteName.trim();
    if (!trimmedName) {
      setError('Please provide a descriptive name for this voice agent.');
      return;
    }

    const template = INDUSTRY_TEMPLATES.find((t) => t.id === selectedTemplate) || INDUSTRY_TEMPLATES[4];

    // Generate clean ID from name: "Apex Dental" -> "apex-dental"
    const slug = trimmedName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'agent';
    const siteId = `${slug}-${Math.random().toString(36).substring(2, 6)}`;

    // Parse allowed origins (comma or space separated)
    const originsList = allowedOrigins
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    // Build fresh agent payload
    const newSitePayload = {
      siteId,
      siteName: trimmedName,
      allowedOrigins: originsList.length > 0 ? originsList : ['*'],
      customApiKey: customApiKey.trim() || undefined,
      model: primaryModel.trim() || 'gemini-4-live',
      fallbackApiKey: fallbackApiKey.trim() || undefined,
      fallbackModel: fallbackModel.trim() || '',
      voiceSettings: {
        voiceName: selectedVoice,
        speakingRate: 1.0,
        pitch: 0.0
      },
      dspSettings: {
        warmth: 0.2,
        crispness: 0.3,
        radioEffect: false,
        roomAmbience: 'clean',
        bassBoost: 0.1,
        trebleAir: 0.2,
        noiseGateThreshold: -45,
        eqBands: [0, 0, 0, 0, 0, 0, 0, 0]
      },
      promptConfig: {
        systemPrompt: template.directives,
        greetingMessage: customGreeting.trim() || template.defaultGreeting,
        silenceTimeoutSec: 8,
        temperature: 0.7,
        faqItems: [
          {
            question: 'What are your hours of operation?',
            answer: 'We are open Monday through Friday from 9 AM to 6 PM, and Saturday 10 AM to 2 PM.'
          },
          {
            question: 'Where are you located?',
            answer: 'Our main office is located downtown, with free parking available for visitors.'
          }
        ]
      },
      widgetConfig: {
        themeColor: '#6366f1',
        position: 'bottom-right',
        buttonText: 'Talk to AI',
        tooltipText: 'Need quick help? Click to speak live!',
        avatarStyle: 'wave',
        borderRadius: 28,
        offsetX: 24,
        offsetY: 24,
        pulseAnimation: true,
        customCss: ''
      }
    };

    try {
      setIsSubmitting(true);
      await onCreate(newSitePayload);
      onClose();
    } catch (err) {
      console.error('Failed to create agent:', err);
      setError(err.message || 'Failed to create voice agent. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
    >
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600/20 text-indigo-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Create Client Voice Agent</h2>
              <p className="text-xs text-slate-400">Deploy an autonomous Gemini Live voice representative for a client website</p>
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

        {/* Modal Body / Scrollable Form */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-6 flex-1">
          {error && (
            <div className="flex items-center gap-2 p-3 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Basic Identifiers */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                Client / Company Name *
              </label>
              <input
                type="text"
                required
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                placeholder="e.g., Summit Dental Care"
                className="w-full px-3.5 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-indigo-400" />
                Allowed Domain / Origin
              </label>
              <input
                type="text"
                value={allowedOrigins}
                onChange={(e) => setAllowedOrigins(e.target.value)}
                placeholder="e.g., summitdental.com, * for all"
                className="w-full px-3.5 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Section 2: Industry Template Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-indigo-400" />
              Industry Template (Pre-configured directives & FAQ)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {INDUSTRY_TEMPLATES.map((tmpl) => {
                const isSelected = selectedTemplate === tmpl.id;
                return (
                  <button
                    key={tmpl.id}
                    type="button"
                    onClick={() => handleTemplateChange(tmpl.id)}
                    className={`p-3 text-left rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                      isSelected
                        ? 'bg-indigo-600/10 border-indigo-500/50 ring-1 ring-indigo-500'
                        : 'bg-slate-950/50 border-slate-800/80 hover:border-slate-700'
                    }`}
                  >
                    <span className="text-xl shrink-0">{tmpl.icon}</span>
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-white">{tmpl.name}</h4>
                      <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                        {tmpl.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 3: Voice Selection & Greeting */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Mic2 className="w-3.5 h-3.5 text-indigo-400" />
                Vocal Persona (Gemini Live)
              </label>
              <select
                value={selectedVoice}
                onChange={(e) => setSelectedVoice(e.target.value)}
                className="w-full px-3.5 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-indigo-500"
              >
                {GEMINI_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.gender} - {v.tone})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-indigo-400" />
                Spoken Greeting Message
              </label>
              <input
                type="text"
                value={customGreeting}
                onChange={(e) => setCustomGreeting(e.target.value)}
                placeholder="What the agent says first..."
                className="w-full px-3.5 py-2 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Section 4: Primary & Backup API Keys + Models (Optional) */}
          <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-indigo-400" />
                AI Keys & Models (Optional 3-Tier Chain)
              </label>
              <span className="text-[10px] text-slate-500">Global .env fallback used if empty</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-slate-400">Tier 1 · Primary API Key</label>
                <input
                  type="password"
                  value={customApiKey}
                  onChange={(e) => setCustomApiKey(e.target.value)}
                  placeholder="AIzaSy... (optional)"
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white placeholder-slate-600 font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
              <ModelPicker
                label="Tier 1 · Primary Model"
                value={primaryModel}
                onChange={setPrimaryModel}
                presets={LIVE_MODEL_PRESETS}
                placeholder="Custom live model ID..."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-slate-400">Tier 2 · Backup API Key</label>
                <input
                  type="password"
                  value={fallbackApiKey}
                  onChange={(e) => setFallbackApiKey(e.target.value)}
                  placeholder="AIzaSy... (second free key)"
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white placeholder-slate-600 font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
              <ModelPicker
                label="Tier 2 · Backup Model"
                value={fallbackModel}
                onChange={setFallbackModel}
                presets={LIVE_MODEL_PRESETS}
                allowEmpty
                emptyLabel="Inherit Primary / Global"
                placeholder="Custom backup model ID..."
              />
            </div>
          </div>
        </form>

        {/* Modal Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-800 bg-slate-900/60">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting || !siteName.trim()}
            className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:pointer-events-none rounded-xl transition-all cursor-pointer shadow-lg shadow-indigo-600/20"
          >
            {isSubmitting ? 'Creating Agent...' : 'Create Voice Agent'}
          </button>
        </div>
      </div>
    </div>
  );
}
