/**
 * ============================================================================
 * AutomateMind Voice Engine - Ephemeral Session & Quota Telemetry Controller
 * ============================================================================
 * 
 * Purpose:
 *   Issues cryptographically random, short-lived session tokens for caller clients
 *   so raw Gemini API keys are never exposed to external browsers.
 *   Enforces production zero-cost safety boundaries:
 *     1. Allowed Origins Check (Cross-Origin Protection).
 *     2. Rolling 60-Second Rate Limiter (anti-spam / anti-DoS).
 *     3. Daily Call Caps (per-agent and global UTC midnight reset) to stay
 *        safely within Gemini free-tier quotas.
 *     4. Automatic Expired Token Sweeping to prevent memory leaks.
 * 
 * Architecture Role: Security Gatekeeper, Token Mint & Quota Telemetry (MVC)
 */

import crypto from 'crypto';
import { Request, Response } from 'express';
import { GLOBAL_DAILY_CALL_CAP } from '../config/env';
import { getSiteById, loadSites } from '../models/siteModel';
import { getGlobalSettingsSummary } from '../models/settingsModel';
import { getPreviewCacheStats } from './previewController';

export interface SessionTokenRecord {
  siteId: string;
  expiresAt: number;
  origin?: string;
  usedCount: number;
}

/**
 * In-Memory Ephemeral Token Store (60-minute TTL, cryptographically random)
 */
export const tokenStore = new Map<string, SessionTokenRecord>();

/**
 * Sliding Window Rate Limiting Map (last 60s timestamps per site ID)
 */
export const rateLimitMap = new Map<string, number[]>();

/**
 * Global BYAK Key Rolling 60s Timestamps
 */
let globalRateLimitTimestamps: number[] = [];

/**
 * Daily Call Counters (UTC YYYY-MM-DD auto-reset)
 */
let activeUsageDate = getUtcDateKey();
let globalDailyCalls = 0;
const siteDailyCalls = new Map<string, number>();

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function rollDailyWindowIfNeeded(): void {
  const today = getUtcDateKey();
  if (today !== activeUsageDate) {
    activeUsageDate = today;
    globalDailyCalls = 0;
    siteDailyCalls.clear();
  }
}

// Sweep expired session tokens & stale rate timestamps every 5 minutes (prevents RAM growth)
const gcTimer = setInterval(() => {
  const now = Date.now();
  for (const [token, record] of tokenStore.entries()) {
    if (record.expiresAt < now) {
      tokenStore.delete(token);
    }
  }
  for (const [siteId, timestamps] of rateLimitMap.entries()) {
    const active = timestamps.filter((t) => now - t < 60000);
    if (active.length === 0) {
      rateLimitMap.delete(siteId);
    } else {
      rateLimitMap.set(siteId, active);
    }
  }
  globalRateLimitTimestamps = globalRateLimitTimestamps.filter((t) => now - t < 60000);
}, 5 * 60 * 1000);
gcTimer.unref?.();

/**
 * Strictly validates a WebSocket session token during `/ws/live` upgrade/connect.
 */
export function validateSessionToken(
  token: string,
  requestedSiteId?: string
): { valid: boolean; record?: SessionTokenRecord; reason?: string } {
  if (!token || typeof token !== 'string' || !token.startsWith('am_sess_')) {
    return { valid: false, reason: 'Missing or malformed session token' };
  }

  const record = tokenStore.get(token);
  if (!record) {
    return { valid: false, reason: 'Invalid or unrecognized session token' };
  }

  if (record.expiresAt < Date.now()) {
    tokenStore.delete(token);
    return { valid: false, reason: 'Session token has expired' };
  }

  if (requestedSiteId && requestedSiteId !== 'default' && record.siteId !== requestedSiteId) {
    return { valid: false, reason: 'Session token is not valid for this agent' };
  }

  record.usedCount += 1;
  return { valid: true, record };
}

/**
 * POST /api/session/token
 * Validates origin, RPM rate limit, and daily free-tier caps before issuing a 60-min token.
 */
