/**
 * ============================================================================
 * AutomateMind Voice Engine - Site Controller
 * ============================================================================
 * 
 * Purpose:
 *   Handles all HTTP REST requests regarding client voice agent configurations:
 *     - listSites: Returns TTL-cached agents with masked API keys (zero secret leaks).
 *     - getSite: Retrieves single agent profile with masked API keys.
 *     - getPublicSite: Returns sanitized public config for embed widgets.
 *     - createSite / updateSite / deleteSite / cloneSite: Single-writer CRUD.
 * 
 * Architecture Role: Controller (MVC)
 */

import { Request, Response } from 'express';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  SiteConfig,
  loadSites,
  getSiteById,
  createSiteDoc,
  updateSiteDoc,
  deleteSiteDoc,
  cloneSiteDoc,
  getIsFirestoreSynced,
  setCachedSites,
  saveSitesToFile,
  getLastSitesSyncAt,
  SITES_CACHE_TTL_MS,
} from '../models/siteModel';

function maskApiKey(key?: string): string {
  const trimmed = (key || '').trim();
  if (!trimmed) return '';
  if (trimmed.length >= 10) {
    return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
  }
  return '******';
}

function isMaskedPlaceholder(value?: string): boolean {
  if (!value) return false;
  return value.includes('...') || value === '******';
}

/**
 * Strips plaintext `customApiKey` before returning agent profiles over REST.
 */
function sanitizeAdminSite(site: SiteConfig) {
  const { customApiKey, fallbackApiKey, ...rest } = site;
  const hasCustomApiKey = Boolean(customApiKey && customApiKey.trim());
  const hasFallbackApiKey = Boolean(fallbackApiKey && fallbackApiKey.trim());
  return {
    ...rest,
    dailyCallCap: Math.max(1, Number(site.dailyCallCap) || 50),
    customApiKey: '', // Never expose raw Tier 1 key back to browser
    hasCustomApiKey,
    maskedCustomApiKey: hasCustomApiKey ? maskApiKey(customApiKey) : '',
    fallbackApiKey: '', // Never expose raw Tier 2 backup key back to browser
    hasFallbackApiKey,
    maskedFallbackApiKey: hasFallbackApiKey ? maskApiKey(fallbackApiKey) : '',
  };
}

let inMemoryRefreshAt = 0;

/**
 * GET /api/sites
 * Lists all active client voice agents from cache (refreshing from Firestore only
 * when cache TTL expires or `?refresh=true` is explicitly requested).
 */
export async function listSites(req: Request, res: Response): Promise<void> {
  const forceRefresh = req.query.refresh === 'true';
  const lastSync = Math.max(getLastSitesSyncAt(), inMemoryRefreshAt);
  const cacheStale = Date.now() - lastSync > SITES_CACHE_TTL_MS;

  if (forceRefresh || cacheStale || loadSites().length === 0) {
    try {
      const snap = await getDocs(query(collection(db, 'sites'), limit(100)));
      if (!snap.empty) {
        const sitesFromDb = snap.docs.map((d) => d.data() as SiteConfig);
        setCachedSites(sitesFromDb);
        saveSitesToFile(sitesFromDb);
      }
      inMemoryRefreshAt = Date.now();
    } catch {
      // Serve cached sites seamlessly during transient Firestore hiccups
    }
  }

  const sites = loadSites().map(sanitizeAdminSite);
  res.json({
    sites,
    source: getIsFirestoreSynced() ? 'firestore' : 'local',
    cached: !forceRefresh && !cacheStale,
  });
}

export function getSite(req: Request, res: Response): void {
  const site = getSiteById(req.params.siteId);
  if (!site) {
    res.status(404).json({ error: 'Site not found' });
    return;
  }
  res.json({ site: sanitizeAdminSite(site) });
}

export function getPublicSite(req: Request, res: Response): void {
  const site = getSiteById(req.params.siteId);
  if (!site) {
    res.status(404).json({ error: 'Site not found' });
    return;
  }

  // Public sanitized view for external widgets (no internal system prompts or secrets exposed)
  const publicConfig = {
    id: site.id,
    name: site.name,
    businessName: site.businessName,
    agentName: site.agentName,
    welcomeGreeting: site.welcomeGreeting,
    closingGreeting: site.closingGreeting,
    language: site.language,
    voice: site.voice,
    maxCallDurationMinutes: site.maxCallDurationMinutes,
    silenceFollowupEnabled: site.silenceFollowupEnabled,
    silenceTimeoutSeconds: site.silenceTimeoutSeconds,
    silenceFollowupMode: site.silenceFollowupMode || 'dynamic',
    silenceClosingMessage:
      site.silenceClosingMessage ||
      "I haven't heard from you in a moment, so I'll let you go for now. Feel free to reach back out anytime. Have a wonderful day!",
    silenceFollowupPrompt: site.silenceFollowupPrompt,
    preset: site.preset,
    dsp: site.dsp,
    widgetConfig: site.widgetConfig,
    enabled: site.enabled,
  };

  res.json({ site: publicConfig });
}

