/**
 * ============================================================================
 * AutomateMind Voice Engine - Unified 3-Tier AI Key & Model Failover Resolver
 * ============================================================================
 *
 * Hierarchy:
 *   Tier 1 (primary)         : Per-agent custom API key + model stored in DB
 *   Tier 2 (agent_backup)    : Per-agent backup API key + model stored in DB
 *   Tier 3 (global_override  : Global Settings UI override OR `.env` global
 *           / global_env)      GEMINI_API_KEY + GEMINI_*_MODEL fallback
 *
 * Automatically fails over on:
 *   - quota   (429, RESOURCE_EXHAUSTED, rate limit, daily cap)
 *   - auth    (401, 403, invalid API key, permission denied)
 *   - model   (404, model not found, unsupported model)
 *   - network (timeout, ECONNRESET, ETIMEDOUT, ENOTFOUND, 500/502/503/504, fetch)
 *
 * Every execution emits a compact, secret-free entry into `aiLogs` (200-cap).
 */

import { GoogleGenAI } from '@google/genai';
import { getEnvAiDefaults } from '../config/env';
import {
  AiErrorCategory,
  AiFeatureType,
  AiKeyTier,
  AiLogAttempt,
  recordAiLog,
} from '../models/aiLogModel';

export interface AiCandidate {
  tier: Exclude<AiKeyTier, 'none'>;
  apiKey: string;
  model: string;
  maskedKey: string;
}

export interface SiteAiConfig {
  id?: string;
  name?: string;
  customApiKey?: string;
  model?: string;
  fallbackApiKey?: string;
  fallbackModel?: string;
}

export interface GlobalAiFallbackConfig {
  apiKey: string;
  source: 'firestore' | 'env' | 'none';
  liveModel: string;
  liveModelSource: 'firestore' | 'env';
  ttsModel: string;
  ttsModelSource: 'firestore' | 'env';
  textModel: string;
  textModelSource: 'firestore' | 'env';
}

export interface AiFallbackResult<T> {
  result: T;
  finalTier: Exclude<AiKeyTier, 'none'>;
  finalModel: string;
  maskedKeyUsed: string;
  fallbackUsed: boolean;
  fallbackWarning: string | null;
  attempts: AiLogAttempt[];
  latencyMs: number;
}

