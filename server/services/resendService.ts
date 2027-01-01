/**
 * ============================================================================
 * AutomateMind Voice Platform - Resend Transactional Email Service
 * ============================================================================
 * 
 * Purpose:
 *   Handles ultra-reliable lead notification email dispatching via the official
 *   Resend SDK (`resend`). Replaces expiring OAuth tokens with persistent API-key
 *   authentication while keeping zero-cost agency sender defaults:
 *     - Configurable via `RESEND_API_KEY` env var OR Global Settings UI (Firestore).
 *     - Uses professional AutomateMind Agency sender display (`AutomateMind Agency <onboarding@resend.dev>`)
 *       on Resend's free tier, with one-click upgrade to verified custom domains.
 *     - Automatically sets `replyTo` to the captured caller's email address so
 *       business owners can reply straight to the prospect from their inbox.
 *     - Preserves custom HTML & visual designer templates with merge-tag hydration.
 * 
 * Architecture Role: Transactional Email & Lead Notification Service (Service Layer)
 */

import path from 'path';
import fs from 'fs';
import { Resend } from 'resend';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  RESEND_API_KEY as ENV_RESEND_KEY,
  RESEND_FROM_EMAIL as ENV_FROM_EMAIL,
  RESEND_FROM_NAME as ENV_FROM_NAME,
} from '../config/env';
import { LeadRecord } from '../models/leadModel';
import { LeadConfig } from '../models/siteModel';

export interface ResendStoredConfig {
  id: string;
  apiKey?: string;
  fromEmail?: string;
  fromName?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ResendStatusSummary {
  configured: boolean;
  maskedApiKey: string;
  source: 'firestore' | 'env' | 'none';
  fromEmail: string;
  fromName: string;
  replyToMode: 'caller_email';
  isUsingFreeDefaultDomain: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

const DATA_DIR = path.join(process.cwd(), 'server', 'data');
const RESEND_CONFIG_FILE = path.join(DATA_DIR, 'resend-config.json');

let cachedResendConfig: ResendStoredConfig = {
  id: 'resend',
  apiKey: '',
  fromEmail: '',
  fromName: '',
};

function maskApiKey(key: string): string {
  if (!key || typeof key !== 'string') return '';
  const trimmed = key.trim();
  if (trimmed.length >= 10) {
    return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
  }
  return trimmed ? '******' : '';
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    } catch (e) {
      console.warn('[ResendService] Could not create data directory:', e);
    }
  }
}

function loadResendConfigFromFile(): ResendStoredConfig {
  try {
    ensureDataDir();
    if (!fs.existsSync(RESEND_CONFIG_FILE)) {
      return { id: 'resend', apiKey: '', fromEmail: '', fromName: '' };
    }
    const raw = fs.readFileSync(RESEND_CONFIG_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as ResendStoredConfig;
    }
    return { id: 'resend', apiKey: '', fromEmail: '', fromName: '' };
  } catch (err) {
    console.warn('[ResendService] Could not read resend-config.json from disk:', err);
    return { id: 'resend', apiKey: '', fromEmail: '', fromName: '' };
  }
}

function saveResendConfigToFile(config: ResendStoredConfig): void {
  try {
    ensureDataDir();
    fs.writeFileSync(RESEND_CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[ResendService] Could not write resend-config.json to disk:', err);
  }
}

// Hydrate initial cache from local backup synchronously on module load
cachedResendConfig = loadResendConfigFromFile();

/**
 * Synchronizes Resend settings from Firestore (`settings/resend`) on boot.
 */
export async function syncResendWithFirestore(): Promise<void> {
  try {
    const docRef = doc(db, 'settings', 'resend');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data() as ResendStoredConfig;
      if (data && typeof data === 'object') {
        cachedResendConfig = { ...data, id: 'resend' };
        saveResendConfigToFile(cachedResendConfig);
        console.log('[ResendService] Restored Resend email configuration from Firestore.');
        return;
      }
    }
  } catch (err) {
    console.warn('[ResendService] Firestore sync notice (using env/local backup):', err);
  }

  cachedResendConfig = loadResendConfigFromFile();
}

/**
 * Resolves the effective Resend API key, sender email, and display name
 * (Firestore UI override -> Server Environment `.env` fallback -> Agency Free Defaults).
 */