export async function createSite(req: Request, res: Response): Promise<void> {
  const businessName = (req.body.businessName || req.body.clientName || req.body.siteName || '').trim();
  const agentName = (req.body.agentName || (businessName ? `${businessName} Assistant` : 'Aura')).trim();
  const name = (req.body.name || req.body.siteName || (businessName ? `${businessName} Assistant` : '')).trim();

  if (!businessName) {
    res.status(400).json({ error: 'businessName (or siteName/clientName) is required' });
    return;
  }

  const sites = loadSites();
  const rawId = req.body.id || req.body.siteId || name.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 32);
  const id = rawId || `agent-${Date.now()}`;

  if (sites.some((s) => s.id === id)) {
    res.status(409).json({ error: `Site with ID "${id}" already exists` });
    return;
  }

  const reqVoice = req.body.voice || req.body.voiceSettings?.voiceName;
  const voice = ['Kore', 'Fenrir', 'Puck', 'Zephyr', 'Charon'].includes(reqVoice) ? reqVoice : 'Kore';

  const newSite: SiteConfig = {
    id,
    name: name.trim(),
    businessName: businessName.trim(),
    agentName: agentName.trim(),
    clientName: req.body.clientName ? String(req.body.clientName).trim() : businessName.trim(),
    clientTag: req.body.clientTag ? String(req.body.clientTag).trim().toLowerCase() : 'general',
    customApiKey: req.body.customApiKey ? String(req.body.customApiKey).trim() : '',
    model: req.body.model ? String(req.body.model).trim() : (process.env.GEMINI_LIVE_MODEL || 'gemini-4-live'),
    fallbackApiKey: req.body.fallbackApiKey ? String(req.body.fallbackApiKey).trim() : '',
    fallbackModel: req.body.fallbackModel ? String(req.body.fallbackModel).trim() : '',
    purpose: req.body.purpose || 'Voice customer assistance and inquiry handling.',
    systemInstructions:
      req.body.systemInstructions ||
      `You are ${agentName}, a polite, succinct voice assistant for ${businessName}. Answer questions briefly in 1-3 sentences.`,
    faq: req.body.faq || '',
    welcomeGreeting: req.body.welcomeGreeting || `Hello! Welcome to ${businessName}. How can I help you today?`,
    closingGreeting: req.body.closingGreeting || 'Thank you for your time. Have a great day!',
    language: req.body.language || 'en-US',
    voice,
    maxCallDurationMinutes: Math.min(60, Math.max(1, Number(req.body.maxCallDurationMinutes) || 10)),
    silenceFollowupEnabled: req.body.silenceFollowupEnabled !== false,
    silenceTimeoutSeconds: Number(req.body.silenceTimeoutSeconds) || 2.5,
    silenceFollowupPrompt: req.body.silenceFollowupPrompt || "Take your time. Is there anything else you'd like to know?",
    allowedOrigins: Array.isArray(req.body.allowedOrigins) ? req.body.allowedOrigins : ['*'],
    rateLimitPerMinute: Math.min(120, Math.max(1, Number(req.body.rateLimitPerMinute) || 30)),
    dailyCallCap: Math.min(10000, Math.max(1, Number(req.body.dailyCallCap) || 50)),
    enabled: true,
    preset: req.body.preset || 'Natural',
    dsp: req.body.dsp || {
      bass: 50,
      lowMidWarmth: 50,
      vocalBody: 50,
      presence: 50,
      treble: 50,
      airiness: 50,
      resonance: 20,
      compression: 30,
      volume: 80,
      officeAmbience: 20,
      speakingSpeed: 100,
    },
    widgetConfig: req.body.widgetConfig || undefined,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await createSiteDoc(newSite);
  inMemoryRefreshAt = Date.now();
  res.status(201).json({ site: sanitizeAdminSite(newSite), message: 'Site created and persisted to Firestore' });
}

