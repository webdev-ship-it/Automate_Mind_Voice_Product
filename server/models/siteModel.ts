/**
 * ============================================================================
 * AutomateMind Voice Engine - Site Model & Multi-Layer Persistence
 * ============================================================================
 * 
 * Purpose:
 *   Defines the core data contracts for Voice Agent Sites (`SiteConfig`),
 *   Vocal Equalization Settings (`DspSettings`), and Widget Styling (`WidgetConfig`).
 *   Manages multi-tier persistence:
 *     1. In-Memory Cache: Fast zero-latency reads for incoming real-time calls.
 *     2. Local JSON File Backup: Resilient fallback when internet or DB blips occur.
 *     3. Cloud Firestore: Authoritative permanent database storage.
 * 
 * Architecture Role: Model (MVC) & Persistence Layer
 */

import path from 'path';
import fs from 'fs';
import { collection, doc, getDocs, setDoc, deleteDoc, query, limit } from 'firebase/firestore';
import { db, firebaseConfig } from '../config/firebase';
import { seedPresetsIfEmpty } from './presetModel';
import { syncGlobalSettingsWithFirestore } from './settingsModel';
import { syncResendWithFirestore } from '../services/resendService';

/**
 * Audio Digital Signal Processing (DSP) parameters
 * Controls equalizers, presence, airiness, and office ambience volume.
 */
export interface DspSettings {
  bass: number;                  // Low frequencies (60Hz - 250Hz)
  lowMidWarmth: number;          // Low-mid vocal resonance (300Hz - 600Hz)
  vocalBody: number;             // Body & clarity (800Hz - 1.5kHz)
  presence: number;              // Diction & articulation (2.5kHz - 4.5kHz)
  treble: number;                // Highs & brilliance (6kHz - 10kHz)
  airiness: number;              // High frequency breath (12kHz - 16kHz)
  resonance: number;             // Peak sharpness / Q-factor
  compression: number;           // Dynamic range compression amount
  volume: number;                // Output gain multiplier
  officeAmbience?: number;       // Background office sound mix level (0-100)
  speakingSpeed?: number;        // Spoken cadence percentage (e.g. 100% normal)
  overallAmbience?: number;      // Legacy ambience volume alias
  colleagueChatter?: number;     // Sub-ambience mix channel
  distantChatter?: number;       // Sub-ambience mix channel
  keyboardSounds?: number;       // Sub-ambience mix channel
  airConditioningHum?: number;   // Sub-ambience mix channel
  ambienceEnabled?: boolean;     // Whether office ambience loop is active
  ambiencePreset?: string;       // Active ambience sound profile name
}

/**
 * 100% Customizable Widget Configuration
 * Controls themes, screen coordinates, state labels, tooltips, and manual CSS.
 */
export interface WidgetConfig {
  theme?: 'modern' | 'cyberpunk' | 'minimal' | 'emerald' | 'sunset' | 'orb' | 'custom';
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'bottom-center' | 'custom';
  size?: 'compact' | 'standard' | 'spacious';
  pulseStyle?: 'ping' | 'glow' | 'wave' | 'none';
  iconType?: 'phone' | 'mic' | 'waveform' | 'sparkle' | 'bot';
  primaryColor?: string;         // Hex code e.g. #4f46e5
  gradientEnd?: string;          // Hex code e.g. #7c3aed
  activeColor?: string;          // Hex code when speaking e.g. #ef4444
  textColor?: string;            // Text color e.g. #ffffff
  borderRadius?: number;         // Border radius in px (e.g. 9999 for pill)
  bottomOffset?: number;         // Bottom screen margin in px
  sideOffset?: number;           // Left/Right screen margin in px
  zIndex?: number;               // CSS z-index priority
  idleLabel?: string;            // Custom text for idle state
  activeLabel?: string;          // Custom text for in-call state
  speakingLabel?: string;        // Custom text when agent is speaking
  tooltipText?: string;          // Greeting callout teaser bubble text
  tooltipEnabled?: boolean;      // Whether teaser tooltip is shown
  tooltipAutoShowDelay?: number; // Delay in ms before showing tooltip
  customCss?: string;            // 100% manual raw CSS overrides
}

export interface EmailTemplateConfig {
  mode?: 'visual' | 'custom_html';
  subject?: string;
  headerTitle?: string;
  headerSubtitle?: string;
  accentColor?: string;
  backgroundColor?: string;
  cardBackgroundColor?: string;
  textColor?: string;
  secondaryTextColor?: string;
  logoUrl?: string;
  showClickToCallButton?: boolean;
  showCallSummary?: boolean;
  showUrgencyBadge?: boolean;
  customFooterText?: string;
  customHtml?: string;
}

export interface LeadConfig {
  enabled: boolean;
  destinationEmail: string;
  ccEmails?: string[];
  triggerTopic: string;
  requiredFields?: string[];
  confirmationMessage?: string;
  webhookUrl?: string;
  emailTemplate?: EmailTemplateConfig;
}

