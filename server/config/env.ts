/**
 * ============================================================================
 * AutomateMind Voice Engine - Environment & Google GenAI SDK Configuration
 * ============================================================================
 * 
 * Purpose:
 *   Loads environment variables from `.env` (supporting both monorepo root
 *   execution and standalone `server/` execution in VS Code / GCP Cloud Run),
 *   exports runtime flags, security allowlists, free-tier daily caps, Tier 3
 *   global AI key/model fallbacks, Resend email defaults, and initializes the
 *   default `@google/genai` SDK client.
 * 
 * Architecture Role: Environment Configuration & Default AI Engine Provider
 */

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load `.env` from CWD first (e.g., `server/.env` or root `.env`), then fallback to monorepo root `.env`
const candidateEnvPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../.env'),
];

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

// Port number for the web server (Cloud Run injects PORT=8080, local default 3000)
export const PORT = Number(process.env.PORT) || 3000;

// Production environment indicator flag
export const isProd = process.env.NODE_ENV === 'production';

// Allowed client origin(s) for decoupled frontend deployments (e.g. Firebase Hosting)
export const CLIENT_URL = (process.env.CLIENT_URL || '').trim();

// Authorized agency administrator email allowlist (comma-separated, must be verified via Firebase Auth)
export function parseAdminEmailAllowlist(raw?: string): string[] {
  const source = (raw || '').trim();
  const entries = source
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set(entries));
}

const rawAdminEmails = process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || 'villanvillan073@gmail.com';
export const ADMIN_EMAILS = parseAdminEmailAllowlist(rawAdminEmails);
export const ADMIN_EMAIL = ADMIN_EMAILS[0] || 'villanvillan073@gmail.com';

export function isAllowedAdminEmail(email?: string | null): boolean {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;
  return ADMIN_EMAILS.includes(normalized);
}

// Global zero-investment free-tier safety cap for daily live calls (resets UTC midnight)
export const GLOBAL_DAILY_CALL_CAP = Math.max(1, Number(process.env.GLOBAL_DAILY_CALL_CAP) || 150);

// Tier 3 Global Fallback Gemini API key & models from `.env`
export const apiKey = (process.env.GEMINI_API_KEY || '').trim();
export const GEMINI_LIVE_MODEL = (process.env.GEMINI_LIVE_MODEL || 'gemini-4-live').trim();
export const GEMINI_TTS_MODEL = (process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts').trim();
export const GEMINI_TEXT_MODEL = (process.env.GEMINI_TEXT_MODEL || 'gemini-helium').trim();

// Resend Transactional Email defaults (overridable via Global Settings UI or Secret Manager)
export const RESEND_API_KEY = (process.env.RESEND_API_KEY || '').trim();
export const RESEND_FROM_EMAIL = (process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev').trim();
export const RESEND_FROM_NAME = (process.env.RESEND_FROM_NAME || 'AutomateMind Agency').trim();

export function getEnvAiDefaults() {
  return {
    apiKey: (process.env.GEMINI_API_KEY || '').trim(),
    liveModel: (process.env.GEMINI_LIVE_MODEL || 'gemini-4-live').trim(),
    ttsModel: (process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts').trim(),
    textModel: (process.env.GEMINI_TEXT_MODEL || 'gemini-helium').trim(),
  };
}
