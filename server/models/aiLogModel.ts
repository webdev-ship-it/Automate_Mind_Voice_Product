/**
 * ============================================================================
 * AutomateMind Voice Engine - AI Monitoring Logs Model (200-Entry Auto-Cap)
 * ============================================================================
 *
 * Purpose:
 *   Persists compact, secret-free AI execution and fallback events to Cloud
 *   Firestore (`aiLogs`) with a local JSON backup (`server/data/ai-logs.json`).
 *   Automatically trims records beyond the newest 200 entries so free-tier
 *   Firestore storage stays tiny, and supports instant Delete All cleanup.
 */

import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';

export const AI_LOG_MAX_ENTRIES = 200;
const AI_LOGS_CACHE_TTL_MS = 2 * 60 * 1000;

export type AiFeatureType = 'live_voice' | 'tts_preview' | 'key_test' | 'helper';
export type AiLogStatus = 'success' | 'fallback_success' | 'failed';
export type AiKeyTier = 'primary' | 'agent_backup' | 'global_override' | 'global_env' | 'none';
export type AiErrorCategory = 'quota' | 'auth' | 'model' | 'network' | 'unknown';

export interface AiLogAttempt {
  tier: AiKeyTier;
  model: string;
  maskedKey: string;
  ok: boolean;
  errorCategory?: AiErrorCategory;
  shortError?: string;
}

export interface AiLogEntry {
  id: string;
  timestamp: string;
  feature: AiFeatureType;
  siteId: string;
  agentName: string;
  status: AiLogStatus;
  finalTier: AiKeyTier;
  finalModel: string;
  maskedKeyUsed: string;
  latencyMs: number;
  attempts: AiLogAttempt[];
}

export interface AiLogSummary {
  total: number;
  cap: number;
  primaryCount: number;
  fallbackCount: number;
  failedCount: number;
  primaryRate: number;
  source: 'firestore' | 'local';
  lastSyncAt: string | null;
}

const DATA_DIR = path.join(process.cwd(), 'server', 'data');
const AI_LOGS_FILE = path.join(DATA_DIR, 'ai-logs.json');

let cachedLogs: AiLogEntry[] = [];
let isAiLogsSynced = false;
let lastAiLogsSyncAt = 0;
let isPruning = false;

function truncate(str: unknown, max: number): string {
  const s = String(str ?? '').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function loadAiLogsFromFile(): AiLogEntry[] {
  try {
    if (!fs.existsSync(AI_LOGS_FILE)) return [];
    const raw = fs.readFileSync(AI_LOGS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.logs)) return [];
    return parsed.logs.slice(0, AI_LOG_MAX_ENTRIES);
  } catch {
    return [];
  }
}

function saveAiLogsToFile(logs: AiLogEntry[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(AI_LOGS_FILE, JSON.stringify({ logs: logs.slice(0, AI_LOG_MAX_ENTRIES) }, null, 2), 'utf-8');
  } catch {
    // Non-fatal local backup error
  }
}

function sortLogsDesc(logs: AiLogEntry[]): AiLogEntry[] {
  return [...logs].sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
}

export async function syncAiLogsWithFirestore(): Promise<void> {
  try {
    const q = query(
      collection(db, 'aiLogs'),
      orderBy('timestamp', 'desc'),
      limit(AI_LOG_MAX_ENTRIES)
    );
    const snap = await Promise.race([
      getDocs(q),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Firestore aiLogs sync timeout')), 2500)),
    ]);

    const items = snap.docs.map((d) => d.data() as AiLogEntry);
    cachedLogs = sortLogsDesc(items).slice(0, AI_LOG_MAX_ENTRIES);
    saveAiLogsToFile(cachedLogs);
    isAiLogsSynced = true;
    lastAiLogsSyncAt = Date.now();
  } catch (err: any) {
    console.warn('[AiLogModel] Sync notice (operating on local cache):', err?.message || err);
    if (cachedLogs.length === 0) {
      cachedLogs = loadAiLogsFromFile();
    }
  }
}

async function pruneOverflowInFirestore(): Promise<void> {
  if (isPruning) return;
  isPruning = true;
  try {
    // Fetch slightly more than cap to detect & remove oldest overflow entries
    const snap = await getDocs(
      query(collection(db, 'aiLogs'), orderBy('timestamp', 'desc'), limit(AI_LOG_MAX_ENTRIES + 60))
    );
    if (snap.size <= AI_LOG_MAX_ENTRIES) return;

    const overflow = snap.docs.slice(AI_LOG_MAX_ENTRIES);
    const batch = writeBatch(db);
    for (const d of overflow) {
      batch.delete(d.ref);
    }
    await batch.commit();
  } catch {
    // Ignore transient pruning errors; next write will prune again
  } finally {
    isPruning = false;
  }
}

