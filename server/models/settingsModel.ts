/**
 * ============================================================================
 * AutomateMind Voice Engine - Global Settings & Tier 3 Fallback Model
 * ============================================================================
 *
 * Manages the agency-wide Tier 3 Global Fallback Gemini API key & default
 * Live / TTS / Text models. `.env` provides baseline defaults; optional
 * Firestore overrides saved via Global Settings take precedence until reset.
 */

import path from 'path';
import fs from 'fs';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { getEnvAiDefaults } from '../config/env';
import {
  GlobalAiFallbackConfig,
  maskApiKey,
  testKeyAndModelPair,
} from '../services/aiResolver';

export interface GlobalSettings {
  id: string;
  geminiApiKey?: string;
  geminiLiveModel?: string;
  geminiTtsModel?: string;
  geminiTextModel?: string;
  updatedAt?: string;
  updatedBy?: string;
}

const DATA_DIR = path.join(process.cwd(), 'server', 'data');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings-config.json');

let cachedSettings: GlobalSettings = {
  id: 'global',
  geminiApiKey: '',
  geminiLiveModel: '',
  geminiTtsModel: '',
  geminiTextModel: '',
};

export function loadGlobalSettingsFromFile(): GlobalSettings {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      return { id: 'global', geminiApiKey: '', geminiLiveModel: '', geminiTtsModel: '', geminiTextModel: '' };
    }
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : { id: 'global', geminiApiKey: '' };
  } catch (err) {
    console.error('Failed to read settings-config.json:', err);
    return { id: 'global', geminiApiKey: '' };
  }
}

export function saveGlobalSettingsToFile(settings: GlobalSettings): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to write settings-config.json:', err);
  }
}

export async function syncGlobalSettingsWithFirestore(): Promise<void> {
  try {
    const docRef = doc(db, 'settings', 'global');
    const snap = await getDoc(docRef);

    if (snap.exists()) {
      cachedSettings = snap.data() as GlobalSettings;
      saveGlobalSettingsToFile(cachedSettings);
      console.log('[Settings] Global settings loaded from Firestore.');
    } else {
      cachedSettings = loadGlobalSettingsFromFile();
    }
  } catch (err) {
    console.warn('[Settings] Firestore global settings sync notice; using local fallback:', err);
    cachedSettings = loadGlobalSettingsFromFile();
  }
}

export function getGlobalApiKey(): string {
  if (cachedSettings.geminiApiKey && cachedSettings.geminiApiKey.trim()) {
    return cachedSettings.geminiApiKey.trim();
  }
  return getEnvAiDefaults().apiKey;
}

export function getGlobalAiFallbackConfig(): GlobalAiFallbackConfig {
  const envDefaults = getEnvAiDefaults();
  const dbKey = (cachedSettings.geminiApiKey || '').trim();
  const dbLive = (cachedSettings.geminiLiveModel || '').trim();
  const dbTts = (cachedSettings.geminiTtsModel || '').trim();
  const dbText = (cachedSettings.geminiTextModel || '').trim();

  const effectiveKey = dbKey || envDefaults.apiKey;
  const source: 'firestore' | 'env' | 'none' = dbKey
    ? 'firestore'
    : envDefaults.apiKey
    ? 'env'
    : 'none';

  return {
    apiKey: effectiveKey,
    source,
    liveModel: dbLive || envDefaults.liveModel,
    liveModelSource: dbLive ? 'firestore' : 'env',
    ttsModel: dbTts || envDefaults.ttsModel,
    ttsModelSource: dbTts ? 'firestore' : 'env',
    textModel: dbText || envDefaults.textModel,
    textModelSource: dbText ? 'firestore' : 'env',
  };
}