/**
 * Core Voice Agent Site Configuration
 * Authoritative record for a client's voice assistant profile.
 */
export interface SiteConfig {
  id: string;                                                         // Unique slug ID (e.g. "apex-dental")
  name: string;                                                       // Internal display title
  businessName: string;                                               // Target business name
  agentName: string;                                                  // Virtual assistant's spoken name
  clientName?: string;                                                // Agency client company name
  clientTag?: string;                                                 // Agency category tag (e.g. "legal")
  customApiKey?: string;                                              // Optional Tier 1 Primary Gemini API key
  model?: string;                                                     // Tier 1 Primary Gemini Live model (e.g. "gemini-4-live")
  fallbackApiKey?: string;                                            // Optional Tier 2 Backup Gemini API key for this agent
  fallbackModel?: string;                                             // Optional Tier 2 Backup Gemini Live model for this agent
  purpose: string;                                                    // Plain-text business purpose summary
  systemInstructions: string;                                         // Model directive prompt sent to Gemini Live
  faq: string;                                                        // Business FAQ & knowledge base
  welcomeGreeting: string;                                            // Audible sentence spoken on call connect
  closingGreeting: string;                                            // Audible sentence spoken on hangup
  language: string;                                                   // Spoken language code (e.g. "en-US")
  voice: 'Kore' | 'Fenrir' | 'Puck' | 'Zephyr' | 'Charon';           // Prebuilt Gemini vocal persona
  maxCallDurationMinutes: number;                                     // Max continuous call duration limit
  silenceFollowupEnabled: boolean;                                    // Silence detection watchdog switch
  silenceTimeoutSeconds: number;                                      // Silence delay before prompter checks in
  silenceFollowupMode?: 'dynamic' | 'custom';                         // Dynamic conversational check-in vs static
  silenceClosingMessage?: string;                                     // 3rd strike parting message before hangup
  silenceFollowupPrompt: string;                                      // Prompt for custom silence check-in
  allowedOrigins: string[];                                           // CORS domains allowed to embed this agent
  rateLimitPerMinute: number;                                         // Rate limit of new calls per minute
  dailyCallCap?: number;                                              // Free-tier safety cap per UTC day (default 50)
  enabled: boolean;                                                   // Master switch (true = accepts live calls)
  preset: string;                                                     // Active DSP preset name (e.g. "Natural")
  dsp: DspSettings;                                                   // Audio DSP equalizers
  widgetConfig?: WidgetConfig;                                        // Widget customization settings
  leadConfig?: LeadConfig;                                            // Real-time Lead generation & email alert settings
  createdAt: string;                                                  // ISO creation timestamp
  updatedAt: string;                                                  // ISO last update timestamp
}

// Local filesystem fallback storage path
const DATA_DIR = path.join(process.cwd(), 'server', 'data');
const SITES_FILE = path.join(DATA_DIR, 'sites-config.json');

// In-Memory Cache for ultra-fast session lookup & quota conservation
let cachedSites: SiteConfig[] = [];
let isFirestoreSynced = false;
let lastSitesSyncAt = 0;

export const SITES_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function getLastSitesSyncAt(): number {
  return lastSitesSyncAt;
}

/**
 * Loads agent configurations from local JSON backup file.
 */
export function loadSitesFromFile(): SiteConfig[] {
  try {
    if (!fs.existsSync(SITES_FILE)) {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      return [];
    }
    const raw = fs.readFileSync(SITES_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.sites) ? parsed.sites : [];
  } catch (err) {
    console.error('[SiteModel] Failed to read sites-config.json:', err);
    return [];
  }
}

/**
 * Saves agent configurations to local JSON backup file.
 */
export function saveSitesToFile(sites: SiteConfig[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(SITES_FILE, JSON.stringify({ sites }, null, 2), 'utf-8');
  } catch (err) {
    console.error('[SiteModel] Failed to write backup sites-config.json:', err);
  }
}

/**
 * Retrieves all active agent configurations (cache-first).
 */
export function loadSites(): SiteConfig[] {
  if (cachedSites.length > 0) {
    return cachedSites;
  }
  return loadSitesFromFile();
}

/**
 * Finds a single site configuration by its unique ID.
 * Falls back to first available site if "default" is requested or site not found.
 */
export function getSiteById(id: string): SiteConfig | undefined {
  const sites = loadSites();
  if (!sites || sites.length === 0) return undefined;
  if (!id || id === 'default') {
    return sites.find((s) => s.id === 'default' || (s as any).siteId === 'default') || sites[0];
  }
  return (
    sites.find((s) => s.id === id || (s as any).siteId === id) ||
    sites.find((s) => s.id.toLowerCase() === id.toLowerCase()) ||
    sites[0]
  );
}

/**
 * Returns whether Firestore database sync succeeded.
 */
