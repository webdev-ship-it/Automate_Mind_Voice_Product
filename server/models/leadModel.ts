/**
 * ============================================================================
 * AutomateMind Voice Platform - Lead Capture & Management Model
 * ============================================================================
 * 
 * Purpose:
 *   Data access and persistence layer for real-time captured voice caller leads:
 *     - Stores lead records in Cloud Firestore (`leads` collection) with bounded
 *       free-tier queries and dual-tier local backup.
 *     - Supports per-call deduplication (`upsertLeadBySession`) so repeated
 *       `captureLead` calls in the same conversation update one CRM record.
 *     - Stores compact bounded call transcript excerpts (`<= 20` turns / `<= 4KB`).
 * 
 * Architecture Role: Lead Persistence Model (Service / Data Layer)
 */

import fs from 'fs';
import path from 'path';
import { db } from '../config/firebase';
import { doc, getDocs, setDoc, deleteDoc, collection, query, limit, where, writeBatch } from '../config/firestore';

export interface TranscriptEntry {
  speaker: 'caller' | 'agent';
  text: string;
  at: string;
}

export interface LeadRecord {
  id: string;
  siteId: string;
  agentName: string;
  businessName: string;
  callSessionId?: string;
  callerName?: string;
  callerPhone?: string;
  callerEmail?: string;
  topic: string;
  urgency?: 'high' | 'medium' | 'standard';
  summary: string;
  keyNotes?: string;
  transcriptExcerpt?: TranscriptEntry[];
  dedupeCount?: number;
  status: 'new' | 'contacted' | 'converted' | 'archived';
  emailSentTo?: string;
  emailSentAt?: string;
  emailStatus?: 'sent' | 'retrying' | 'failed' | 'not_configured';
  emailAttempts?: number;
  lastEmailError?: string;
  createdAt: string;
  updatedAt?: string;
}

const DATA_DIR = path.join(process.cwd(), 'server', 'data');
const LEADS_FILE = path.join(DATA_DIR, 'leads-cache.json');

let cachedLeads: LeadRecord[] = [];
let isLeadsLoaded = false;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    } catch (e) {
      console.warn('[LeadModel] Could not create data directory:', e);
    }
  }
}

function loadLeadsFromFile(): LeadRecord[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(LEADS_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(LEADS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('[LeadModel] Could not read leads cache from disk:', err);
    return [];
  }
}

function saveLeadsToFile(leads: LeadRecord[]): void {
  try {
    ensureDataDir();
    fs.writeFileSync(LEADS_FILE, JSON.stringify(leads, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[LeadModel] Could not write leads cache to disk:', err);
  }
}

/**
 * Keeps transcript excerpts compact so Firestore docs stay cheap (well inside free-tier limits).
 */
export function trimTranscriptExcerpt(entries?: TranscriptEntry[]): TranscriptEntry[] | undefined {
  if (!entries || !Array.isArray(entries) || entries.length === 0) return undefined;
  const maxTurns = 20;
  const maxCharsTotal = 3800;
  const recent = entries.slice(-maxTurns).map((e) => ({
    speaker: e.speaker,
    text: String(e.text || '').trim().slice(0, 320),
    at: e.at || new Date().toISOString(),
  })).filter((e) => e.text.length > 0);

  let totalChars = 0;
  const bounded: TranscriptEntry[] = [];
  for (let i = recent.length - 1; i >= 0; i--) {
    const item = recent[i];
    if (totalChars + item.text.length > maxCharsTotal) break;
    totalChars += item.text.length;
    bounded.unshift(item);
  }
  return bounded.length > 0 ? bounded : undefined;
}

export async function syncLeadsWithFirestore(): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, 'leads'), limit(250)));
    if (!snap.empty) {
      const remoteLeads: LeadRecord[] = [];
      snap.forEach((d) => remoteLeads.push(d.data() as LeadRecord));
      cachedLeads = remoteLeads.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      saveLeadsToFile(cachedLeads);
      console.log(`[LeadModel] Successfully synced ${cachedLeads.length} leads from Cloud Firestore.`);
    } else {
      cachedLeads = loadLeadsFromFile();
    }
  } catch (err) {
    console.warn('[LeadModel] Firestore leads sync notice (using local cache):', err);
    cachedLeads = loadLeadsFromFile();
  }
  isLeadsLoaded = true;
}