export function getGlobalSettingsSummary(): {
  configured: boolean;
  maskedKey: string;
  source: 'firestore' | 'env' | 'none';
  liveModel: string;
  liveModelSource: 'firestore' | 'env';
  ttsModel: string;
  ttsModelSource: 'firestore' | 'env';
  textModel: string;
  textModelSource: 'firestore' | 'env';
  envLiveModel: string;
  envTtsModel: string;
  envTextModel: string;
  hasEnvKey: boolean;
  updatedAt?: string;
  updatedBy?: string;
} {
  const cfg = getGlobalAiFallbackConfig();
  const envDefaults = getEnvAiDefaults();

  return {
    configured: Boolean(cfg.apiKey),
    maskedKey: cfg.apiKey ? maskApiKey(cfg.apiKey) : '',
    source: cfg.source,
    liveModel: cfg.liveModel,
    liveModelSource: cfg.liveModelSource,
    ttsModel: cfg.ttsModel,
    ttsModelSource: cfg.ttsModelSource,
    textModel: cfg.textModel,
    textModelSource: cfg.textModelSource,
    envLiveModel: envDefaults.liveModel,
    envTtsModel: envDefaults.ttsModel,
    envTextModel: envDefaults.textModel,
    hasEnvKey: Boolean(envDefaults.apiKey),
    updatedAt: cachedSettings.updatedAt,
    updatedBy: cachedSettings.updatedBy,
  };
}

export async function testGeminiApiKey(
  candidateKey: string,
  model?: string,
  mode: 'text' | 'live' | 'tts' = 'text'
): Promise<{ valid: boolean; error?: string; model?: string; latencyMs?: number }> {
  const cfg = getGlobalAiFallbackConfig();
  const targetModel =
    (model || '').trim() ||
    (mode === 'live' ? cfg.liveModel : mode === 'tts' ? cfg.ttsModel : cfg.textModel);

  const res = await testKeyAndModelPair({
    apiKey: candidateKey,
    model: targetModel,
    tier: 'global_override',
    siteId: 'global',
    agentName: 'Global Fallback Settings',
    mode,
  });

  return {
    valid: res.valid,
    error: res.error,
    model: res.model,
    latencyMs: res.latencyMs,
  };
}

export async function updateGlobalSettingsDoc(updates: {
  apiKey?: string;
  preserveApiKey?: boolean;
  geminiLiveModel?: string;
  geminiTtsModel?: string;
  geminiTextModel?: string;
  updatedBy?: string;
}): Promise<{ success: boolean; maskedKey: string }> {
  const nextApiKey = updates.preserveApiKey
    ? (cachedSettings.geminiApiKey || '')
    : (updates.apiKey ?? cachedSettings.geminiApiKey ?? '').trim();

  const newSettings: GlobalSettings = {
    id: 'global',
    geminiApiKey: nextApiKey,
    geminiLiveModel:
      updates.geminiLiveModel !== undefined
        ? updates.geminiLiveModel.trim()
        : (cachedSettings.geminiLiveModel || ''),
    geminiTtsModel:
      updates.geminiTtsModel !== undefined
        ? updates.geminiTtsModel.trim()
        : (cachedSettings.geminiTtsModel || ''),
    geminiTextModel:
      updates.geminiTextModel !== undefined
        ? updates.geminiTextModel.trim()
        : (cachedSettings.geminiTextModel || ''),
    updatedAt: new Date().toISOString(),
    updatedBy: updates.updatedBy || 'admin',
  };

  cachedSettings = newSettings;
  saveGlobalSettingsToFile(newSettings);

  try {
    await setDoc(doc(db, 'settings', 'global'), newSettings);
    console.log('[Settings] Updated global settings saved to Firestore.');
  } catch (err) {
    console.warn('[Settings] Failed writing global settings to Firestore:', err);
  }

  const effective = getGlobalApiKey();
  return {
    success: true,
    maskedKey: effective ? maskApiKey(effective) : '',
  };
}

export async function updateGlobalApiKey(
  apiKey: string,
  updatedBy: string = 'admin'
): Promise<{ success: boolean; maskedKey: string }> {
  return updateGlobalSettingsDoc({ apiKey, updatedBy });
}

export async function resetGlobalApiKey(): Promise<{ success: boolean; maskedKey: string; source: string }> {
  const newSettings: GlobalSettings = {
    id: 'global',
    geminiApiKey: '',
    geminiLiveModel: '',
    geminiTtsModel: '',
    geminiTextModel: '',
    updatedAt: new Date().toISOString(),
    updatedBy: 'reset',
  };

  cachedSettings = newSettings;
  saveGlobalSettingsToFile(newSettings);

  try {
    await setDoc(doc(db, 'settings', 'global'), newSettings);
  } catch (err) {
    console.warn('[Settings] Failed resetting global settings in Firestore:', err);
  }

  const envDefaults = getEnvAiDefaults();
  return {
    success: true,
    maskedKey: envDefaults.apiKey ? maskApiKey(envDefaults.apiKey) : '',
    source: envDefaults.apiKey ? 'env' : 'none',
  };
}