export function resolveResendCredentials(): {
  apiKey: string;
  source: 'firestore' | 'env' | 'none';
  fromEmail: string;
  fromName: string;
} {
  const dbKey = (cachedResendConfig.apiKey || '').trim();
  const envKey = (process.env.RESEND_API_KEY || ENV_RESEND_KEY || '').trim();

  const effectiveKey = dbKey || envKey;
  const source: 'firestore' | 'env' | 'none' = dbKey ? 'firestore' : envKey ? 'env' : 'none';

  const dbFromEmail = (cachedResendConfig.fromEmail || '').trim();
  const envFromEmail = (process.env.RESEND_FROM_EMAIL || ENV_FROM_EMAIL || 'onboarding@resend.dev').trim();
  const fromEmail = dbFromEmail || envFromEmail || 'onboarding@resend.dev';

  const dbFromName = (cachedResendConfig.fromName || '').trim();
  const envFromName = (process.env.RESEND_FROM_NAME || ENV_FROM_NAME || 'AutomateMind Agency').trim();
  const fromName = dbFromName || envFromName || 'AutomateMind Agency';

  return { apiKey: effectiveKey, source, fromEmail, fromName };
}

/**
 * Returns a sanitized, secret-safe summary of Resend configuration for the UI.
 */
export function getResendStatus(): ResendStatusSummary {
  const creds = resolveResendCredentials();
  return {
    configured: Boolean(creds.apiKey),
    maskedApiKey: maskApiKey(creds.apiKey),
    source: creds.source,
    fromEmail: creds.fromEmail,
    fromName: creds.fromName,
    replyToMode: 'caller_email',
    isUsingFreeDefaultDomain: creds.fromEmail.toLowerCase().endsWith('@resend.dev'),
    updatedAt: cachedResendConfig.updatedAt,
    updatedBy: cachedResendConfig.updatedBy,
  };
}

/**
 * Validates a Resend API key against Resend's API (`domains.list()`).
 */
export async function verifyResendApiKey(candidateKey: string): Promise<{ valid: boolean; error?: string }> {
  const cleanKey = candidateKey.trim();
  if (!cleanKey) {
    return { valid: false, error: 'Resend API key cannot be empty' };
  }

  try {
    const client = new Resend(cleanKey);
    const { error } = await client.domains.list();
    if (error) {
      // Restricted sending-only API keys may return 401/restricted_api_key on domains.list, which still confirms valid auth format
      const msg = error.message || String(error);
      if (msg.toLowerCase().includes('restricted') && cleanKey.startsWith('re_')) {
        return { valid: true };
      }
      return { valid: false, error: msg };
    }
    return { valid: true };
  } catch (err: any) {
    return { valid: false, error: err?.message || 'Failed to verify Resend API key' };
  }
}

/**
 * Saves Resend settings (API key, From Email, Display Name) to memory, disk, and Firestore.
 */
export async function updateResendConfig(params: {
  apiKey?: string;
  fromEmail?: string;
  fromName?: string;
  updatedBy?: string;
}): Promise<ResendStatusSummary> {
  const nextConfig: ResendStoredConfig = {
    id: 'resend',
    apiKey: params.apiKey !== undefined ? params.apiKey.trim() : cachedResendConfig.apiKey || '',
    fromEmail: params.fromEmail !== undefined ? params.fromEmail.trim() : cachedResendConfig.fromEmail || '',
    fromName: params.fromName !== undefined ? params.fromName.trim() : cachedResendConfig.fromName || '',
    updatedAt: new Date().toISOString(),
    updatedBy: params.updatedBy || 'admin',
  };

  cachedResendConfig = nextConfig;
  saveResendConfigToFile(nextConfig);

  try {
    await setDoc(doc(db, 'settings', 'resend'), nextConfig);
    console.log('[ResendService] Resend configuration persisted to Firestore.');
  } catch (err) {
    console.warn('[ResendService] Failed persisting Resend config to Firestore:', err);
  }

  return getResendStatus();
}

/**
 * Clears Firestore overrides and reverts back to server environment variables.
 */
