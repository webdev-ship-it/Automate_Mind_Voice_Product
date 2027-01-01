/**
 * ============================================================================
 * AutomateMind Voice Engine - AI Monitoring Logs & Key/Model Test Controller
 * ============================================================================
 */

import { Request, Response } from 'express';
import { getAiLogs, deleteAllAiLogs } from '../models/aiLogModel';
import { getSiteById } from '../models/siteModel';
import { getGlobalAiFallbackConfig } from '../models/settingsModel';
import { AI_MODEL_PRESETS, testKeyAndModelPair } from '../services/aiResolver';

/**
 * GET /api/ai-logs
 * Returns bounded AI execution & fallback logs (max 200) + summary stats.
 */
export async function listAiLogs(req: Request, res: Response): Promise<void> {
  const forceRefresh = req.query.refresh === 'true';
  const { logs, summary } = await getAiLogs(forceRefresh);
  res.json({
    logs,
    summary,
    presets: AI_MODEL_PRESETS,
  });
}

/**
 * DELETE /api/ai-logs
 * Purges all AI log records from Firestore and local backup cache.
 */
export async function clearAllAiLogs(_req: Request, res: Response): Promise<void> {
  const result = await deleteAllAiLogs();
  res.json({
    success: true,
    deletedCount: result.deletedCount,
    firestoreCleared: result.firestoreCleared,
    message: `Cleared ${result.deletedCount} AI log ${result.deletedCount === 1 ? 'entry' : 'entries'}.`,
  });
}

/**
 * POST /api/ai-logs/test-key
 * Tests a candidate OR saved masked API key + model combination and logs result.
 */
export async function testAiKeyAndModel(req: Request, res: Response): Promise<void> {
  const {
    apiKey: rawCandidateKey,
    model: rawModel,
    siteId,
    tier = 'primary',
    mode = 'live',
  } = req.body || {};

  const globalCfg = getGlobalAiFallbackConfig();
  const site = siteId ? getSiteById(String(siteId)) : undefined;

  let keyToTest = typeof rawCandidateKey === 'string' ? rawCandidateKey.trim() : '';
  let resolvedTier: 'primary' | 'agent_backup' | 'global_override' | 'global_env' = 'primary';

  // If no raw key supplied, resolve saved key for the requested slot safely server-side
  if (!keyToTest) {
    if (tier === 'agent_backup') {
      keyToTest = (site?.fallbackApiKey || '').trim();
      resolvedTier = 'agent_backup';
    } else if (tier === 'global' || tier === 'global_override' || tier === 'global_env') {
      keyToTest = globalCfg.apiKey;
      resolvedTier = globalCfg.source === 'firestore' ? 'global_override' : 'global_env';
    } else {
      keyToTest = (site?.customApiKey || '').trim();
      resolvedTier = 'primary';
    }
  } else {
    if (tier === 'agent_backup') resolvedTier = 'agent_backup';
    else if (tier === 'global' || tier === 'global_override') resolvedTier = 'global_override';
    else if (tier === 'global_env') resolvedTier = 'global_env';
  }

  if (!keyToTest) {
    res.status(400).json({
      valid: false,
      error: 'No API key provided or saved for this slot yet. Paste a Gemini API key to test.',
    });
    return;
  }

  const testMode: 'text' | 'live' | 'tts' =
    mode === 'tts' ? 'tts' : mode === 'text' ? 'text' : 'live';

  const targetModel =
    (typeof rawModel === 'string' ? rawModel.trim() : '') ||
    (testMode === 'live'
      ? (tier === 'agent_backup' ? site?.fallbackModel : site?.model) || globalCfg.liveModel
      : testMode === 'tts'
      ? globalCfg.ttsModel
      : globalCfg.textModel);

  const result = await testKeyAndModelPair({
    apiKey: keyToTest,
    model: targetModel,
    tier: resolvedTier,
    siteId: site?.id || 'global',
    agentName: site?.name || 'Key Verification',
    mode: testMode,
  });

  if (!result.valid) {
    res.status(400).json(result);
    return;
  }

  res.json({
    ...result,
    message: `Connected cleanly to ${result.model} (${result.latencyMs}ms).`,
  });
}