export async function updateSite(req: Request, res: Response): Promise<void> {
  const sites = loadSites();
  const index = sites.findIndex((s) => s.id === req.params.siteId);
  if (index === -1) {
    res.status(404).json({ error: 'Site not found' });
    return;
  }

  const body = req.body;
  const existingSite = sites[index];

  // Validation
  if (body.agentName && typeof body.agentName !== 'string') {
    res.status(400).json({ error: 'agentName must be a string' });
    return;
  }
  if (body.voice && !['Kore', 'Fenrir', 'Puck', 'Zephyr', 'Charon'].includes(body.voice)) {
    res.status(400).json({ error: 'voice must be one of Kore, Fenrir, Puck, Zephyr, Charon' });
    return;
  }
  if (body.maxCallDurationMinutes && (body.maxCallDurationMinutes < 1 || body.maxCallDurationMinutes > 60)) {
    res.status(400).json({ error: 'maxCallDurationMinutes must be between 1 and 60' });
    return;
  }

  // Safely preserve existing Tier 1 & Tier 2 keys when client sends empty/masked values
  let nextCustomApiKey = existingSite.customApiKey || '';
  if (body.clearCustomApiKey === true) {
    nextCustomApiKey = '';
  } else if (typeof body.customApiKey === 'string') {
    const candidate = body.customApiKey.trim();
    if (candidate && !isMaskedPlaceholder(candidate)) {
      nextCustomApiKey = candidate;
    }
  }

  let nextFallbackApiKey = existingSite.fallbackApiKey || '';
  if (body.clearFallbackApiKey === true) {
    nextFallbackApiKey = '';
  } else if (typeof body.fallbackApiKey === 'string') {
    const candidate = body.fallbackApiKey.trim();
    if (candidate && !isMaskedPlaceholder(candidate)) {
      nextFallbackApiKey = candidate;
    }
  }

  // Sanitize DSP numbers to 0-100%
  let sanitizedDsp = existingSite.dsp;
  if (body.dsp && typeof body.dsp === 'object') {
    sanitizedDsp = {
      bass: Math.min(100, Math.max(0, Number(body.dsp.bass ?? existingSite.dsp.bass))),
      lowMidWarmth: Math.min(100, Math.max(0, Number(body.dsp.lowMidWarmth ?? existingSite.dsp.lowMidWarmth))),
      vocalBody: Math.min(100, Math.max(0, Number(body.dsp.vocalBody ?? existingSite.dsp.vocalBody))),
      presence: Math.min(100, Math.max(0, Number(body.dsp.presence ?? existingSite.dsp.presence))),
      treble: Math.min(100, Math.max(0, Number(body.dsp.treble ?? existingSite.dsp.treble))),
      airiness: Math.min(100, Math.max(0, Number(body.dsp.airiness ?? existingSite.dsp.airiness))),
      resonance: Math.min(100, Math.max(0, Number(body.dsp.resonance ?? existingSite.dsp.resonance ?? 20))),
      compression: Math.min(100, Math.max(0, Number(body.dsp.compression ?? existingSite.dsp.compression ?? 30))),
      volume: Math.min(100, Math.max(0, Number(body.dsp.volume ?? existingSite.dsp.volume ?? 80))),
      officeAmbience: Math.min(
        100,
        Math.max(
          0,
          Number(
            body.dsp.officeAmbience ??
              existingSite.dsp.officeAmbience ??
              body.dsp.overallAmbience ??
              existingSite.dsp.overallAmbience ??
              20
          )
        )
      ),
      speakingSpeed: Math.min(200, Math.max(50, Number(body.dsp.speakingSpeed ?? existingSite.dsp.speakingSpeed ?? 100))),
      ambienceEnabled:
        body.dsp.ambienceEnabled !== undefined
          ? Boolean(body.dsp.ambienceEnabled)
          : Boolean(existingSite.dsp.ambienceEnabled ?? true),
    };
  }

  const updatedSite: SiteConfig = {
    ...existingSite,
    name: body.name !== undefined ? String(body.name).trim() : existingSite.name,
    businessName: body.businessName !== undefined ? String(body.businessName).trim() : existingSite.businessName,
    agentName: body.agentName !== undefined ? String(body.agentName).trim() : existingSite.agentName,
    clientName: body.clientName !== undefined ? String(body.clientName).trim() : (existingSite.clientName || existingSite.businessName),
    clientTag: body.clientTag !== undefined ? String(body.clientTag).trim().toLowerCase() : (existingSite.clientTag || 'general'),
    customApiKey: nextCustomApiKey,
    model: body.model !== undefined ? String(body.model).trim() : (existingSite.model || process.env.GEMINI_LIVE_MODEL || 'gemini-4-live'),
    fallbackApiKey: nextFallbackApiKey,
    fallbackModel: body.fallbackModel !== undefined ? String(body.fallbackModel).trim() : (existingSite.fallbackModel || ''),
    purpose: body.purpose !== undefined ? String(body.purpose) : existingSite.purpose,
    systemInstructions:
      body.systemInstructions !== undefined ? String(body.systemInstructions) : existingSite.systemInstructions,
    faq: body.faq !== undefined ? String(body.faq) : existingSite.faq,
    welcomeGreeting:
      body.welcomeGreeting !== undefined ? String(body.welcomeGreeting).trim() : existingSite.welcomeGreeting,
    closingGreeting:
      body.closingGreeting !== undefined ? String(body.closingGreeting).trim() : existingSite.closingGreeting,
    language: body.language !== undefined ? String(body.language) : existingSite.language,
    voice: body.voice || existingSite.voice,
    maxCallDurationMinutes:
      body.maxCallDurationMinutes !== undefined ? Number(body.maxCallDurationMinutes) : existingSite.maxCallDurationMinutes,
    silenceFollowupEnabled:
      body.silenceFollowupEnabled !== undefined ? Boolean(body.silenceFollowupEnabled) : existingSite.silenceFollowupEnabled,
    silenceTimeoutSeconds:
      body.silenceTimeoutSeconds !== undefined ? Number(body.silenceTimeoutSeconds) : existingSite.silenceTimeoutSeconds,
    silenceFollowupMode:
      body.silenceFollowupMode === 'custom'
        ? 'custom'
        : body.silenceFollowupMode || existingSite.silenceFollowupMode || 'dynamic',
    silenceClosingMessage:
      body.silenceClosingMessage !== undefined
        ? String(body.silenceClosingMessage)
        : existingSite.silenceClosingMessage ||
          "I haven't heard from you in a moment, so I'll let you go for now. Feel free to reach back out anytime. Have a wonderful day!",
    silenceFollowupPrompt:
      body.silenceFollowupPrompt !== undefined ? String(body.silenceFollowupPrompt) : existingSite.silenceFollowupPrompt,
    allowedOrigins: Array.isArray(body.allowedOrigins) ? body.allowedOrigins : existingSite.allowedOrigins,
    rateLimitPerMinute:
      body.rateLimitPerMinute !== undefined
        ? Math.min(120, Math.max(1, Number(body.rateLimitPerMinute)))
        : existingSite.rateLimitPerMinute,
    dailyCallCap:
      body.dailyCallCap !== undefined
        ? Math.min(10000, Math.max(1, Number(body.dailyCallCap)))
        : Math.max(1, Number(existingSite.dailyCallCap) || 50),
    enabled: body.enabled !== undefined ? Boolean(body.enabled) : existingSite.enabled,
    preset: body.preset || existingSite.preset,
    dsp: sanitizedDsp,
    widgetConfig: body.widgetConfig !== undefined ? body.widgetConfig : existingSite.widgetConfig,
    leadConfig: body.leadConfig !== undefined ? body.leadConfig : existingSite.leadConfig,
    updatedAt: new Date().toISOString(),
  };

  await updateSiteDoc(updatedSite);
  inMemoryRefreshAt = Date.now();
  res.json({ site: sanitizeAdminSite(updatedSite), message: 'Configuration saved and persisted to Firestore' });
}

export async function deleteSite(req: Request, res: Response): Promise<void> {
  const deletedSite = await deleteSiteDoc(req.params.siteId);
  if (!deletedSite) {
    res.status(404).json({ error: 'Site not found' });
    return;
  }
  inMemoryRefreshAt = Date.now();
  res.json({ success: true, message: `Site "${deletedSite.name}" deleted successfully` });
}

export async function cloneSite(req: Request, res: Response): Promise<void> {
  const cloned = await cloneSiteDoc(req.params.siteId, req.body || {});
  if (!cloned) {
    res.status(404).json({ error: 'Source site not found to clone' });
    return;
  }
  inMemoryRefreshAt = Date.now();
  res.status(201).json({ site: sanitizeAdminSite(cloned), message: `Cloned agent "${cloned.name}" successfully created` });
}