export async function resetResendConfig(): Promise<ResendStatusSummary> {
  const cleared: ResendStoredConfig = {
    id: 'resend',
    apiKey: '',
    fromEmail: '',
    fromName: '',
    updatedAt: new Date().toISOString(),
    updatedBy: 'reset',
  };

  cachedResendConfig = cleared;
  saveResendConfigToFile(cleared);

  try {
    await setDoc(doc(db, 'settings', 'resend'), cleared);
  } catch (err) {
    console.warn('[ResendService] Failed resetting Resend config in Firestore:', err);
  }

  return getResendStatus();
}

/**
 * Generates a mobile-responsive HTML lead card email based on template configuration.
 */
export function buildLeadEmailHtml(
  lead: LeadRecord,
  businessName: string,
  agentName: string,
  leadConfig?: LeadConfig
): string {
  const template = leadConfig?.emailTemplate;

  const urgencyColor =
    lead.urgency === 'high' ? '#ef4444' : lead.urgency === 'medium' ? '#f59e0b' : '#10b981';
  const urgencyLabel =
    lead.urgency === 'high' ? 'High Priority' : lead.urgency === 'medium' ? 'Medium Priority' : 'Standard Inquiry';

  const callTimeFormatted = new Date(lead.createdAt).toLocaleString();

  // Custom HTML template with merge tags
  if (template?.mode === 'custom_html' && template.customHtml && template.customHtml.trim()) {
    let custom = template.customHtml;
    custom = custom.replace(/\{\{callerName\}\}/g, lead.callerName || 'Prospective Client');
    custom = custom.replace(/\{\{callerPhone\}\}/g, lead.callerPhone || 'Not Provided');
    custom = custom.replace(/\{\{callerEmail\}\}/g, lead.callerEmail || 'Not Provided');
    custom = custom.replace(/\{\{topic\}\}/g, lead.topic || 'General Inquiry');
    custom = custom.replace(/\{\{urgency\}\}/g, urgencyLabel);
    custom = custom.replace(/\{\{urgencyColor\}\}/g, urgencyColor);
    custom = custom.replace(/\{\{summary\}\}/g, lead.summary || 'Caller inquired about services.');
    custom = custom.replace(/\{\{keyNotes\}\}/g, lead.keyNotes || 'None');
    custom = custom.replace(/\{\{businessName\}\}/g, businessName);
    custom = custom.replace(/\{\{agentName\}\}/g, agentName);
    custom = custom.replace(/\{\{callTime\}\}/g, callTimeFormatted);
    custom = custom.replace(/\{\{leadId\}\}/g, lead.id);
    return custom;
  }

  // Visual Designer Mode (or default fallback)
  const accentColor = template?.accentColor || '#4f46e5';
  const bgColor = template?.backgroundColor || '#0f172a';
  const cardBgColor = template?.cardBackgroundColor || '#1e293b';
  const textColor = template?.textColor || '#f8fafc';
  const secondaryTextColor = template?.secondaryTextColor || '#94a3b8';
  const headerTitle = (template?.headerTitle || 'New Lead Captured for {{businessName}}').replace(/\{\{businessName\}\}/g, businessName);
  const headerSubtitle = (template?.headerSubtitle || 'Captured live by voice agent {{agentName}}')
    .replace(/\{\{agentName\}\}/g, agentName)
    .replace(/\{\{businessName\}\}/g, businessName);
  const showCallSummary = template?.showCallSummary !== false;
  const showClickToCallButton = template?.showClickToCallButton !== false;
  const showUrgencyBadge = template?.showUrgencyBadge !== false;
  const logoUrl = template?.logoUrl?.trim() || '';
  const footerNote = template?.customFooterText?.trim() || `Captured automatically via ${businessName} • Powered by AutomateMind Agency.`;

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
      ${logoUrl ? `<img src="${logoUrl}" alt="${businessName}" style="max-height: 42px; margin-bottom: 12px; display: block; border-radius: 6px;" />` : ''}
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
          <span style="font-size: 15px; font-weight: 700; color: ${textColor};">${lead.topic}</span>
        </div>
        ${showUrgencyBadge ? `
        <div style="background-color: ${urgencyColor}20; border: 1px solid ${urgencyColor}40; color: ${urgencyColor}; border-radius: 9999px; padding: 4px 12px; font-size: 12px; font-weight: 700;">
          ${urgencyLabel}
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
            <td style="padding: 6px 0; color: ${textColor}; font-weight: 600;">${lead.callerName || 'Not Provided / Spoken in Call'}</td>
          </tr>
          ${lead.callerPhone ? `
          <tr>
            <td style="padding: 6px 0; color: ${secondaryTextColor};">Phone:</td>
            <td style="padding: 6px 0;">
              <a href="tel:${lead.callerPhone}" style="color: ${accentColor}; text-decoration: none; font-weight: 700; font-family: monospace;">
                📞 ${lead.callerPhone} (Tap to Call)
              </a>
            </td>
          </tr>` : ''}
          ${lead.callerEmail ? `
          <tr>
            <td style="padding: 6px 0; color: ${secondaryTextColor};">Email:</td>
            <td style="padding: 6px 0;">
              <a href="mailto:${lead.callerEmail}" style="color: ${accentColor}; text-decoration: none; font-weight: 600;">
                ✉️ ${lead.callerEmail}
              </a>
            </td>
          </tr>` : ''}
          <tr>
            <td style="padding: 6px 0; color: ${secondaryTextColor};">Received At:</td>
            <td style="padding: 6px 0; color: ${secondaryTextColor}; font-size: 12px;">${callTimeFormatted}</td>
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
          ${lead.summary}
        </p>
        ${lead.keyNotes ? `
        <div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed rgba(255,255,255,0.15); font-size: 13px; color: ${secondaryTextColor};">
          <strong>Key Notes:</strong> ${lead.keyNotes}
        </div>` : ''}
        ${Array.isArray(lead.transcriptExcerpt) && lead.transcriptExcerpt.length > 0 ? `
        <div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed rgba(255,255,255,0.15); font-size: 12px; color: ${secondaryTextColor};">
          <strong style="display:block; margin-bottom:6px; text-transform:uppercase; letter-spacing:0.04em;">Transcript Highlights</strong>
          ${lead.transcriptExcerpt.slice(-8).map((t) => {
            const safeText = String(t.text || '')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;');
            const label = t.speaker === 'caller' ? 'Caller' : lead.agentName || 'Agent';
            return `<div style="margin-bottom:4px;"><strong style="color:${textColor};">${label}:</strong> ${safeText}</div>`;
          }).join('')}
        </div>` : ''}
      </div>` : ''}

      <!-- Call Back CTA Button -->
      ${showClickToCallButton && lead.callerPhone ? `
      <div style="text-align: center; margin: 24px 0 12px 0;">
        <a href="tel:${lead.callerPhone}" style="display: inline-block; background-color: ${accentColor}; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 10px; font-weight: 700; font-size: 14px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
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

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
  configMissing?: boolean;
  attempts?: number;
}

const RETRY_DELAYS_MS = [1000, 4000, 12000];

function isRetryableResendError(statusCode?: number, message?: string): boolean {
  if (statusCode === 429 || (statusCode && statusCode >= 500)) return true;
  const msg = String(message || '').toLowerCase();
  return (
    msg.includes('rate limit') ||
    msg.includes('timeout') ||
    msg.includes('network') ||
    msg.includes('econnreset') ||
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('temporarily')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sends a transactional lead alert email via Resend.
 * Automatically sets `replyTo` to the captured caller's email when present.
 */
export async function sendLeadAlertEmail(
  lead: LeadRecord,
  leadConfig?: LeadConfig
): Promise<SendEmailResult> {
  const recipient = leadConfig?.destinationEmail?.trim();
  if (!recipient) {
    return { success: false, error: 'No destination email configured for this agent' };
  }

  const creds = resolveResendCredentials();
  if (!creds.apiKey) {
    console.warn('[ResendService] RESEND_API_KEY is not configured in environment or Global Settings.');
    return {
      success: false,
      configMissing: true,
      error: 'Resend API key is not configured. Add RESEND_API_KEY in Global Settings or server .env.',
    };
  }

  const displayName = creds.fromName || 'AutomateMind Agency';
  const fromAddress = `${displayName} <${creds.fromEmail}>`;

  let subject = `🔥 [New Lead] ${lead.topic} - ${lead.callerName || 'Prospective Client'} (${lead.businessName})`;
  if (leadConfig?.emailTemplate?.subject?.trim()) {
    subject = leadConfig.emailTemplate.subject
      .replace(/\{\{callerName\}\}/g, lead.callerName || 'Prospective Client')
      .replace(/\{\{callerPhone\}\}/g, lead.callerPhone || '')
      .replace(/\{\{callerEmail\}\}/g, lead.callerEmail || '')
      .replace(/\{\{topic\}\}/g, lead.topic || 'General Inquiry')
      .replace(/\{\{businessName\}\}/g, lead.businessName)
      .replace(/\{\{agentName\}\}/g, lead.agentName)
      .replace(/\{\{urgency\}\}/g, lead.urgency || 'standard')
      .replace(/\{\{callTime\}\}/g, new Date(lead.createdAt).toLocaleString());
  }

  const htmlBody = buildLeadEmailHtml(lead, lead.businessName, lead.agentName, leadConfig);

  const ccList = (leadConfig?.ccEmails || [])
    .map((e) => e.trim())
    .filter((e) => e && e.includes('@'));

  const validReplyTo =
    lead.callerEmail && lead.callerEmail.trim().includes('@')
      ? lead.callerEmail.trim()
      : undefined;

  const resend = new Resend(creds.apiKey);
  const maxAttempts = RETRY_DELAYS_MS.length;
  let lastError = 'Unknown Resend delivery error';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const { data, error } = await resend.emails.send({
        from: fromAddress,
        to: [recipient],
        ...(ccList.length > 0 ? { cc: ccList } : {}),
        ...(validReplyTo ? { replyTo: validReplyTo } : {}),
        subject,
        html: htmlBody,
      });

      if (!error) {
        console.log(
          `[ResendService] Lead alert email dispatched to ${recipient}${validReplyTo ? ` (Reply-To: ${validReplyTo})` : ''} on attempt ${attempt}. ID: ${data?.id}`
        );
        return { success: true, messageId: data?.id, attempts: attempt };
      }

      lastError = error.message || 'Resend API rejected the email dispatch';
      const statusCode = (error as any)?.statusCode;
      if (attempt < maxAttempts && isRetryableResendError(statusCode, lastError)) {
        console.warn(`[ResendService] Transient error on attempt ${attempt}/${maxAttempts} (${lastError}). Retrying...`);
        await sleep(RETRY_DELAYS_MS[attempt - 1]);
        continue;
      }

      console.error('[ResendService] Resend API error:', error);
      return { success: false, error: lastError, attempts: attempt };
    } catch (err: any) {
      lastError = err?.message || String(err);
      if (attempt < maxAttempts && isRetryableResendError(undefined, lastError)) {
        console.warn(`[ResendService] Network exception on attempt ${attempt}/${maxAttempts} (${lastError}). Retrying...`);
        await sleep(RETRY_DELAYS_MS[attempt - 1]);
        continue;
      }
      console.error('[ResendService] Network exception sending Resend lead email:', err);
      return { success: false, error: lastError, attempts: attempt };
    }
  }

  return { success: false, error: lastError, attempts: maxAttempts };
}

/**
 * Sends a test lead email via Resend to verify deliverability, caller Reply-To, and styling.
 */
export async function sendTestLeadEmail(
  toEmail: string,
  businessName: string,
  agentName: string,
  leadConfig?: LeadConfig
): Promise<SendEmailResult> {
  const dummyLead: LeadRecord = {
    id: 'test_lead_' + Date.now(),
    siteId: 'test',
    agentName: agentName || 'Aura',
    businessName: businessName || 'AutomateMind Client',
    callerName: 'Jane Smith (Test Verification)',
    callerPhone: '+1 (555) 382-9012',
    callerEmail: 'jane.smith@example.com',
    topic: 'Automated Test Verification Lead',
    urgency: 'high',
    summary:
      'This test lead alert confirms that your Resend transactional email integration and automatic Caller Reply-To headers are operational.',
    keyNotes: 'Verified via Resend at ' + new Date().toLocaleTimeString(),
    status: 'new',
    createdAt: new Date().toISOString(),
  };

  return sendLeadAlertEmail(dummyLead, {
    enabled: true,
    destinationEmail: toEmail,
    triggerTopic: 'Test',
    emailTemplate: leadConfig?.emailTemplate,
  });
}