export function getIsFirestoreSynced(): boolean {
  return isFirestoreSynced;
}

/**
 * Updates the in-memory cache directly.
 */
export function setCachedSites(sites: SiteConfig[]): void {
  cachedSites = sites;
}

/**
 * Synchronizes local cache with Firestore on server startup.
 * Seeds DSP vocal presets and loads all registered voice agent profiles.
 */
export async function syncWithFirestore(): Promise<void> {
  try {
    // 1. Seed standard vocal DSP presets (Natural, Warm, StudioBroadcast, UltraCrisp) if empty
    await seedPresetsIfEmpty();

    // 2. Sync global settings & Resend email config from Firestore
    await syncGlobalSettingsWithFirestore();
    await syncResendWithFirestore();

    const sitesQuery = query(collection(db, 'sites'), limit(100));
    const snapshot = await getDocs(sitesQuery);

    // 3. Purge legacy demo documents & keep active agents in one pass (saves a second full read!)
    const legacyDemoIds = new Set(['default', 'sales-demo', 'apex-dental-receptionist']);
    const activeSites: SiteConfig[] = [];
    let hasDeletedDemos = false;

    for (const d of snapshot.docs) {
      if (legacyDemoIds.has(d.id)) {
        await deleteDoc(d.ref);
        hasDeletedDemos = true;
      } else {
        activeSites.push(d.data() as SiteConfig);
      }
    }

    if (hasDeletedDemos) {
      console.log('[SiteModel] Purged legacy preset demo agents from Firestore.');
    }

    cachedSites = activeSites;
    lastSitesSyncAt = Date.now();
    saveSitesToFile(cachedSites);
    isFirestoreSynced = true;
    console.log(`[SiteModel] Firestore synced with DB ${(firebaseConfig as any).firestoreDatabaseId}. Total client agents: ${cachedSites.length}`);
  } catch (err) {
    console.warn('[SiteModel] Firestore initial sync encountered an error; using local file store:', err);
    cachedSites = loadSitesFromFile();
  }
}

/**
 * Creates and persists a new client voice agent.
 */
export async function createSiteDoc(newSite: SiteConfig): Promise<void> {
  const sites = loadSites();
  sites.push(newSite);
  cachedSites = sites;
  saveSitesToFile(sites);

  try {
    await Promise.race([
      setDoc(doc(db, 'sites', newSite.id), newSite),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore write timeout')), 2500)),
    ]);
  } catch (err: any) {
    console.warn('[SiteModel] Note on Firestore write (persisted to local cache):', err?.message || err);
  }
}

/**
 * Updates an existing voice agent profile across cache, file, and Firestore.
 */
export async function updateSiteDoc(updatedSite: SiteConfig): Promise<void> {
  const sites = loadSites();
  const index = sites.findIndex((s) => s.id === updatedSite.id);
  if (index !== -1) {
    sites[index] = updatedSite;
    cachedSites = sites;
    saveSitesToFile(sites);
  }

  try {
    await Promise.race([
      setDoc(doc(db, 'sites', updatedSite.id), updatedSite),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore write timeout')), 2500)),
    ]);
  } catch (err: any) {
    console.warn('[SiteModel] Note on Firestore update (persisted to local cache):', err?.message || err);
  }
}

/**
 * Deletes a voice agent profile across cache, file, and Firestore.
 */
export async function deleteSiteDoc(siteId: string): Promise<SiteConfig | null> {
  const sites = loadSites();
  const index = sites.findIndex((s) => s.id === siteId);
  if (index === -1) {
    return null;
  }

  const [deletedSite] = sites.splice(index, 1);
  cachedSites = sites;
  saveSitesToFile(sites);

  try {
    await Promise.race([
      deleteDoc(doc(db, 'sites', siteId)),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore delete timeout')), 2500)),
    ]);
  } catch (err: any) {
    console.warn('[SiteModel] Note on Firestore delete (removed from local cache):', err?.message || err);
  }

  return deletedSite;
}

/**
 * Clones an existing agent's configuration for rapid client onboarding.
 */
export async function cloneSiteDoc(
  sourceSiteId: string,
  overrides: { id?: string; name?: string; clientName?: string; clientTag?: string }
): Promise<SiteConfig | null> {
  const sourceSite = getSiteById(sourceSiteId);
  if (!sourceSite) {
    return null;
  }

  const newId = overrides.id || `${sourceSite.id}-copy-${Date.now().toString(36).slice(-4)}`;
  const newName = overrides.name || `${sourceSite.name} (Copy)`;

  const clonedSite: SiteConfig = {
    ...sourceSite,
    id: newId,
    name: newName,
    clientName: overrides.clientName || sourceSite.clientName || sourceSite.businessName,
    clientTag: overrides.clientTag || sourceSite.clientTag || 'general',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await createSiteDoc(clonedSite);
  return clonedSite;
}
