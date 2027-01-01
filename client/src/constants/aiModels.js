/**
 * Shared free-tier Gemini model presets and tier display labels.
 * Deprecated legacy models and paid-only defaults are excluded from presets,
 * while users can still enter any custom model ID via the Custom input mode.
 */

export const LIVE_MODEL_PRESETS = [
  { id: 'gemini-4-live', label: 'gemini-4-live (Recommended · Native Audio)' },
  { id: 'gemini-3.8-live', label: 'gemini-3.8-live (Compatibility Audio)' },
];

export const TTS_MODEL_PRESETS = [
  { id: 'gemini-3.8-flash-lite-tts', label: 'gemini-3.8-flash-lite-tts (Recommended · Fast)' },
  { id: 'gemini-3.8-flash-tts', label: 'gemini-3.8-flash-tts (Expressive Voice)' },
];

export const TEXT_MODEL_PRESETS = [
  { id: 'gemini-helium', label: 'gemini-helium (Recommended · Fast/Free)' },
  { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (Ultra-Light)' },
];

export function formatTierLabel(tier) {
  switch (tier) {
    case 'primary':
      return 'Primary (Tier 1)';
    case 'agent_backup':
      return 'Agent Backup (Tier 2)';
    case 'global_override':
      return 'Global Override (Tier 3)';
    case 'global_env':
      return 'Global .env (Tier 3)';
    default:
      return 'None';
  }
}

export function formatFeatureLabel(feature) {
  switch (feature) {
    case 'live_voice':
      return 'Live Voice';
    case 'tts_preview':
      return 'TTS Preview';
    case 'key_test':
      return 'Key Test';
    case 'helper':
      return 'Helper';
    default:
      return feature || 'AI Call';
  }
}