export function issueToken(req: Request, res: Response): void {
  rollDailyWindowIfNeeded();

  const requestedSiteId = req.body.siteId || req.body.id || 'default';

  // 1. Fetch agent configuration
  const site = getSiteById(requestedSiteId) || getSiteById('default');
  if (!site) {
    res.status(404).json({ error: 'No active voice agent configured' });
    return;
  }
  if (!site.enabled) {
    res.status(403).json({ error: 'This agent is currently disabled' });
    return;
  }

  const effectiveSiteId = site.id;

  // 2. Check Allowed Origins (CORS domain lockdown)
  const requestOrigin = String(req.body.origin || req.headers.origin || req.headers.referer || '').trim();
  const isInternalRequest = !requestOrigin || (req.headers.host && requestOrigin.includes(req.headers.host));

  if (!isInternalRequest && site.allowedOrigins && !site.allowedOrigins.includes('*')) {
    const match = site.allowedOrigins.some((allowed) => {
      try {
        const allowedHost = new URL(allowed).host;
        const reqHost = new URL(requestOrigin).host;
        return allowedHost === reqHost;
      } catch {
        return allowed === requestOrigin;
      }
    });
    if (!match) {
      res.status(403).json({ error: 'Origin not allowed for this siteId' });
      return;
    }
  }

  // 3. Free-Tier Daily Call Caps (Global + Per-Agent)
  const siteCap = Math.max(1, Number(site.dailyCallCap) || 50);
  const currentSiteCalls = siteDailyCalls.get(effectiveSiteId) || 0;

  if (globalDailyCalls >= GLOBAL_DAILY_CALL_CAP) {
    res.status(429).json({
      error: 'Daily platform call limit reached. Calls reset automatically at midnight UTC.',
      quotaExceeded: true,
      scope: 'global_daily',
    });
    return;
  }

  if (currentSiteCalls >= siteCap) {
    res.status(429).json({
      error: `Daily call limit reached for ${site.businessName || site.name}. Please try again tomorrow.`,
      quotaExceeded: true,
      scope: 'site_daily',
    });
    return;
  }

  // 4. Sliding Window Rate Limiting (per site ID, last 60s)
  const now = Date.now();
  const timestamps = rateLimitMap.get(effectiveSiteId) || [];
  const validTimestamps = timestamps.filter((t) => now - t < 60000);
  if (validTimestamps.length >= (site.rateLimitPerMinute || 30)) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait before starting another session.' });
    return;
  }
  validTimestamps.push(now);
  rateLimitMap.set(effectiveSiteId, validTimestamps);

  // Track daily usage
  globalDailyCalls += 1;
  siteDailyCalls.set(effectiveSiteId, currentSiteCalls + 1);

  if (!site.customApiKey || !site.customApiKey.trim()) {
    globalRateLimitTimestamps = globalRateLimitTimestamps.filter((t) => now - t < 60000);
    globalRateLimitTimestamps.push(now);
  }

  // 5. Generate cryptographically secure 256-bit ephemeral token
  const token = `am_sess_${crypto.randomBytes(32).toString('hex')}`;
  tokenStore.set(token, {
    siteId: effectiveSiteId,
    expiresAt: now + 60 * 60 * 1000, // 60 minutes validity
    origin: requestOrigin,
    usedCount: 0,
  });

  // 6. Return token and sanitized public agent metadata (zero secrets)
  res.json({
    token,
    sessionToken: token,
    expiresInSeconds: 3600,
    siteConfig: {
      id: site.id,
      siteId: site.id,
      name: site.name,
      agentName: site.agentName,
      businessName: site.businessName,
      welcomeGreeting: site.welcomeGreeting,
      closingGreeting: site.closingGreeting,
      voice: site.voice,
      maxCallDurationMinutes: site.maxCallDurationMinutes,
      silenceFollowupEnabled: site.silenceFollowupEnabled,
      silenceTimeoutSeconds: site.silenceTimeoutSeconds,
      silenceFollowupPrompt: site.silenceFollowupPrompt,
      preset: site.preset,
      dsp: site.dsp,
      widgetConfig: site.widgetConfig,
    },
  });
}

/**
 * GET /api/session/ratelimits (or /api/sessions/ratelimits)
 * Returns real-time rolling 60-second RPM telemetry, daily call caps, and cache health.
 */
export function getRateLimitsTelemetry(_req: Request, res: Response): void {
  rollDailyWindowIfNeeded();

  const now = Date.now();
  const allSites = loadSites();
  const globalSummary = getGlobalSettingsSummary();

  globalRateLimitTimestamps = globalRateLimitTimestamps.filter((t) => now - t < 60000);
  const globalLimit = 60;
  const globalUsed = globalRateLimitTimestamps.length;

  const sitesTelemetry: Record<
    string,
    {
      usedThisMinute: number;
      limitPerMinute: number;
      remaining: number;
      percentage: number;
      dailyUsed: number;
      dailyCap: number;
      dailyRemaining: number;
      hasCustomKey: boolean;
      keySource: 'custom' | 'global_fallback' | 'env';
    }
  > = {};

  for (const s of allSites) {
    const rawTimestamps = rateLimitMap.get(s.id) || [];
    const active = rawTimestamps.filter((t) => now - t < 60000);
    rateLimitMap.set(s.id, active);

    const limit = s.rateLimitPerMinute || 30;
    const used = active.length;
    const remaining = Math.max(0, limit - used);
    const percentage = Math.min(100, Math.round((used / limit) * 100));

    const dailyCap = Math.max(1, Number(s.dailyCallCap) || 50);
    const dailyUsed = siteDailyCalls.get(s.id) || 0;

    const hasCustomKey = Boolean(s.customApiKey && s.customApiKey.trim());
    const keySource: 'custom' | 'global_fallback' | 'env' = hasCustomKey
      ? 'custom'
      : globalSummary.configured && globalSummary.source !== 'env'
      ? 'global_fallback'
      : 'env';

    sitesTelemetry[s.id] = {
      usedThisMinute: used,
      limitPerMinute: limit,
      remaining,
      percentage,
      dailyUsed,
      dailyCap,
      dailyRemaining: Math.max(0, dailyCap - dailyUsed),
      hasCustomKey,
      keySource,
    };
  }

  res.json({
    timestamp: now,
    usageDateUtc: activeUsageDate,
    activeTokens: tokenStore.size,
    previewCache: getPreviewCacheStats(),
    global: {
      usedThisMinute: globalUsed,
      limitPerMinute: globalLimit,
      remaining: Math.max(0, globalLimit - globalUsed),
      percentage: Math.min(100, Math.round((globalUsed / globalLimit) * 100)),
      dailyUsed: globalDailyCalls,
      dailyCap: GLOBAL_DAILY_CALL_CAP,
      dailyRemaining: Math.max(0, GLOBAL_DAILY_CALL_CAP - globalDailyCalls),
      source: globalSummary.source || 'env',
      configured: globalSummary.configured,
    },
    sites: sitesTelemetry,
  });
}