export function getAllLeads(siteId?: string, status?: string): LeadRecord[] {
  if (!isLeadsLoaded) {
    cachedLeads = loadLeadsFromFile();
    isLeadsLoaded = true;
  }

  let results = [...cachedLeads];
  if (siteId && siteId !== 'all') {
    results = results.filter((l) => l.siteId === siteId);
  }
  if (status && status !== 'all') {
    results = results.filter((l) => l.status === status);
  }

  return results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function getLeadById(id: string): LeadRecord | undefined {
  if (!isLeadsLoaded) {
    cachedLeads = loadLeadsFromFile();
    isLeadsLoaded = true;
  }
  return cachedLeads.find((l) => l.id === id);
}

export async function saveLead(lead: LeadRecord): Promise<LeadRecord> {
  if (!isLeadsLoaded) {
    cachedLeads = loadLeadsFromFile();
    isLeadsLoaded = true;
  }

  const normalized: LeadRecord = {
    ...lead,
    transcriptExcerpt: trimTranscriptExcerpt(lead.transcriptExcerpt),
  };

  const existingIdx = cachedLeads.findIndex((l) => l.id === normalized.id);
  if (existingIdx !== -1) {
    normalized.updatedAt = new Date().toISOString();
    cachedLeads[existingIdx] = { ...cachedLeads[existingIdx], ...normalized };
  } else {
    cachedLeads.unshift(normalized);
  }

  const finalRecord = existingIdx !== -1 ? cachedLeads[existingIdx] : normalized;
  saveLeadsToFile(cachedLeads);

  // Strip undefined properties before Firestore write
  const firestorePayload = JSON.parse(JSON.stringify(finalRecord));

  try {
    await Promise.race([
      setDoc(doc(db, 'leads', finalRecord.id), firestorePayload),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore write timeout')), 2500)),
    ]);
  } catch (err: any) {
    console.warn('[LeadModel] Note on Firestore lead write (persisted to local cache):', err?.message || err);
  }

  return finalRecord;
}

/**
 * Deduplicates repeated `captureLead` calls within the same live call session.
 * Merges updated phone/email/notes/transcript into one CRM lead instead of duplicating rows.
 */
export async function upsertLeadBySession(
  callSessionId: string,
  incoming: LeadRecord
): Promise<{ lead: LeadRecord; isUpdate: boolean }> {
  if (!isLeadsLoaded) {
    cachedLeads = loadLeadsFromFile();
    isLeadsLoaded = true;
  }

  const existing = callSessionId
    ? cachedLeads.find((l) => l.callSessionId === callSessionId && l.siteId === incoming.siteId)
    : undefined;

  if (!existing) {
    const saved = await saveLead({
      ...incoming,
      callSessionId,
      dedupeCount: 1,
    });
    return { lead: saved, isUpdate: false };
  }

  const merged: LeadRecord = {
    ...existing,
    callerName: incoming.callerName || existing.callerName,
    callerPhone: incoming.callerPhone || existing.callerPhone,
    callerEmail: incoming.callerEmail || existing.callerEmail,
    topic: incoming.topic || existing.topic,
    urgency: incoming.urgency === 'high' ? 'high' : (existing.urgency === 'high' ? 'high' : (incoming.urgency || existing.urgency)),
    summary: incoming.summary && incoming.summary.length >= (existing.summary || '').length ? incoming.summary : existing.summary,
    keyNotes: incoming.keyNotes || existing.keyNotes,
    transcriptExcerpt: trimTranscriptExcerpt(incoming.transcriptExcerpt || existing.transcriptExcerpt),
    dedupeCount: (existing.dedupeCount || 1) + 1,
    updatedAt: new Date().toISOString(),
  };

  const saved = await saveLead(merged);
  return { lead: saved, isUpdate: true };
}

export async function updateLeadStatus(
  id: string,
  status: 'new' | 'contacted' | 'converted' | 'archived'
): Promise<LeadRecord | null> {
  const lead = getLeadById(id);
  if (!lead) return null;

  lead.status = status;
  lead.updatedAt = new Date().toISOString();
  await saveLead(lead);
  return lead;
}

export async function deleteLeadDoc(id: string): Promise<boolean> {
  if (!isLeadsLoaded) {
    cachedLeads = loadLeadsFromFile();
    isLeadsLoaded = true;
  }

  const idx = cachedLeads.findIndex((l) => l.id === id);
  if (idx === -1) return false;

  cachedLeads.splice(idx, 1);
  saveLeadsToFile(cachedLeads);

  try {
    await Promise.race([
      deleteDoc(doc(db, 'leads', id)),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore delete timeout')), 2500)),
    ]);
  } catch (err: any) {
    console.warn('[LeadModel] Note on Firestore lead delete (removed from local cache):', err?.message || err);
  }

  return true;
}

/**
 * Deletes all leads (or only leads belonging to a specific `siteId`) from
 * local cache and Cloud Firestore using safe bounded write batches.
 */
export async function deleteLeadsByFilter(siteId?: string): Promise<{ deletedCount: number; siteId: string }> {
  if (!isLeadsLoaded) {
    cachedLeads = loadLeadsFromFile();
    isLeadsLoaded = true;
  }

  const normalizedSiteId = siteId && siteId.trim() && siteId.trim() !== 'all' ? siteId.trim() : 'all';
  const toDelete =
    normalizedSiteId === 'all'
      ? [...cachedLeads]
      : cachedLeads.filter((l) => l.siteId === normalizedSiteId);

  const idsToDelete = new Set(toDelete.map((l) => l.id));

  cachedLeads =
    normalizedSiteId === 'all'
      ? []
      : cachedLeads.filter((l) => l.siteId !== normalizedSiteId);
  saveLeadsToFile(cachedLeads);

  // Also include any matching Firestore docs not currently in memory cache
  try {
    const q =
      normalizedSiteId === 'all'
        ? query(collection(db, 'leads'), limit(450))
        : query(collection(db, 'leads'), where('siteId', '==', normalizedSiteId), limit(450));

    const snap = await Promise.race([
      getDocs(q),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
    ]);

    if (snap && !snap.empty) {
      snap.forEach((d) => idsToDelete.add(d.id));
    }

    const allIds = Array.from(idsToDelete);
    const BATCH_SIZE = 400;
    for (let i = 0; i < allIds.length; i += BATCH_SIZE) {
      const chunk = allIds.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      for (const docId of chunk) {
        batch.delete(doc(db, 'leads', docId));
      }
      await Promise.race([
        batch.commit(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore bulk delete timeout')), 4500)),
      ]);
    }
  } catch (err: any) {
    console.warn('[LeadModel] Note on Firestore bulk lead delete (local cache cleared):', err?.message || err);
  }

  return { deletedCount: idsToDelete.size, siteId: normalizedSiteId };
}