export async function recordAiLog(
  input: Omit<AiLogEntry, 'id' | 'timestamp'> & { timestamp?: string }
): Promise<AiLogEntry> {
  const safeAttempts: AiLogAttempt[] = (input.attempts || []).slice(0, 3).map((a) => ({
    tier: a.tier,
    model: truncate(a.model, 80),
    maskedKey: truncate(a.maskedKey, 32),
    ok: Boolean(a.ok),
    ...(a.errorCategory ? { errorCategory: a.errorCategory } : {}),
    ...(a.shortError ? { shortError: truncate(a.shortError, 240) } : {}),
  }));

  const entry: AiLogEntry = {
    id: `ailog-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: input.timestamp || new Date().toISOString(),
    feature: input.feature,
    siteId: truncate(input.siteId || 'global', 64),
    agentName: truncate(input.agentName || 'Global System', 80),
    status: input.status,
    finalTier: input.finalTier,
    finalModel: truncate(input.finalModel || '', 80),
    maskedKeyUsed: truncate(input.maskedKeyUsed || '', 32),
    latencyMs: Math.max(0, Math.round(Number(input.latencyMs) || 0)),
    attempts: safeAttempts,
  };

  if (cachedLogs.length === 0) {
    cachedLogs = loadAiLogsFromFile();
  }

  cachedLogs = [entry, ...cachedLogs].slice(0, AI_LOG_MAX_ENTRIES);
  saveAiLogsToFile(cachedLogs);

  try {
    await Promise.race([
      setDoc(doc(db, 'aiLogs', entry.id), entry),
      new Promise<void>((_, reject) => setTimeout(() => reject(new Error('Firestore aiLog write timeout')), 2500)),
    ]);
    isAiLogsSynced = true;
    // Prune oldest Firestore documents in background whenever we are at/above cap
    if (cachedLogs.length >= AI_LOG_MAX_ENTRIES) {
      void pruneOverflowInFirestore();
    }
  } catch (err: any) {
    console.warn('[AiLogModel] Write notice (kept in local cache):', err?.message || err);
  }

  return entry;
}

export function buildAiLogSummary(logs: AiLogEntry[]): AiLogSummary {
  const total = logs.length;
  const primaryCount = logs.filter((l) => l.status === 'success' && l.finalTier === 'primary').length;
  const fallbackCount = logs.filter((l) => l.status === 'fallback_success').length;
  const failedCount = logs.filter((l) => l.status === 'failed').length;
  const succeededTotal = logs.filter((l) => l.status !== 'failed').length;
  const primaryRate = total > 0 ? Math.round((succeededTotal / total) * 100) : 100;

  return {
    total,
    cap: AI_LOG_MAX_ENTRIES,
    primaryCount,
    fallbackCount,
    failedCount,
    primaryRate,
    source: isAiLogsSynced ? 'firestore' : 'local',
    lastSyncAt: lastAiLogsSyncAt ? new Date(lastAiLogsSyncAt).toISOString() : null,
  };
}

export async function getAiLogs(forceRefresh = false): Promise<{ logs: AiLogEntry[]; summary: AiLogSummary }> {
  const stale = Date.now() - lastAiLogsSyncAt > AI_LOGS_CACHE_TTL_MS;
  if (forceRefresh || stale || (!isAiLogsSynced && cachedLogs.length === 0)) {
    await syncAiLogsWithFirestore();
  }
  const logs = sortLogsDesc(cachedLogs).slice(0, AI_LOG_MAX_ENTRIES);
  return {
    logs,
    summary: buildAiLogSummary(logs),
  };
}

export async function deleteAllAiLogs(): Promise<{ deletedCount: number; firestoreCleared: boolean }> {
  const previousLocalCount = cachedLogs.length;
  cachedLogs = [];
  saveAiLogsToFile([]);
  lastAiLogsSyncAt = Date.now();

  let deletedFirestore = 0;
  let firestoreCleared = true;

  try {
    // Delete in safe batches (max 400 docs per batch) until collection is empty
    let safetyRounds = 0;
    while (safetyRounds < 10) {
      safetyRounds += 1;
      const snap = await Promise.race([
        getDocs(query(collection(db, 'aiLogs'), limit(400))),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Firestore delete query timeout')), 4000)),
      ]);

      if (snap.empty) break;

      if (snap.docs.length === 1) {
        await deleteDoc(snap.docs[0].ref);
        deletedFirestore += 1;
      } else {
        const batch = writeBatch(db);
        for (const d of snap.docs) {
          batch.delete(d.ref);
        }
        await batch.commit();
        deletedFirestore += snap.docs.length;
      }

      if (snap.docs.length < 400) break;
    }
    isAiLogsSynced = true;
  } catch (err: any) {
    firestoreCleared = false;
    console.warn('[AiLogModel] Delete-all Firestore warning:', err?.message || err);
  }

  return {
    deletedCount: Math.max(previousLocalCount, deletedFirestore),
    firestoreCleared,
  };
}
