/**
 * ============================================================================
 * AutomateMind Voice Platform - DSP Preset Model & Audio Profiles
 * ============================================================================
 * 
 * Purpose:
 *   Defines the studio vocal presets and equalizer curves:
 *     - Natural: Flat, transparent curve preserving native vocal timbre.
 *     - Warm: Boosted low-mid warmth (~280Hz) with smooth high-frequency roll-off.
 *     - Studio Broadcast: Rich proximity bass and tight dynamics compression.
 *     - Ultra Crisp: Elevated presence (3kHz) and top air (10kHz) for noisy environments.
 * 
 * Persistence:
 *   Reads from Firestore collection `presets` with an automatic fallback to standard
 *   in-code profiles. Also seeds Firestore on server boot if empty.
 * 
 * Architecture Role: Data Model & Persistence (MVC Model Layer)
 */

import { collection, getDocs, doc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';

export interface PresetDsp {
  bass: number;
  lowMidWarmth: number;
  vocalBody: number;
  presence: number;
  treble: number;
  airiness: number;
  resonance: number;
  compression: number;
  volume: number;
  officeAmbience?: number;
  speakingSpeed?: number;
  ambienceEnabled?: boolean;
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  dsp: PresetDsp;
  createdAt?: string;
  updatedAt?: string;
}

export const standardPresets: Preset[] = [
  {
    id: 'Natural',
    name: 'Natural (Default)',
    description: 'Flat, transparent EQ curve preserving the pure native voice timbre.',
    dsp: {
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
      ambienceEnabled: true,
      speakingSpeed: 100,
    },
  },
  {
    id: 'Warm',
    name: 'Warm',
    description: 'Boosted low-mid warmth (~280Hz) and smooth top-end roll-off for a friendly, cozy tone.',
    dsp: {
      bass: 65,
      lowMidWarmth: 75,
      vocalBody: 60,
      presence: 45,
      treble: 40,
      airiness: 45,
      resonance: 25,
      compression: 40,
      volume: 85,
      officeAmbience: 20,
      ambienceEnabled: true,
      speakingSpeed: 100,
    },
  },
  {
    id: 'StudioBroadcast',
    name: 'Studio Broadcast',
    description: 'Radio broadcaster curve with rich proximity low-end and tight multi-band compression.',
    dsp: {
      bass: 80,
      lowMidWarmth: 70,
      vocalBody: 65,
      presence: 60,
      treble: 55,
      airiness: 50,
      resonance: 15,
      compression: 60,
      volume: 90,
      officeAmbience: 10,
      ambienceEnabled: true,
      speakingSpeed: 100,
    },
  },
  {
    id: 'UltraCrisp',
    name: 'Ultra Crisp / Clarity',
    description: 'Elevated presence (3kHz) and airy top-end (10kHz) for maximum speech intelligibility.',
    dsp: {
      bass: 35,
      lowMidWarmth: 40,
      vocalBody: 50,
      presence: 75,
      treble: 80,
      airiness: 70,
      resonance: 15,
      compression: 35,
      volume: 82,
      officeAmbience: 20,
      ambienceEnabled: true,
      speakingSpeed: 100,
    },
  },
];

/**
 * Fetches presets from Firestore, falling back to standard presets if unavailable.
 */
export async function fetchPresets(): Promise<Preset[]> {
  try {
    const snap = await getDocs(collection(db, 'presets'));
    if (!snap.empty) {
      return snap.docs.map((d) => d.data() as Preset);
    }
  } catch (err: any) {
    console.warn('Error fetching presets from Firestore:', err);
  }
  return standardPresets;
}

/**
 * Seeds standard presets into Firestore if collection is empty.
 */
export async function seedPresetsIfEmpty(): Promise<void> {
  try {
    const presetsCollection = collection(db, 'presets');
    const presetSnap = await getDocs(presetsCollection);
    if (presetSnap.empty) {
      for (const p of standardPresets) {
        await setDoc(doc(db, 'presets', p.id), {
          ...p,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    }
  } catch (err) {
    console.warn('Error seeding standard presets in Firestore:', err);
  }
}
