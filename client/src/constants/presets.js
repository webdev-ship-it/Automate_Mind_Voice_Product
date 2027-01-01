/**
 * ============================================================================
 * AutomateMind Voice Platform - DSP Audio Presets & Voice Personas
 * ============================================================================
 * 
 * Purpose:
 *   Contains constants and default profiles for:
 *     1. Official Google Gemini prebuilt voices (Kore, Fenrir, Puck, Zephyr, Charon).
 *     2. Vocal equalization DSP curve presets (Natural, Warm, Studio Broadcast, Ultra Crisp).
 *     3. Equalizer slider definitions and frequency bounds.
 *     4. Office ambience acoustic simulation settings.
 * 
 * Architecture Role: Audio Configuration & Presets (Constants Layer)
 */

export const FIXED_SAMPLE_SENTENCE = 'Hello! Welcome to AutomateMind. How can I help you today?';

/**
 * Prebuilt Voice Personas provided by Google Gemini Live
 */
export const GEMINI_VOICES = [
  {
    id: 'Kore',
    name: 'Kore',
    gender: 'Female',
    tone: 'Natural, Balanced, Calm & Professional',
    desc: 'Versatile corporate receptionist with clear diction and warm cadence.',
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    gender: 'Male',
    tone: 'Deep, Resonant, Authoritative & Reassuring',
    desc: 'Warm baritone with commanding clarity, ideal for legal and enterprise tech.',
  },
  {
    id: 'Puck',
    name: 'Puck',
    gender: 'Male',
    tone: 'Energetic, Friendly, Approachable & Bright',
    desc: 'Upbeat cadence well suited for retail, e-commerce, and appointment desks.',
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    gender: 'Female',
    tone: 'Airy, Crisp, Modern & Polite',
    desc: 'Gentle, soothing tone ideal for dental, medical, and hospitality concierge.',
  },
  {
    id: 'Charon',
    name: 'Charon',
    gender: 'Male',
    tone: 'Measured, Serious, Polished & Formal',
    desc: 'Distinguished formal voice for financial advising and customer care.',
  },
];

// Alias for backwards-compatibility across components
export const PRESET_VOICES = GEMINI_VOICES;

/**
 * Default Vocal DSP Presets
 * Each preset defines BiquadFilter frequency gains (0 to 100).
 */
export const VOCAL_PRESETS = {
  Natural: {
    id: 'natural',
    name: 'Natural',
    desc: 'Pure, transparent sound with flat studio response and zero coloration.',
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
      speakingSpeed: 100,
      officeAmbience: 18,
    },
  },
  Warm: {
    id: 'warm',
    name: 'Warm Podcast',
    desc: 'Rich low-end proximity effect with intimate chest resonance and smooth highs.',
    dsp: {
      bass: 72,
      lowMidWarmth: 68,
      vocalBody: 58,
      presence: 45,
      treble: 42,
      airiness: 38,
      resonance: 25,
      compression: 45,
      volume: 85,
      speakingSpeed: 100,
      officeAmbience: 18,
    },
  },
  StudioBroadcast: {
    id: 'studio-broadcast',
    name: 'Studio Broadcast',
    desc: 'Punchy radio presenter profile with boosted vocal body, compression, and presence.',
    dsp: {
      bass: 65,
      lowMidWarmth: 58,
      vocalBody: 74,
      presence: 70,
      treble: 62,
      airiness: 55,
      resonance: 30,
      compression: 55,
      volume: 88,
      speakingSpeed: 100,
      officeAmbience: 18,
    },
  },
  UltraCrisp: {
    id: 'ultra-crisp',
    name: 'Ultra Crisp',
    desc: 'Cut-through articulation with bright high-shelf boost for high-noise phone lines.',
    dsp: {
      bass: 35,
      lowMidWarmth: 40,
      vocalBody: 55,
      presence: 78,
      treble: 82,
      airiness: 85,
      resonance: 20,
      compression: 40,
      volume: 82,
      speakingSpeed: 100,
      officeAmbience: 18,
    },
  },
};

/**
 * Audio Equalizer Slider Definitions
 * Maps friendly UI slider names to exact Web Audio API frequency bands.
 */
export const SLIDER_DEFINITIONS = [
  {
    key: 'bass',
    label: 'Low-End Bass (80 - 150 Hz)',
    desc: 'Sub-chest weight and low-frequency fullness.',
    min: 0,
    max: 100,
    unit: '%',
  },
  {
    key: 'lowMidWarmth',
    label: 'Low-Mid Warmth (300 - 500 Hz)',
    desc: 'Fundamental vocal warmth and proximity warmth.',
    min: 0,
    max: 100,
    unit: '%',
  },
  {
    key: 'vocalBody',
    label: 'Vocal Body & Core (800 - 1200 Hz)',
    desc: 'Intelligibility and human speech body presence.',
    min: 0,
    max: 100,
    unit: '%',
  },
  {
    key: 'presence',
    label: 'Presence & Diction (2.5 - 4 kHz)',
    desc: 'Consonant clarity, vocal bite, and crispness.',
    min: 0,
    max: 100,
    unit: '%',
  },
  {
    key: 'treble',
    label: 'Treble & Brilliance (6 - 8 kHz)',
    desc: 'Upper harmonics and crystalline sparkle.',
    min: 0,
    max: 100,
    unit: '%',
  },
  {
    key: 'airiness',
    label: 'Airiness (12 - 16 kHz)',
    desc: 'Breath, silky top-end shimmer, and studio polish.',
    min: 0,
    max: 100,
    unit: '%',
  },
  {
    key: 'compression',
    label: 'Dynamic Range Compression',
    desc: 'Evens out loud vs soft syllables for steady telephone loudness.',
    freq: 'Dynamics Leveler',
    min: 0,
    max: 100,
    unit: '%',
  },
  {
    key: 'speakingSpeed',
    label: 'Speaking Cadence & Speed',
    desc: 'Audio playback speed multiplier for speech fluidity.',
    freq: '0.75x - 1.25x Tempo',
    min: 75,
    max: 125,
    step: 5,
    unit: 'x',
  },
  {
    key: 'officeAmbience',
    label: 'Office Background Ambience Volume',
    desc: 'Authentic office atmosphere with subtle typing, distant speech, and natural room tone.',
    freq: 'Authentic Loop (96s)',
    min: 0,
    max: 100,
    defaultVal: 18,
    unit: '%',
  },
  {
    key: 'volume',
    label: 'Master Studio Gain',
    desc: 'Authoritative overall output volume level.',
    freq: 'Master Output',
    min: 0,
    max: 100,
    unit: '%',
  },
];

export const DEFAULT_AMBIENCE_SETTINGS = {
  officeAmbience: 18,
  ambienceEnabled: true,
  ambiencePreset: 'real-office',
  audioUrl: '/assets/aistudio/office_background_noise_b58532d6.mp3',
};
