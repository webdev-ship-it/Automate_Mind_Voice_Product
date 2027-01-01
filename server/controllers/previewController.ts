/**
 * ============================================================================
 * AutomateMind Voice Engine - Voice Sample & TTS Preview Controller
 * ============================================================================
 *
 * Uses bounded LRU cache first, then routes cache-miss TTS generations through
 * the unified 3-tier AI resolver (Agent Primary -> Agent Backup -> Global Fallback)
 * and logs executions/failovers into `aiLogs`.
 */

import { Request, Response } from 'express';
import { Modality } from '@google/genai';
import { getGlobalAiFallbackConfig } from '../models/settingsModel';
import { getSiteById } from '../models/siteModel';
import { executeWithAiFallback } from '../services/aiResolver';

const ALLOWED_VOICES = new Set(['Kore', 'Fenrir', 'Puck', 'Zephyr', 'Charon']);
const MAX_TEXT_LENGTH = 300;
const MAX_CACHE_ENTRIES = 40;
const MAX_CACHE_BYTES = 15 * 1024 * 1024;

interface CachedPreviewEntry {
  base64Audio: string;
  format: string;
  bytes: number;
  cachedAt: number;
}

const sampleAudioCache = new Map<string, CachedPreviewEntry>();
let totalCachedBytes = 0;

function getFromLru(key: string): CachedPreviewEntry | undefined {
  const existing = sampleAudioCache.get(key);
  if (!existing) return undefined;
  sampleAudioCache.delete(key);
  sampleAudioCache.set(key, existing);
  return existing;
}

function setInLru(key: string, entry: CachedPreviewEntry): void {
  if (sampleAudioCache.has(key)) {
    const prev = sampleAudioCache.get(key)!;
    totalCachedBytes -= prev.bytes;
    sampleAudioCache.delete(key);
  }

  sampleAudioCache.set(key, entry);
  totalCachedBytes += entry.bytes;

  while (sampleAudioCache.size > MAX_CACHE_ENTRIES || totalCachedBytes > MAX_CACHE_BYTES) {
    const oldestKey = sampleAudioCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = sampleAudioCache.get(oldestKey);
    if (oldest) totalCachedBytes -= oldest.bytes;
    sampleAudioCache.delete(oldestKey);
  }
}

export function getPreviewCacheStats(): { entries: number; maxEntries: number; bytes: number; maxBytes: number } {
  return {
    entries: sampleAudioCache.size,
    maxEntries: MAX_CACHE_ENTRIES,
    bytes: totalCachedBytes,
    maxBytes: MAX_CACHE_BYTES,
  };
}

export async function generateVoiceSample(req: Request, res: Response): Promise<void> {
  const requestedVoice = String(req.body.voice || 'Kore').trim();
  const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
  const rawText = String(req.body.text || 'Hello! Welcome to AutomateMind. How can I help you today?').trim();
  const text = rawText.slice(0, MAX_TEXT_LENGTH);
  const customApiKey = req.body.customApiKey ? String(req.body.customApiKey).trim() : '';
  const siteId = req.body.siteId ? String(req.body.siteId).trim() : '';
  const site = siteId ? getSiteById(siteId) : undefined;

  if (!text) {
    res.status(400).json({ error: 'Preview text cannot be empty.' });
    return;
  }

  const cacheKey = `${voice}:${text}`;
  const cached = getFromLru(cacheKey);
  if (cached) {
    res.json({
      cached: true,
      cacheEntries: sampleAudioCache.size,
      voice,
      format: cached.format,
      audioBase64: cached.base64Audio,
    });
    return;
  }

  try {
    const globalCfg = getGlobalAiFallbackConfig();
    const effectiveSite = {
      id: site?.id || siteId || 'voice-studio',
      name: site?.name || 'Voice Studio Preview',
      customApiKey: customApiKey || site?.customApiKey || '',
      fallbackApiKey: site?.fallbackApiKey || '',
      model: site?.model,
      fallbackModel: site?.fallbackModel,
    };

    const resolved = await executeWithAiFallback({
      feature: 'tts_preview',
      site: effectiveSite,
      globalCfg,
      runner: async (candidate, client) => {
        const ttsResponse = await client.models.generateContent({
          model: candidate.model,
          contents: [{ role: 'user', parts: [{ text }] }],
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: voice,
                },
              },
            },
          },
        });
        const base64Audio = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          throw new Error('No audio returned by TTS model');
        }
        return base64Audio;
      },
    });

    setInLru(cacheKey, {
      base64Audio: resolved.result,
      format: 'audio/wav',
      bytes: resolved.result.length,
      cachedAt: Date.now(),
    });

    res.json({
      cached: false,
      cacheEntries: sampleAudioCache.size,
      voice,
      format: 'audio/wav',
      audioBase64: resolved.result,
      modelUsed: resolved.finalModel,
      tierUsed: resolved.finalTier,
      fallbackUsed: resolved.fallbackUsed,
      fallbackWarning: resolved.fallbackWarning,
    });
  } catch (err: any) {
    console.error('[PreviewController] Audio preview generation error:', err);
    res.status(500).json({
      error: 'Failed to generate voice sample',
      details: err.message || String(err),
    });
  }
}