export const AI_MODEL_PRESETS = {
  live: [
    { id: 'gemini-4-live', label: 'gemini-4-live (Recommended · Native Audio)' },
    { id: 'gemini-3.8-live', label: 'gemini-3.8-live (Compatibility Audio)' },
  ],
  tts: [
    { id: 'gemini-3.8-flash-lite-tts', label: 'gemini-3.8-flash-lite-tts (Recommended · Free/Fast)' },
    { id: 'gemini-3.8-flash-tts', label: 'gemini-3.8-flash-tts (Expressive Voice)' },
  ],
  text: [
    { id: 'gemini-helium', label: 'gemini-helium (Recommended · Free/Fast)' },
    { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (Ultra-Light)' },
  ],
};

export function maskApiKey(key?: string): string {
  const trimmed = (key || '').trim();
  if (!trimmed) return 'none';
  if (trimmed.length >= 10) {
    return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
  }
  return '******';
}

export function isMaskedPlaceholder(value?: string): boolean {
  if (!value) return false;
  return value.includes('...') || value === '******';
}

export function createScopedGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function sanitizeErrorMessage(err: unknown): string {
  const raw =
    (err as any)?.message ||
    (typeof err === 'string' ? err : String(err ?? 'Unknown AI error'));
  // Redact any accidental API key substring
  const scrubbed = raw.replace(/AIza[0-9A-Za-z\-_]{20,}/g, 'AIza***REDACTED***');
  return scrubbed.length > 220 ? `${scrubbed.slice(0, 219)}…` : scrubbed;
}

export function classifyGeminiError(err: unknown): {
  category: AiErrorCategory;
  retryable: boolean;
  shortMessage: string;
} {
  const shortMessage = sanitizeErrorMessage(err);
  const status = Number((err as any)?.status || (err as any)?.code || 0);
  const lower = shortMessage.toLowerCase();

  // Quota / Rate Limit (429)
  if (
    status === 429 ||
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('too many requests') ||
    lower.includes('exhausted')
  ) {
    return { category: 'quota', retryable: true, shortMessage };
  }

  // Auth / Invalid API Key (401 / 403)
  if (
    status === 401 ||
    status === 403 ||
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthorized') ||
    lower.includes('permission_denied') ||
    lower.includes('permission denied') ||
    lower.includes('api key expired')
  ) {
    return { category: 'auth', retryable: true, shortMessage };
  }

  // Missing / Unsupported Model (404 / model errors)
  if (
    status === 404 ||
    lower.includes('404') ||
    lower.includes('model not found') ||
    lower.includes('not found') ||
    lower.includes('is not supported') ||
    lower.includes('unsupported model') ||
    lower.includes('unknown model') ||
    lower.includes('does not exist') ||
    lower.includes('invalid model') ||
    (lower.includes('model') && lower.includes('not available'))
  ) {
    return { category: 'model', retryable: true, shortMessage };
  }

  // Network / Timeout / Server 5xx / Connection drops
  if (
    status >= 500 ||
    lower.includes('500') ||
    lower.includes('502') ||
    lower.includes('503') ||
    lower.includes('504') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('etimedout') ||
    lower.includes('econnreset') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('fetch failed') ||
    lower.includes('network') ||
    lower.includes('socket') ||
    lower.includes('websocket') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('deadline')
  ) {
    return { category: 'network', retryable: true, shortMessage };
  }

  // Default to retryable so backup tiers still protect live calls unless explicitly empty
  return { category: 'unknown', retryable: true, shortMessage };
}

function defaultModelForFeature(feature: AiFeatureType, globalCfg: GlobalAiFallbackConfig): string {
  if (feature === 'live_voice') return globalCfg.liveModel || getEnvAiDefaults().liveModel;
  if (feature === 'tts_preview') return globalCfg.ttsModel || getEnvAiDefaults().ttsModel;
  return globalCfg.textModel || getEnvAiDefaults().textModel;
}

/**
 * Builds deduplicated ordered candidates: Primary -> Agent Backup -> Global Fallback.
 */
export function buildAiCandidateChain(
  feature: AiFeatureType,
  globalCfg: GlobalAiFallbackConfig,
  site?: SiteAiConfig | null,
  explicitModelOverride?: string
): AiCandidate[] {
  const candidates: AiCandidate[] = [];
  const seen = new Set<string>();

  const pushCandidate = (tier: Exclude<AiKeyTier, 'none'>, rawKey?: string, rawModel?: string) => {
    const cleanKey = (rawKey || '').trim();
    const cleanModel = (rawModel || '').trim() || defaultModelForFeature(feature, globalCfg);
    if (!cleanKey) return;
    const dedupeKey = `${cleanKey}::${cleanModel}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    candidates.push({
      tier,
      apiKey: cleanKey,
      model: cleanModel,
      maskedKey: maskApiKey(cleanKey),
    });
  };

  const primaryKey = (site?.customApiKey || '').trim();
  const backupKey = (site?.fallbackApiKey || '').trim();
  const globalKey = (globalCfg.apiKey || '').trim();
  const globalTier: Exclude<AiKeyTier, 'none'> =
    globalCfg.source === 'firestore' ? 'global_override' : 'global_env';

  const primaryModel = explicitModelOverride?.trim()
    ? explicitModelOverride.trim()
    : feature === 'live_voice'
    ? (site?.model || '').trim() || globalCfg.liveModel
    : defaultModelForFeature(feature, globalCfg);

  const backupModel = explicitModelOverride?.trim()
    ? explicitModelOverride.trim()
    : feature === 'live_voice'
    ? (site?.fallbackModel || '').trim() || (site?.model || '').trim() || globalCfg.liveModel
    : defaultModelForFeature(feature, globalCfg);

  const globalModel = explicitModelOverride?.trim()
    ? explicitModelOverride.trim()
    : defaultModelForFeature(feature, globalCfg);

  // Tier 1: Agent Primary (if key configured)
  if (primaryKey) {
    pushCandidate('primary', primaryKey, primaryModel);
  }

  // Tier 2: Agent Backup (if backup key configured, OR if backup model differs using available key)
  if (backupKey) {
    pushCandidate('agent_backup', backupKey, backupModel);
  } else if (
    feature === 'live_voice' &&
    site?.fallbackModel &&
    site.fallbackModel.trim() &&
    site.fallbackModel.trim() !== primaryModel &&
    (primaryKey || globalKey)
  ) {
    pushCandidate('agent_backup', primaryKey || globalKey, site.fallbackModel.trim());
  }

  // Tier 3: Global Fallback (UI override or `.env`)
  if (globalKey) {
    pushCandidate(globalTier, globalKey, globalModel);
  }

  return candidates;
}

export function tierLabel(tier: AiKeyTier): string {
  switch (tier) {
    case 'primary':
      return 'Agent Primary (Tier 1)';
    case 'agent_backup':
      return 'Agent Backup (Tier 2)';
    case 'global_override':
      return 'Global Settings Override (Tier 3)';
    case 'global_env':
      return 'Global .env Fallback (Tier 3)';
    default:
      return 'None';
  }
}

export async function executeWithAiFallback<T>(params: {
  feature: AiFeatureType;
  site?: SiteAiConfig | null;
  globalCfg: GlobalAiFallbackConfig;
  explicitModelOverride?: string;
  runner: (candidate: AiCandidate, client: GoogleGenAI) => Promise<T>;
  skipLog?: boolean;
}): Promise<AiFallbackResult<T>> {
  const { feature, site, globalCfg, explicitModelOverride, runner, skipLog } = params;
  const candidates = buildAiCandidateChain(feature, globalCfg, site, explicitModelOverride);
  const startedAt = Date.now();
  const attempts: AiLogAttempt[] = [];

  if (candidates.length === 0) {
    const errMsg = 'No Gemini API key is configured. Add an agent key or set GEMINI_API_KEY in .env / Global Settings.';
    if (!skipLog) {
      void recordAiLog({
        feature,
        siteId: site?.id || 'global',
        agentName: site?.name || 'Global System',
        status: 'failed',
        finalTier: 'none',
        finalModel: defaultModelForFeature(feature, globalCfg),
        maskedKeyUsed: 'none',
        latencyMs: Date.now() - startedAt,
        attempts: [
          {
            tier: 'none',
            model: defaultModelForFeature(feature, globalCfg),
            maskedKey: 'none',
            ok: false,
            errorCategory: 'auth',
            shortError: errMsg,
          },
        ],
      });
    }
    throw new Error(errMsg);
  }

  let lastError: unknown = null;

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    const client = createScopedGeminiClient(candidate.apiKey);

    try {
      const result = await runner(candidate, client);
      attempts.push({
        tier: candidate.tier,
        model: candidate.model,
        maskedKey: candidate.maskedKey,
        ok: true,
      });

      const latencyMs = Date.now() - startedAt;
      const fallbackUsed = i > 0;
      const prevFailure = fallbackUsed ? attempts[i - 1] : undefined;
      const fallbackWarning = fallbackUsed
        ? `Previous tier failed (${prevFailure?.errorCategory || 'error'}: ${prevFailure?.shortError || 'unavailable'}). Running on ${tierLabel(candidate.tier)} · ${candidate.model}.`
        : null;

      if (!skipLog) {
        void recordAiLog({
          feature,
          siteId: site?.id || 'global',
          agentName: site?.name || 'Global System',
          status: fallbackUsed ? 'fallback_success' : 'success',
          finalTier: candidate.tier,
          finalModel: candidate.model,
          maskedKeyUsed: candidate.maskedKey,
          latencyMs,
          attempts,
        });
      }

      return {
        result,
        finalTier: candidate.tier,
        finalModel: candidate.model,
        maskedKeyUsed: candidate.maskedKey,
        fallbackUsed,
        fallbackWarning,
        attempts,
        latencyMs,
      };
    } catch (err) {
      lastError = err;
      const classified = classifyGeminiError(err);
      attempts.push({
        tier: candidate.tier,
        model: candidate.model,
        maskedKey: candidate.maskedKey,
        ok: false,
        errorCategory: classified.category,
        shortError: classified.shortMessage,
      });

      console.warn(
        `[AI Resolver] ${feature} failed on ${candidate.tier} (${candidate.model}, ${candidate.maskedKey}) [${classified.category}]: ${classified.shortMessage}`
      );

      if (!classified.retryable) break;
    }
  }

  const latencyMs = Date.now() - startedAt;
  const lastAttempt = attempts[attempts.length - 1];
  if (!skipLog) {
    void recordAiLog({
      feature,
      siteId: site?.id || 'global',
      agentName: site?.name || 'Global System',
      status: 'failed',
      finalTier: 'none',
      finalModel: lastAttempt?.model || defaultModelForFeature(feature, globalCfg),
      maskedKeyUsed: lastAttempt?.maskedKey || 'none',
      latencyMs,
      attempts,
    });
  }

  const finalMessage =
    attempts.length > 1
      ? `All ${attempts.length} AI fallback tiers failed. Last error (${lastAttempt?.errorCategory || 'error'}): ${lastAttempt?.shortError || sanitizeErrorMessage(lastError)}`
      : sanitizeErrorMessage(lastError);

  throw new Error(finalMessage);
}

/**
 * Tests a specific API key + model combination and logs the test to `aiLogs`.
 */
export async function testKeyAndModelPair(params: {
  apiKey: string;
  model: string;
  tier?: Exclude<AiKeyTier, 'none'>;
  siteId?: string;
  agentName?: string;
  mode?: 'text' | 'live' | 'tts';
}): Promise<{ valid: boolean; model: string; latencyMs: number; errorCategory?: AiErrorCategory; error?: string }> {
  const cleanKey = (params.apiKey || '').trim();
  const mode = params.mode || 'text';
  const envDefaults = getEnvAiDefaults();
  const cleanModel =
    (params.model || '').trim() ||
    (mode === 'live' ? envDefaults.liveModel : mode === 'tts' ? envDefaults.ttsModel : envDefaults.textModel);

  if (!cleanKey) {
    return { valid: false, model: cleanModel, latencyMs: 0, errorCategory: 'auth', error: 'API key cannot be empty.' };
  }

  const startedAt = Date.now();
  const client = createScopedGeminiClient(cleanKey);
  const maskedKey = maskApiKey(cleanKey);
  const tier = params.tier || 'primary';

  try {
    if (mode === 'live') {
      // Quick live metadata/model lookup check or handshake test (falls back to models.get if live connect closes early)
      const isLiveModel = cleanModel.toLowerCase().includes('live') || cleanModel.toLowerCase().includes('audio');
      if (isLiveModel) {
        const session = await Promise.race([
          client.live.connect({
            model: cleanModel,
            config: { responseModalities: ['AUDIO' as any] },
            callbacks: {
              onmessage: () => {},
              onerror: () => {},
              onclose: () => {},
            },
          }),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Live handshake timeout (8s)')), 8000)),
        ]);
        try {
          session.close();
        } catch {
          // ignore close errors
        }
      } else {
        await client.models.generateContent({
          model: cleanModel,
          contents: 'Ping test. Reply with OK.',
        });
      }
    } else {
      await client.models.generateContent({
        model: cleanModel,
        contents: 'Ping test. Reply with OK.',
      });
    }

    const latencyMs = Date.now() - startedAt;
    void recordAiLog({
      feature: 'key_test',
      siteId: params.siteId || 'global',
      agentName: params.agentName || 'Key Verification',
      status: 'success',
      finalTier: tier,
      finalModel: cleanModel,
      maskedKeyUsed: maskedKey,
      latencyMs,
      attempts: [{ tier, model: cleanModel, maskedKey, ok: true }],
    });

    return { valid: true, model: cleanModel, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const classified = classifyGeminiError(err);

    void recordAiLog({
      feature: 'key_test',
      siteId: params.siteId || 'global',
      agentName: params.agentName || 'Key Verification',
      status: 'failed',
      finalTier: 'none',
      finalModel: cleanModel,
      maskedKeyUsed: maskedKey,
      latencyMs,
      attempts: [
        {
          tier,
          model: cleanModel,
          maskedKey,
          ok: false,
          errorCategory: classified.category,
          shortError: classified.shortMessage,
        },
      ],
    });

    return {
      valid: false,
      model: cleanModel,
      latencyMs,
      errorCategory: classified.category,
      error: classified.shortMessage,
    };
  }
}
