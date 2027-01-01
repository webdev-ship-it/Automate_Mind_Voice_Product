/**
 * ============================================================================
 * AutomateMind Voice Platform - Real-Time Inbound Lead Generation & Dispatch
 * ============================================================================
 * 
 * Purpose:
 *   Configures real-time voice call lead extraction and automatic email dispatch:
 *     1. Trigger Topics: Appointment booking, quotes, emergencies, prospective clients.
 *     2. Field Extraction: Caller name, phone, email, urgency level, notes.
 *     3. Visual & Custom HTML Email Designer: Live multi-device preview with merge tags.
 *     4. Transactional Delivery: Resend transactional email API integration.
 * 
 * Architecture Role: Lead Capture & Email Dispatch Configuration (View Component)
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Mail,
  Send,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Users,
  ShieldCheck,
  Phone,
  Flame,
  ArrowRight,
  RefreshCw,
  ExternalLink,
  Sliders,
  Check,
  Tag,
  Clock,
  Inbox,
  Palette,
  Code,
  Eye,
  Smartphone,
  Monitor,
  RotateCcw,
  FileCode,
  Copy
} from 'lucide-react';
import { fetchEmailDeliveryStatus } from '../services/firebase';
import { apiFetch } from '../config/api';

const PRESET_TOPICS = [
  {
    title: 'Appointment Booking',
    desc: 'Callers wanting to schedule or inquire about an appointment, consultation, or visit',
  },
  {
    title: 'Service Pricing & Quotes',
    desc: 'Callers asking about pricing, package rates, estimates, or custom project quotes',
  },
  {
    title: 'Emergency / High Urgency',
    desc: 'Callers reporting urgent issues, immediate service requests, or same-day availability',
  },
  {
    title: 'General Prospective Client',
    desc: 'Any prospective client expressing interest in business services or requesting follow-up',
  },
];

const AVAILABLE_FIELDS = [
  { id: 'callerName', label: 'Caller Full Name' },
  { id: 'callerPhone', label: 'Telephone / Mobile Number' },
  { id: 'callerEmail', label: 'Email Address' },
  { id: 'urgency', label: 'Urgency Level (High / Medium / Standard)' },
  { id: 'timeline', label: 'Timeline or Preferred Date' },
  { id: 'budget', label: 'Budget or Scope Notes' },
];

const MERGE_TAGS = [
  { tag: '{{callerName}}', label: 'Caller Name', desc: 'Full or spoken caller name' },
  { tag: '{{callerPhone}}', label: 'Phone Number', desc: 'Caller telephone number' },
  { tag: '{{callerEmail}}', label: 'Email Address', desc: 'Caller email address' },
  { tag: '{{topic}}', label: 'Inquiry Topic', desc: 'Target discussion topic' },
  { tag: '{{urgency}}', label: 'Urgency Priority', desc: 'High / Medium / Standard' },
  { tag: '{{urgencyColor}}', label: 'Urgency Color', desc: 'Hex color for priority' },
  { tag: '{{summary}}', label: 'Call Summary', desc: 'AI conversation summary' },
  { tag: '{{keyNotes}}', label: 'Specific Notes', desc: 'Caller requests & notes' },
  { tag: '{{businessName}}', label: 'Business Name', desc: 'Client business name' },
  { tag: '{{agentName}}', label: 'Agent Name', desc: 'Voice assistant persona' },
  { tag: '{{callTime}}', label: 'Call Time', desc: 'Formatted time of call' },
];

const DEFAULT_BLANK_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{topic}}</title>
</head>
<body style="margin: 0; padding: 24px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; color: #0f172a;">
  <div style="max-width: 580px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <h2 style="margin: 0 0 12px 0; color: #4f46e5; font-size: 20px;">⚡ Inbound Voice Lead: {{callerName}}</h2>
    <p style="margin: 0 0 16px 0; font-size: 14px; color: #64748b;">Target Inquiry: <strong>{{topic}}</strong></p>
    
    <div style="background: #f1f5f9; border-radius: 8px; padding: 16px; margin-bottom: 16px;">
      <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Caller Name:</strong> {{callerName}}</p>
      <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Phone:</strong> <a href="tel:{{callerPhone}}" style="color: #4f46e5; text-decoration: none; font-weight: bold;">{{callerPhone}}</a></p>
      <p style="margin: 0 0 8px 0; font-size: 14px;"><strong>Email:</strong> <a href="mailto:{{callerEmail}}" style="color: #4f46e5; text-decoration: none;">{{callerEmail}}</a></p>
      <p style="margin: 0; font-size: 14px;"><strong>Priority:</strong> {{urgency}}</p>
    </div>

    <div style="margin-bottom: 20px;">
      <h3 style="font-size: 14px; margin: 0 0 6px 0; color: #334155;">Conversation Summary:</h3>
      <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #475569;">{{summary}}</p>
    </div>

    <div style="text-align: center; margin: 24px 0 8px 0;">
      <a href="tel:{{callerPhone}}" style="display: inline-block; background: #4f46e5; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 14px;">
        Call Back Now
      </a>
    </div>

    <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
    <p style="margin: 0; font-size: 11px; color: #94a3b8; text-align: center;">Received on {{callTime}} for {{businessName}} via {{agentName}} Voice Assistant.</p>
  </div>
</body>
</html>`;

const DEFAULT_EMAIL_TEMPLATE = {
  mode: 'visual',
  subject: '🔥 [New Lead] {{topic}} - {{callerName}} ({{businessName}})',
  headerTitle: 'New Lead Captured for {{businessName}}',
  headerSubtitle: 'Captured live by voice agent {{agentName}}',
  accentColor: '#4f46e5',
  backgroundColor: '#0f172a',
  cardBackgroundColor: '#1e293b',
  textColor: '#f8fafc',
  secondaryTextColor: '#94a3b8',
  logoUrl: '',
  showClickToCallButton: true,
  showCallSummary: true,
  showUrgencyBadge: true,
  customFooterText: '',
  customHtml: '',
};

function compilePreviewHtml(template, siteName, agentName) {
  const sampleLead = {
    callerName: 'Jane Smith',
    callerPhone: '+1 (555) 234-5678',
    callerEmail: 'jane.smith@example.com',
    topic: 'Consultation & Service Inquiry',
    urgency: 'high',
    urgencyLabel: 'High Priority',
    urgencyColor: '#ef4444',
    summary: 'Caller asked about pricing, availability for an initial consultation, and requested follow-up tomorrow morning.',
    keyNotes: 'Prefers phone callback before 11:00 AM',
    callTime: new Date().toLocaleString(),
    leadId: 'lead-sample-101',
    businessName: siteName || 'Your Business',
    agentName: agentName || 'Aura',
  };

  if (template?.mode === 'custom_html' && template.customHtml && template.customHtml.trim()) {
    let custom = template.customHtml;
    custom = custom.replace(/\{\{callerName\}\}/g, sampleLead.callerName);
    custom = custom.replace(/\{\{callerPhone\}\}/g, sampleLead.callerPhone);
    custom = custom.replace(/\{\{callerEmail\}\}/g, sampleLead.callerEmail);
    custom = custom.replace(/\{\{topic\}\}/g, sampleLead.topic);
    custom = custom.replace(/\{\{urgency\}\}/g, sampleLead.urgencyLabel);
    custom = custom.replace(/\{\{urgencyColor\}\}/g, sampleLead.urgencyColor);
    custom = custom.replace(/\{\{summary\}\}/g, sampleLead.summary);
    custom = custom.replace(/\{\{keyNotes\}\}/g, sampleLead.keyNotes);
    custom = custom.replace(/\{\{businessName\}\}/g, sampleLead.businessName);
    custom = custom.replace(/\{\{agentName\}\}/g, sampleLead.agentName);
    custom = custom.replace(/\{\{callTime\}\}/g, sampleLead.callTime);
    custom = custom.replace(/\{\{leadId\}\}/g, sampleLead.leadId);
    return custom;
  }

  // Visual Designer Mode:
  const accentColor = template?.accentColor || '#4f46e5';
  const bgColor = template?.backgroundColor || '#0f172a';
  const cardBgColor = template?.cardBackgroundColor || '#1e293b';
  const textColor = template?.textColor || '#f8fafc';
  const secondaryTextColor = template?.secondaryTextColor || '#94a3b8';
  const headerTitle = (template?.headerTitle || 'New Lead Captured for {{businessName}}').replace(/\{\{businessName\}\}/g, sampleLead.businessName);
  const headerSubtitle = (template?.headerSubtitle || 'Captured live by voice agent {{agentName}}')
    .replace(/\{\{agentName\}\}/g, sampleLead.agentName)
    .replace(/\{\{businessName\}\}/g, sampleLead.businessName);
  const showCallSummary = template?.showCallSummary !== false;
  const showClickToCallButton = template?.showClickToCallButton !== false;
  const showUrgencyBadge = template?.showUrgencyBadge !== false;
  const logoUrl = template?.logoUrl?.trim() || '';
  const footerNote = template?.customFooterText?.trim() || `Captured automatically via ${sampleLead.businessName} Voice Assistant.`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New Lead Alert</title>
</head>
<body style="margin: 0; padding: 0; background-color: ${bgColor}; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: ${textColor};">
  <div style="max-width: 600px; margin: 24px auto; background-color: ${cardBgColor}; border-radius: 16px; overflow: hidden; border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5);">
    
    <!-- Header Banner -->
    <div style="background: linear-gradient(135deg, ${accentColor} 0%, #1e1b4b 100%); padding: 28px 24px; text-align: left;">
      ${logoUrl ? `<img src="${logoUrl}" alt="${sampleLead.businessName}" style="max-height: 42px; margin-bottom: 12px; display: block; border-radius: 6px;" />` : ''}
      <div style="display: inline-block; background-color: rgba(255, 255, 255, 0.15); border-radius: 8px; padding: 4px 10px; font-size: 11px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: #ffffff; margin-bottom: 8px;">
        Real-Time Voice Lead
      </div>
      <h1 style="margin: 0 0 6px 0; font-size: 22px; font-weight: 800; color: #ffffff; line-height: 1.2;">
        ${headerTitle}
      </h1>
      <p style="margin: 0; font-size: 13px; color: #e0e7ff; opacity: 0.9;">
        ${headerSubtitle}
      </p>
    </div>

    <!-- Main Content -->
    <div style="padding: 24px;">
      
      <!-- Topic & Urgency -->
      <div style="background-color: ${bgColor}; border-radius: 12px; padding: 14px 16px; margin-bottom: 20px; border: 1px solid rgba(255,255,255,0.1); display: flex; align-items: center; justify-content: space-between;">
        <div>
          <span style="font-size: 11px; text-transform: uppercase; color: ${secondaryTextColor}; font-weight: 600; display: block; margin-bottom: 2px;">Discussion Topic</span>
          <span style="font-size: 15px; font-weight: 700; color: ${textColor};">${sampleLead.topic}</span>
        </div>
        ${showUrgencyBadge ? `
        <div style="background-color: ${sampleLead.urgencyColor}20; border: 1px solid ${sampleLead.urgencyColor}40; color: ${sampleLead.urgencyColor}; border-radius: 9999px; padding: 4px 12px; font-size: 12px; font-weight: 700;">
          ${sampleLead.urgencyLabel}
        </div>` : ''}
      </div>

      <!-- Caller Contact Card -->
      <div style="background-color: ${bgColor}; border-radius: 12px; padding: 18px; margin-bottom: 20px; border: 1px solid rgba(255,255,255,0.1);">
        <h3 style="margin: 0 0 14px 0; font-size: 13px; font-weight: 700; color: ${textColor}; text-transform: uppercase; letter-spacing: 0.05em;">
          Caller Contact Details
        </h3>
        
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr>
            <td style="padding: 6px 0; color: ${secondaryTextColor}; width: 120px;">Name:</td>
            <td style="padding: 6px 0; color: ${textColor}; font-weight: 600;">${sampleLead.callerName}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: ${secondaryTextColor};">Phone:</td>
            <td style="padding: 6px 0;">
              <a href="tel:${sampleLead.callerPhone}" style="color: ${accentColor}; text-decoration: none; font-weight: 700; font-family: monospace;">
                📞 ${sampleLead.callerPhone} (Tap to Call)
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: ${secondaryTextColor};">Email:</td>
            <td style="padding: 6px 0;">
              <a href="mailto:${sampleLead.callerEmail}" style="color: ${accentColor}; text-decoration: none; font-weight: 600;">
                ✉️ ${sampleLead.callerEmail}
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: ${secondaryTextColor};">Received At:</td>
            <td style="padding: 6px 0; color: ${secondaryTextColor}; font-size: 12px;">${sampleLead.callTime}</td>
          </tr>
        </table>
      </div>

      <!-- Conversation Summary -->
      ${showCallSummary ? `
      <div style="background-color: ${bgColor}; border-radius: 12px; padding: 18px; margin-bottom: 20px; border: 1px solid rgba(255,255,255,0.1);">
        <h3 style="margin: 0 0 10px 0; font-size: 13px; font-weight: 700; color: ${textColor}; text-transform: uppercase; letter-spacing: 0.05em;">
          AI Call Summary
        </h3>
        <p style="margin: 0; font-size: 14px; line-height: 1.6; color: ${textColor}; opacity: 0.9;">
          ${sampleLead.summary}
        </p>
        <div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed rgba(255,255,255,0.15); font-size: 13px; color: ${secondaryTextColor};">
          <strong>Key Notes:</strong> ${sampleLead.keyNotes}
        </div>
      </div>` : ''}

      <!-- Call Back CTA Button -->
      ${showClickToCallButton ? `
      <div style="text-align: center; margin: 24px 0 12px 0;">
        <a href="tel:${sampleLead.callerPhone}" style="display: inline-block; background-color: ${accentColor}; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 10px; font-weight: 700; font-size: 14px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
          Call Back Caller Now
        </a>
      </div>` : ''}

    </div>

    <!-- Footer -->
    <div style="background-color: ${bgColor}; padding: 16px 24px; border-top: 1px solid rgba(255,255,255,0.1); text-align: center; font-size: 12px; color: ${secondaryTextColor};">
      ${footerNote}
    </div>
  </div>
</body>
</html>`;
}

export default function LeadGenerationPage({ site, onSave, onNavigateToCRM, isSaving, saveStatus }) {
  const [config, setConfig] = useState({
    enabled: false,
    destinationEmail: '',
    ccEmails: [],
    triggerTopic: '',
    requiredFields: ['callerName', 'callerPhone'],
    confirmationMessage: "I've noted down your details and notified our team so they can reach out to you promptly!",
    webhookUrl: '',
    emailTemplate: {
      ...DEFAULT_EMAIL_TEMPLATE,
      ...site?.leadConfig?.emailTemplate,
    },
    ...site?.leadConfig,
  });

  const [ccInput, setCcInput] = useState((site?.leadConfig?.ccEmails || []).join(', '));
  const [testEmailStatus, setTestEmailStatus] = useState(null); // { loading: boolean, success?: boolean, message?: string }
  const [emailProviderStatus, setEmailProviderStatus] = useState({
    configured: false,
    fromEmail: 'onboarding@resend.dev',
    fromName: 'AutomateMind Agency',
    source: 'none',
    isUsingFreeDefaultDomain: true,
  });
  const [recentLeads, setRecentLeads] = useState([]);
  const [isLoadingLeads, setIsLoadingLeads] = useState(false);
  const [previewViewport, setPreviewViewport] = useState('desktop'); // 'desktop' | 'mobile'

  useEffect(() => {
    if (site?.leadConfig) {
      setConfig({
        enabled: false,
        destinationEmail: '',
        ccEmails: [],
        triggerTopic: '',
        requiredFields: ['callerName', 'callerPhone'],
        confirmationMessage: "I've noted down your details and notified our team so they can reach out to you promptly!",
        webhookUrl: '',
        ...site.leadConfig,
        emailTemplate: {
          ...DEFAULT_EMAIL_TEMPLATE,
          ...site.leadConfig.emailTemplate,
        },
      });
      setCcInput((site.leadConfig.ccEmails || []).join(', '));
    }
  }, [site?.id, site?.leadConfig]);

  useEffect(() => {
    checkEmailProviderStatus();
    loadRecentLeads();

    const handleUpdate = () => checkEmailProviderStatus();
    window.addEventListener('email-status-updated', handleUpdate);
    return () => window.removeEventListener('email-status-updated', handleUpdate);
  }, [site?.id]);

  const checkEmailProviderStatus = async () => {
    try {
      const status = await fetchEmailDeliveryStatus();
      setEmailProviderStatus(status);
    } catch (e) {
      console.warn('Failed to fetch Resend status:', e);
    }
  };

  const loadRecentLeads = async () => {
    if (!site?.id) return;
    setIsLoadingLeads(true);
    try {
      const res = await apiFetch(`/api/leads?siteId=${site.id}`);
      if (res.ok) {
        const data = await res.json();
        setRecentLeads(Array.isArray(data.leads) ? data.leads.slice(0, 5) : []);
      }
    } catch (e) {
      console.warn('Could not load leads for site:', e);
    } finally {
      setIsLoadingLeads(false);
    }
  };

  const handleOpenResendSettings = () => {
    window.dispatchEvent(new CustomEvent('open-global-settings', { detail: { tab: 'resend' } }));
  };

  const handleFieldToggle = (fieldId) => {
    setConfig((prev) => {
      const current = prev.requiredFields || [];
      const updated = current.includes(fieldId)
        ? current.filter((f) => f !== fieldId)
        : [...current, fieldId];
      return { ...prev, requiredFields: updated };
    });
  };

  const handleCcChange = (e) => {
    const val = e.target.value;
    setCcInput(val);
    const parsed = val
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.includes('@'));
    setConfig((prev) => ({ ...prev, ccEmails: parsed }));
  };

  const handleTemplateChange = (key, val) => {
    setConfig((prev) => ({
      ...prev,
      emailTemplate: {
        ...DEFAULT_EMAIL_TEMPLATE,
        ...prev.emailTemplate,
        [key]: val,
      },
    }));
  };

  const handleInsertTag = (tag) => {
    const current = config.emailTemplate?.customHtml || '';
    const updated = current ? `${current} ${tag}` : tag;
    handleTemplateChange('customHtml', updated);
  };

  const handleSendTestEmail = async () => {
    if (!config.destinationEmail || !config.destinationEmail.includes('@')) {
      setTestEmailStatus({
        loading: false,
        success: false,
        message: 'Please enter a valid Client Destination Email address in the settings above before sending a preview test.',
      });
      return;
    }

    setTestEmailStatus({ loading: true });
    try {
      const res = await apiFetch('/api/leads/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteId: site.id,
          recipientEmail: config.destinationEmail.trim(),
          businessName: site?.businessName || site?.name,
          agentName: site?.agentName,
          leadConfig: config,
          emailTemplate: config.emailTemplate,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setTestEmailStatus({
          loading: false,
          success: true,
          message: `Test lead alert email sent via Resend to ${config.destinationEmail}! Check your inbox.`,
        });
      } else {
        setTestEmailStatus({
          loading: false,
          success: false,
          configMissing: Boolean(data.configMissing),
          message: data.error || 'Failed to send test email via Resend.',
        });
      }
    } catch (e) {
      setTestEmailStatus({
        loading: false,
        success: false,
        message: 'Network error sending test email: ' + e.message,
      });
    }
  };

  const handleSave = () => {
    onSave({
      leadConfig: {
        ...config,
        destinationEmail: config.destinationEmail.trim(),
      },
    });
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Top Banner & Quick Navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl backdrop-blur-sm">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Sparkles className="w-3.5 h-3.5" />
            Real-Time Voice Lead Gen Engine
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Lead Capture & Client Email Alerts
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl">
            When callers discuss specific topics (e.g. pricing, booking, emergency service), {site.agentName} gathers their contact info and automatically dispatches an alert email to the client inbox using Resend.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {onNavigateToCRM && (
            <button
              type="button"
              onClick={onNavigateToCRM}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            >
              <Inbox className="w-4 h-4 text-indigo-400" />
              View Leads CRM Inbox
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 shadow-md shadow-indigo-600/20 transition-all cursor-pointer disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Saving Lead Settings...
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                Save Lead Settings
              </>
            )}
          </button>
        </div>
      </div>

      {/* Save Status Notification Banner */}
      {saveStatus && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between text-xs font-medium animate-fadeIn ${
            saveStatus.success
              ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
              : 'bg-rose-950/40 border-rose-800 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {saveStatus.success ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{saveStatus.message || saveStatus.error}</span>
          </div>
        </div>
      )}

      {/* Main Switch: Enable Lead Capture */}
      <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-white">Enable Real-Time Lead Capture</span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                config.enabled
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
            >
              {config.enabled ? 'Active' : 'Disabled'}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
            When enabled, Gemini Live is armed with the <code className="text-indigo-300 font-mono">captureLead</code> tool. The AI listens for qualification criteria, collects caller information naturally, and triggers automated email delivery.
          </p>
        </div>

        <label className="relative inline-flex items-center cursor-pointer select-none">
          <input
            type="checkbox"
            checked={Boolean(config.enabled)}
            onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
            className="sr-only peer"
          />
          <div className="w-14 h-7 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[4px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-emerald-600"></div>
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column (2 Cols): Trigger Topic & Delivery Config */}
        <div className="lg:col-span-2 space-y-6">
          {/* Section 1: Qualification Criteria & Trigger Topic */}
          <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Flame className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Qualification Criteria & Trigger Topic</h3>
                  <p className="text-xs text-slate-400">
                    What should the caller speak about to qualify as an actionable lead?
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <textarea
                value={config.triggerTopic}
                onChange={(e) => setConfig((prev) => ({ ...prev, triggerTopic: e.target.value }))}
                placeholder="e.g. Any inquiries regarding pricing, dental implants, teeth cleaning appointments, insurance coverage, or emergency consultations."
                rows={3}
                className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-colors"
              />
              <p className="text-[11px] text-slate-500">
                Tip: Be descriptive. The voice model evaluates conversational intent dynamically in real time.
              </p>
            </div>

            {/* Quick Presets */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-300">Quick Industry Templates:</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PRESET_TOPICS.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, triggerTopic: p.desc }))}
                    className="p-3 text-left bg-slate-950/60 hover:bg-slate-800/60 border border-slate-800 hover:border-slate-700 rounded-xl transition-all cursor-pointer group"
                  >
                    <div className="text-xs font-bold text-indigo-300 group-hover:text-indigo-200">
                      {p.title}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{p.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Section 2: Destination Email & Delivery Config */}
          <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Destination Email & Notification Delivery</h3>
                  <p className="text-xs text-slate-400">
                    Where should the formatted executive lead alerts be dispatched?
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Client Destination Email *</span>
                  <span className="text-[10px] text-indigo-400 font-mono">Receives Alert</span>
                </label>
                <div className="relative">
                  <input
                    type="email"
                    value={config.destinationEmail}
                    onChange={(e) => setConfig((prev) => ({ ...prev, destinationEmail: e.target.value }))}
                    placeholder="client-inbox@example.com"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                  />
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3 pointer-events-none" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>CC Additional Recipients</span>
                  <span className="text-[10px] text-slate-500 font-mono">Optional</span>
                </label>
                <input
                  type="text"
                  value={ccInput}
                  onChange={handleCcChange}
                  placeholder="manager@client.com, sales@client.com"
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Test Email Button */}
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-800/60">
              <div className="text-[11px] text-slate-400">
                Want to preview what the client receives? Send an instant test alert email.
              </div>
              <button
                type="button"
                onClick={handleSendTestEmail}
                disabled={testEmailStatus?.loading || !config.destinationEmail}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-slate-200 bg-slate-800 hover:bg-slate-700 active:bg-slate-900 border border-slate-700 shadow-sm transition-all cursor-pointer disabled:opacity-50 shrink-0"
              >
                {testEmailStatus?.loading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                    Sending Test Email...
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5 text-indigo-400" />
                    Send Test Lead Alert Email
                  </>
                )}
              </button>
            </div>

            {/* Test Email Feedback Toast */}
            {testEmailStatus && !testEmailStatus.loading && (
              <div
                className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 animate-fadeIn ${
                  testEmailStatus.success
                    ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
                    : 'bg-rose-950/40 border-rose-800 text-rose-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  {testEmailStatus.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  )}
                  <span>{testEmailStatus.message}</span>
                </div>
                {testEmailStatus.configMissing && (
                  <button
                    type="button"
                    onClick={handleOpenResendSettings}
                    className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0"
                  >
                    Configure Resend Key
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Section 3: Spoken Confirmation Message */}
          <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Spoken Verbal Confirmation</h3>
                <p className="text-xs text-slate-400">
                  Sentence spoken aloud by {site.agentName} right after capturing their contact details.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    confirmationMessage:
                      "I've noted down your details and notified our team so they can reach out to you promptly!",
                  }))
                }
                className="text-[11px] text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
              >
                Reset Default
              </button>
            </div>

            <input
              type="text"
              value={config.confirmationMessage}
              onChange={(e) => setConfig((prev) => ({ ...prev, confirmationMessage: e.target.value }))}
              placeholder="I've noted down your details and notified our team so they can reach out to you promptly!"
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Right Column (1 Col): Sender Account Status & Required Fields */}
        <div className="space-y-6">
          {/* Global Agency Resend Delivery Status */}
          <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Resend Email Delivery
              </span>
              <span
                className={`w-2 h-2 rounded-full ${
                  emailProviderStatus.configured ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Alerts dispatch 24/7 via Resend with zero expiring OAuth tokens. Reply-To automatically targets the captured caller email.
            </p>

            <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-1.5 font-mono text-xs">
              <div className="text-slate-500 text-[11px]">Active Agency Sender:</div>
              <div className="text-slate-200 font-semibold truncate">
                {emailProviderStatus.fromName} &lt;{emailProviderStatus.fromEmail}&gt;
              </div>
              <div className="text-[10px] text-slate-500">
                Status:{' '}
                <span className={emailProviderStatus.configured ? 'text-emerald-400' : 'text-amber-400'}>
                  {emailProviderStatus.configured ? `Ready (${emailProviderStatus.source})` : 'Needs RESEND_API_KEY'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenResendSettings}
              className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                emailProviderStatus.configured
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/20'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              {emailProviderStatus.configured ? 'Manage Resend Settings' : 'Configure Resend API Key'}
            </button>
          </div>

          {/* Required Caller Information Extraction */}
          <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-4">
            <div>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                Information to Extract
              </h3>
              <p className="text-[11px] text-slate-400 mt-1">
                Select the contact details {site.agentName} will politely ask the caller for:
              </p>
            </div>

            <div className="space-y-2">
              {AVAILABLE_FIELDS.map((field) => {
                const isSelected = (config.requiredFields || []).includes(field.id);
                return (
                  <button
                    key={field.id}
                    type="button"
                    onClick={() => handleFieldToggle(field.id)}
                    className={`w-full p-2.5 rounded-xl border text-left text-xs font-medium flex items-center justify-between transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-950/40 border-indigo-700/60 text-indigo-200'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <span>{field.label}</span>
                    <div
                      className={`w-4 h-4 rounded border flex items-center justify-center ${
                        isSelected
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'border-slate-700'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Section: Email Alert UI & Template Customizer */}
      <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2">
              <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg">
                <Palette className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white">
                Email Alert UI & Template Customizer
              </h3>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Live Preview
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Customize the look, styling, branding colors, or write custom HTML for the email notification sent when a lead is captured.
            </p>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => handleTemplateChange('mode', 'visual')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                (config.emailTemplate?.mode || 'visual') === 'visual'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              Visual Styling Controls
            </button>
            <button
              type="button"
              onClick={() => {
                handleTemplateChange('mode', 'custom_html');
                if (!config.emailTemplate?.customHtml) {
                  handleTemplateChange('customHtml', DEFAULT_BLANK_HTML);
                }
              }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                config.emailTemplate?.mode === 'custom_html'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Code className="w-3.5 h-3.5" />
              Custom HTML / Blank Slate
            </button>
          </div>
        </div>

        {/* Dynamic Subject Line */}
        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center justify-between">
            <span>Email Subject Line Pattern</span>
            <span className="text-[11px] text-slate-500 font-normal lowercase">Merge variables supported</span>
          </label>
          <input
            type="text"
            value={config.emailTemplate?.subject ?? DEFAULT_EMAIL_TEMPLATE.subject}
            onChange={(e) => handleTemplateChange('subject', e.target.value)}
            placeholder="e.g. 🔥 [New Lead] {{topic}} - {{callerName}} ({{businessName}})"
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
          />
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] text-slate-400 flex items-center gap-1 mr-1">
              <Tag className="w-3 h-3 text-slate-500" /> Insert tag:
            </span>
            {['{{callerName}}', '{{topic}}', '{{businessName}}', '{{urgency}}', '{{callTime}}'].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  const currentSub = config.emailTemplate?.subject ?? DEFAULT_EMAIL_TEMPLATE.subject;
                  handleTemplateChange('subject', `${currentSub} ${tag}`);
                }}
                className="text-[10px] font-mono bg-slate-800/80 hover:bg-slate-700 text-indigo-300 px-2 py-0.5 rounded border border-slate-700/60 transition-colors cursor-pointer"
              >
                + {tag}
              </button>
            ))}
          </div>
        </div>

        {/* 2-Column Workspace: Controls & Real-time Live Sandbox Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Column: Customization Controls */}
          <div className="lg:col-span-5 space-y-5">
            {config.emailTemplate?.mode === 'custom_html' ? (
              /* Custom HTML Mode Controls */
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileCode className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      HTML Email Source Code
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTemplateChange('customHtml', DEFAULT_BLANK_HTML)}
                      className="text-[11px] px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
                      title="Load clean customizable blank canvas"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Start Blank Canvas
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTemplateChange('customHtml', '')}
                      className="text-[11px] px-2 py-1 text-rose-400 hover:text-rose-300 transition-colors cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {/* Merge Tag Inserter Palette */}
                <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2">
                  <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                    <Tag className="w-3 h-3 text-indigo-400" />
                    Click to insert dynamic merge tag:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {MERGE_TAGS.map((m) => (
                      <button
                        key={m.tag}
                        type="button"
                        onClick={() => handleInsertTag(m.tag)}
                        title={m.desc}
                        className="text-[10px] font-mono px-2 py-1 bg-slate-900 hover:bg-indigo-950 text-indigo-300 hover:text-indigo-200 border border-slate-800 hover:border-indigo-500/50 rounded transition-all cursor-pointer flex items-center gap-1"
                      >
                        <span>{m.tag}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* HTML Textarea */}
                <div className="space-y-1.5">
                  <textarea
                    rows={16}
                    value={config.emailTemplate?.customHtml || ''}
                    onChange={(e) => handleTemplateChange('customHtml', e.target.value)}
                    placeholder="Enter clean email HTML here with inline styles and {{tags}}..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3.5 text-xs text-emerald-400 font-mono leading-relaxed focus:outline-none focus:border-indigo-500 resize-y"
                    spellCheck="false"
                  />
                  <p className="text-[11px] text-slate-500">
                    💡 Tip: Email clients best support inline styles (<code className="text-slate-400">style="..."</code>) and simple table or div structures.
                  </p>
                </div>
              </div>
            ) : (
              /* Visual Mode Controls */
              <div className="space-y-5">
                {/* Header Branding Inputs */}
                <div className="space-y-3 p-4 bg-slate-950/50 rounded-xl border border-slate-800/80">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                    Header & Branding
                  </h4>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-slate-300">
                      Header Title
                    </label>
                    <input
                      type="text"
                      value={config.emailTemplate?.headerTitle ?? DEFAULT_EMAIL_TEMPLATE.headerTitle}
                      onChange={(e) => handleTemplateChange('headerTitle', e.target.value)}
                      placeholder="e.g. New Lead Captured for {{businessName}}"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-slate-300">
                      Header Subtitle
                    </label>
                    <input
                      type="text"
                      value={config.emailTemplate?.headerSubtitle ?? DEFAULT_EMAIL_TEMPLATE.headerSubtitle}
                      onChange={(e) => handleTemplateChange('headerSubtitle', e.target.value)}
                      placeholder="e.g. Captured live by voice agent {{agentName}}"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-slate-300">
                      Brand Logo URL (Optional)
                    </label>
                    <input
                      type="url"
                      value={config.emailTemplate?.logoUrl || ''}
                      onChange={(e) => handleTemplateChange('logoUrl', e.target.value)}
                      placeholder="https://example.com/logo.png"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* Color Palette Customizer */}
                <div className="space-y-3 p-4 bg-slate-950/50 rounded-xl border border-slate-800/80">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-indigo-400" />
                      Email Color Palette
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        handleTemplateChange('accentColor', DEFAULT_EMAIL_TEMPLATE.accentColor);
                        handleTemplateChange('backgroundColor', DEFAULT_EMAIL_TEMPLATE.backgroundColor);
                        handleTemplateChange('cardBackgroundColor', DEFAULT_EMAIL_TEMPLATE.cardBackgroundColor);
                        handleTemplateChange('textColor', DEFAULT_EMAIL_TEMPLATE.textColor);
                        handleTemplateChange('secondaryTextColor', DEFAULT_EMAIL_TEMPLATE.secondaryTextColor);
                      }}
                      className="text-[10px] text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                      Reset Colors
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {/* Accent Color */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-medium text-slate-400">Accent & Buttons</label>
                      <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg p-1.5">
                        <input
                          type="color"
                          value={config.emailTemplate?.accentColor || DEFAULT_EMAIL_TEMPLATE.accentColor}
                          onChange={(e) => handleTemplateChange('accentColor', e.target.value)}
                          className="w-7 h-7 rounded border-0 cursor-pointer bg-transparent"
                        />
                        <input
                          type="text"
                          value={config.emailTemplate?.accentColor || DEFAULT_EMAIL_TEMPLATE.accentColor}
                          onChange={(e) => handleTemplateChange('accentColor', e.target.value)}
                          className="w-full bg-transparent text-[11px] font-mono text-white focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Canvas Background */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-medium text-slate-400">Canvas Backdrop</label>
                      <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg p-1.5">
                        <input
                          type="color"
                          value={config.emailTemplate?.backgroundColor || DEFAULT_EMAIL_TEMPLATE.backgroundColor}
                          onChange={(e) => handleTemplateChange('backgroundColor', e.target.value)}
                          className="w-7 h-7 rounded border-0 cursor-pointer bg-transparent"
                        />
                        <input
                          type="text"
                          value={config.emailTemplate?.backgroundColor || DEFAULT_EMAIL_TEMPLATE.backgroundColor}
                          onChange={(e) => handleTemplateChange('backgroundColor', e.target.value)}
                          className="w-full bg-transparent text-[11px] font-mono text-white focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Card Container Background */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-medium text-slate-400">Card Surface</label>
                      <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg p-1.5">
                        <input
                          type="color"
                          value={config.emailTemplate?.cardBackgroundColor || DEFAULT_EMAIL_TEMPLATE.cardBackgroundColor}
                          onChange={(e) => handleTemplateChange('cardBackgroundColor', e.target.value)}
                          className="w-7 h-7 rounded border-0 cursor-pointer bg-transparent"
                        />
                        <input
                          type="text"
                          value={config.emailTemplate?.cardBackgroundColor || DEFAULT_EMAIL_TEMPLATE.cardBackgroundColor}
                          onChange={(e) => handleTemplateChange('cardBackgroundColor', e.target.value)}
                          className="w-full bg-transparent text-[11px] font-mono text-white focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Text Color */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-medium text-slate-400">Primary Text</label>
                      <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg p-1.5">
                        <input
                          type="color"
                          value={config.emailTemplate?.textColor || DEFAULT_EMAIL_TEMPLATE.textColor}
                          onChange={(e) => handleTemplateChange('textColor', e.target.value)}
                          className="w-7 h-7 rounded border-0 cursor-pointer bg-transparent"
                        />
                        <input
                          type="text"
                          value={config.emailTemplate?.textColor || DEFAULT_EMAIL_TEMPLATE.textColor}
                          onChange={(e) => handleTemplateChange('textColor', e.target.value)}
                          className="w-full bg-transparent text-[11px] font-mono text-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Display Toggles */}
                <div className="space-y-2 p-4 bg-slate-950/50 rounded-xl border border-slate-800/80">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                    Content Elements
                  </h4>

                  <label className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-900/60 transition-colors cursor-pointer">
                    <div>
                      <div className="text-xs font-medium text-white">Call-Back CTA Button</div>
                      <div className="text-[11px] text-slate-400">Renders prominent tap-to-call button in email</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.emailTemplate?.showClickToCallButton ?? true}
                      onChange={(e) => handleTemplateChange('showClickToCallButton', e.target.checked)}
                      className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-900/60 transition-colors cursor-pointer">
                    <div>
                      <div className="text-xs font-medium text-white">AI Conversation Summary</div>
                      <div className="text-[11px] text-slate-400">Includes summary of the discussion and caller notes</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.emailTemplate?.showCallSummary ?? true}
                      onChange={(e) => handleTemplateChange('showCallSummary', e.target.checked)}
                      className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-900/60 transition-colors cursor-pointer">
                    <div>
                      <div className="text-xs font-medium text-white">Urgency Priority Badge</div>
                      <div className="text-[11px] text-slate-400">Displays High / Medium badge with color coding</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.emailTemplate?.showUrgencyBadge ?? true}
                      onChange={(e) => handleTemplateChange('showUrgencyBadge', e.target.checked)}
                      className="rounded border-slate-700 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                    />
                  </label>
                </div>

                {/* Custom Footer */}
                <div className="space-y-1.5 p-4 bg-slate-950/50 rounded-xl border border-slate-800/80">
                  <label className="text-xs font-bold text-white uppercase tracking-wider block">
                    Custom Footer Disclaimer
                  </label>
                  <input
                    type="text"
                    value={config.emailTemplate?.customFooterText || ''}
                    onChange={(e) => handleTemplateChange('customFooterText', e.target.value)}
                    placeholder="e.g. Confidential notice or custom contact instructions"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Real-Time Live Responsive Sandbox Preview */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between bg-slate-950 p-3 rounded-t-xl border border-slate-800">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-indigo-400" />
                <span className="text-xs font-bold text-white">
                  Live Email Preview
                </span>
                <span className="text-[10px] text-slate-400">
                  ({previewViewport === 'desktop' ? 'Desktop 600px' : 'Mobile 380px'})
                </span>
              </div>

              <div className="flex items-center gap-2">
                {/* Viewport Toggles */}
                <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('desktop')}
                    className={`p-1.5 rounded transition-colors cursor-pointer ${
                      previewViewport === 'desktop' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                    title="Desktop Preview (600px)"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('mobile')}
                    className={`p-1.5 rounded transition-colors cursor-pointer ${
                      previewViewport === 'mobile' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                    title="Mobile Preview (380px)"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Send Live Test Email Button */}
                <button
                  type="button"
                  onClick={handleSendTestEmail}
                  disabled={testEmailStatus?.loading || !config.destinationEmail}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Send actual email with this current template to destination address"
                >
                  {testEmailStatus?.loading ? (
                    <RefreshCw className="w-3 h-3 animate-spin" />
                  ) : (
                    <Send className="w-3 h-3" />
                  )}
                  Send Preview Test
                </button>
              </div>
            </div>

            {/* Email Client Envelope Frame */}
            <div className="bg-slate-950 border-x border-b border-slate-800 rounded-b-xl overflow-hidden shadow-2xl">
              {/* Fake Email Client Header */}
              <div className="bg-slate-900/90 px-4 py-2.5 border-b border-slate-800 flex flex-col gap-1 text-[11px]">
                <div className="flex items-center gap-1.5 text-slate-400">
                  <div className="w-2.5 h-2.5 rounded-full bg-rose-500/80 inline-block mr-0.5" />
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-500/80 inline-block mr-0.5" />
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 inline-block mr-2" />
                  <span className="font-semibold text-slate-300">To:</span>
                  <span className="text-white font-mono">{config.destinationEmail || 'client@business.com'}</span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-400 truncate">
                  <span className="font-semibold text-slate-300">Subject:</span>
                  <span className="text-amber-300 font-mono truncate">
                    {(config.emailTemplate?.subject || DEFAULT_EMAIL_TEMPLATE.subject)
                      .replace(/\{\{callerName\}\}/g, 'Jane Smith')
                      .replace(/\{\{topic\}\}/g, 'Consultation & Service Inquiry')
                      .replace(/\{\{businessName\}\}/g, site?.businessName || site?.name || 'Acme Dental')
                      .replace(/\{\{agentName\}\}/g, site?.agentName || 'Sarah')
                      .replace(/\{\{urgency\}\}/g, 'High')
                      .replace(/\{\{callTime\}\}/g, new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}
                  </span>
                </div>
              </div>

              {/* Sandboxed Preview Frame */}
              <div className="bg-slate-950 p-4 flex justify-center min-h-[500px]">
                <div
                  className={`w-full transition-all duration-300 ${
                    previewViewport === 'mobile' ? 'max-w-[380px]' : 'max-w-[620px]'
                  }`}
                >
                  <iframe
                    title="Live Email Template Preview"
                    srcDoc={compilePreviewHtml(
                      config.emailTemplate || DEFAULT_EMAIL_TEMPLATE,
                      site?.businessName || site?.name,
                      site?.agentName
                    )}
                    className="w-full h-[520px] rounded-lg border border-slate-800 bg-white shadow-inner"
                    sandbox="allow-same-origin"
                  />
                </div>
              </div>
            </div>

            {/* Test Email Result Banner */}
            {testEmailStatus && (
              <div
                className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                  testEmailStatus.success
                    ? 'bg-emerald-950/40 border-emerald-800/80 text-emerald-300'
                    : testEmailStatus.loading
                    ? 'bg-indigo-950/40 border-indigo-800/80 text-indigo-300'
                    : 'bg-rose-950/40 border-rose-800/80 text-rose-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  {testEmailStatus.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : testEmailStatus.loading ? (
                    <RefreshCw className="w-4 h-4 text-indigo-400 animate-spin shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  )}
                  <span>
                    {testEmailStatus.loading
                      ? 'Dispatching live test email via Resend API...'
                      : testEmailStatus.message}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {testEmailStatus.authExpired && (
                    <button
                      type="button"
                      onClick={() => handleOpenResendSettings()}
                      className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      Open Resend Settings
                    </button>
                  )}
                  {!testEmailStatus.loading && (
                    <button
                      type="button"
                      onClick={() => setTestEmailStatus(null)}
                      className="text-[10px] underline hover:no-underline ml-1 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Section: Recent Leads Captured by this Agent */}
      <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-400" />
              Recent Leads Captured for {site.name}
            </h3>
            <p className="text-xs text-slate-400">
              Live records gathered automatically from inbound callers.
            </p>
          </div>

          {onNavigateToCRM && (
            <button
              type="button"
              onClick={onNavigateToCRM}
              className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
            >
              Open Full Leads CRM Table
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {isLoadingLeads ? (
          <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-indigo-400" />
            Loading recent leads...
          </div>
        ) : recentLeads.length === 0 ? (
          <div className="py-10 text-center bg-slate-950/50 rounded-xl border border-slate-800/80 space-y-2">
            <Inbox className="w-8 h-8 text-slate-600 mx-auto" />
            <div className="text-xs font-semibold text-slate-300">No leads captured yet for this agent</div>
            <div className="text-[11px] text-slate-500 max-w-sm mx-auto">
              Once you test or deploy this voice agent and callers ask about the qualifying topic, their contact records will populate here and email alerts will fire automatically.
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] text-slate-400 uppercase bg-slate-950/80 border-b border-slate-800 font-mono">
                <tr>
                  <th className="py-2.5 px-3">Captured</th>
                  <th className="py-2.5 px-3">Caller Name</th>
                  <th className="py-2.5 px-3">Contact</th>
                  <th className="py-2.5 px-3">Topic / Need</th>
                  <th className="py-2.5 px-3">Email Status</th>
                  <th className="py-2.5 px-3">CRM Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-sans">
                {recentLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-3 text-slate-400 font-mono text-[11px]">
                      {new Date(lead.createdAt).toLocaleDateString()}{' '}
                      {new Date(lead.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="py-3 px-3 font-semibold text-white">
                      {lead.callerName || 'Anonymous Caller'}
                    </td>
                    <td className="py-3 px-3 text-slate-300">
                      {lead.callerPhone && (
                        <div className="flex items-center gap-1 font-mono text-[11px]">
                          <Phone className="w-3 h-3 text-indigo-400" />
                          {lead.callerPhone}
                        </div>
                      )}
                      {lead.callerEmail && (
                        <div className="flex items-center gap-1 text-[11px] text-slate-400 truncate max-w-[150px]">
                          <Mail className="w-3 h-3 text-slate-500" />
                          {lead.callerEmail}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 max-w-[200px]">
                      <div className="text-slate-200 truncate font-medium">{lead.topic}</div>
                      <div className="text-[11px] text-slate-400 truncate">{lead.summary}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold ${
                          lead.emailStatus === 'sent'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : lead.emailStatus === 'failed'
                            ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {lead.emailStatus === 'sent' && <Check className="w-2.5 h-2.5" />}
                        {lead.emailStatus || 'pending'}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="capitalize px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                        {lead.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
