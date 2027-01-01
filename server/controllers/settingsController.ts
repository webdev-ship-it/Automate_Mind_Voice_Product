/**
 * ============================================================================
 * AutomateMind Voice Platform - Global Tier 3 Settings Controller
 * ============================================================================
 */

import { Request, Response } from 'express';
import {
  getGlobalSettingsSummary,
  updateGlobalSettingsDoc,
  resetGlobalApiKey,
  testGeminiApiKey,
} from '../models/settingsModel';
import { AI_MODEL_PRESETS } from '../services/aiResolver';

export function getGlobalSettings(_req: Request, res: Response): void {
  const summary = getGlobalSettingsSummary();
  res.json({
    ...summary,
    presets: AI_MODEL_PRESETS,
  });
}

export async function testApiKey(req: Request, res: Response): Promise<void> {
  const { apiKey, model, mode } = req.body || {};
  if (!apiKey || typeof apiKey !== 'string' || !apiKey.trim()) {
    res.status(400).json({ error: 'apiKey string is required' });
    return;
  }

  const testMode: 'text' | 'live' | 'tts' =
    mode === 'live' ? 'live' : mode === 'tts' ? 'tts' : 'text';

  const result = await testGeminiApiKey(apiKey, typeof model === 'string' ? model : undefined, testMode);
  if (!result.valid) {
    res.status(400).json({
      valid: false,
      model: result.model,
      latencyMs: result.latencyMs,
      error: result.error || 'Gemini API authentication failed',
    });
    return;
  }

  res.json({
    valid: true,
    model: result.model,
    latencyMs: result.latencyMs,
    message: `Verified cleanly against ${result.model} (${result.latencyMs}ms)!`,
  });
}

export async function updateGlobalSettings(req: Request, res: Response): Promise<void> {
  const {
    apiKey,
    geminiLiveModel,
    geminiTtsModel,
    geminiTextModel,
    updatedBy,
  } = req.body || {};

  const hasApiKeyField = typeof apiKey === 'string' && apiKey.trim().length > 0;
  const hasModelUpdate =
    geminiLiveModel !== undefined ||
    geminiTtsModel !== undefined ||
    geminiTextModel !== undefined;

  if (!hasApiKeyField && !hasModelUpdate) {
    res.status(400).json({ error: 'Provide an API key or at least one global fallback model to update.' });
    return;
  }

  if (hasApiKeyField) {
    const testResult = await testGeminiApiKey(apiKey.trim(), typeof geminiTextModel === 'string' ? geminiTextModel : undefined, 'text');
    if (!testResult.valid) {
      res.status(400).json({
        error: `Invalid Gemini API Key: ${testResult.error || 'Authentication rejected by Google Gemini API'}`,
      });
      return;
    }
  }

  await updateGlobalSettingsDoc({
    apiKey: hasApiKeyField ? apiKey.trim() : undefined,
    preserveApiKey: !hasApiKeyField,
    geminiLiveModel: typeof geminiLiveModel === 'string' ? geminiLiveModel : undefined,
    geminiTtsModel: typeof geminiTtsModel === 'string' ? geminiTtsModel : undefined,
    geminiTextModel: typeof geminiTextModel === 'string' ? geminiTextModel : undefined,
    updatedBy: updatedBy || 'admin',
  });

  const summary = getGlobalSettingsSummary();
  res.json({
    success: true,
    ...summary,
    presets: AI_MODEL_PRESETS,
    message: hasApiKeyField
      ? 'Global Tier 3 fallback key and models saved!'
      : 'Global Tier 3 fallback models updated!',
  });
}

export async function resetGlobalSettings(_req: Request, res: Response): Promise<void> {
  await resetGlobalApiKey();
  const summary = getGlobalSettingsSummary();
  res.json({
    success: true,
    ...summary,
    presets: AI_MODEL_PRESETS,
    message: 'Reset Tier 3 global fallback back to .env defaults.',
  });
}
