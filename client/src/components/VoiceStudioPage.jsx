/**
 * ============================================================================
 * AutomateMind Voice Studio - Audio Equalization & DSP Tuning Page
 * ============================================================================
 * 
 * Purpose:
 *   Interactive mixing desk allowing agency users to customize the audible tone
 *   of Gemini Live voices:
 *     1. Prebuilt Voice Personas: Kore, Fenrir, Puck, Zephyr, Charon.
 *     2. Studio Vocal EQ Curves: Low-end bass, warmth, vocal body, presence, and airiness.
 *     3. Office Background Ambience: Authentic multi-layered office noise mixing.
 *     4. Real-Time Web Audio Auditioning: Instant A/B testing of dry vs processed speech.
 * 
 * Architecture Role: Audio Studio & Equalizer View (Component)
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Volume2,
  Sliders,
  Play,
  Square,
  Save,
  RotateCcw,
  PhoneCall,
  CheckCircle2,
  AlertCircle,
  Activity,
  Layers,
  Info,
  ChevronDown,
  Headphones,
  Sparkles
} from 'lucide-react';
import {
  GEMINI_VOICES,
  VOCAL_PRESETS,
  SLIDER_DEFINITIONS,
  DEFAULT_AMBIENCE_SETTINGS,
  FIXED_SAMPLE_SENTENCE
} from '../constants/presets';
import { samplePlayer, realOfficeAmbience } from '../services/voiceEngine';
import { apiFetch } from '../config/api';

// Lightweight module-level preview cache (conserves Gemini TTS free-tier quota across tab switches)
const browserPreviewCache = new Map();
const MAX_BROWSER_PREVIEW_CACHE = 12;

export default function VoiceStudioPage({
  site,
  onSave,
  onOpenTestModal,
  isSaving,
  saveStatus,
}) {
  // Separate states: saved configuration vs unsaved draft vs active playback state
  const [selectedVoice, setSelectedVoice] = useState(site.voice || 'Kore');
  const [activePreset, setActivePreset] = useState(site.preset || 'Natural');
  const [dspSliders, setDspSliders] = useState({ ...(site.dsp || VOCAL_PRESETS.Natural.dsp) });

  const [playbackState, setPlaybackState] = useState('idle'); // idle | original | preset | custom
  const [cachedAudioBase64, setCachedAudioBase64] = useState(null);
  const [lastPreviewCached, setLastPreviewCached] = useState(false);
  const [isFetchingSample, setIsFetchingSample] = useState(false);
  const [sampleError, setSampleError] = useState(null);
  const [isAuditioningOfficeAmbience, setIsAuditioningOfficeAmbience] = useState(false);

  // Subscribe to real office ambience playback state
  useEffect(() => {
    if (realOfficeAmbience && typeof realOfficeAmbience.subscribe === 'function') {
      return realOfficeAmbience.subscribe((isPlaying) => {
        setIsAuditioningOfficeAmbience(isPlaying);
      });
    }
  }, []);

  // Check if draft differs from saved site settings
  const isDirty =
    selectedVoice !== site.voice ||
    activePreset !== site.preset ||
    JSON.stringify(dspSliders) !== JSON.stringify(site.dsp);

  useEffect(() => {
    setSelectedVoice(site.voice || 'Kore');
    setActivePreset(site.preset || 'Natural');
    setDspSliders({ ...(site.dsp || VOCAL_PRESETS.Natural.dsp) });
    setCachedAudioBase64(null); // invalidate cached audio if voice changed
  }, [site]);

  // Handle Vocal Preset selection
  const handleSelectPreset = (presetKey) => {
    setActivePreset(presetKey);
    if (presetKey !== 'Custom' && VOCAL_PRESETS[presetKey]) {
      setDspSliders({
        ...VOCAL_PRESETS[presetKey].dsp,
        officeAmbience: dspSliders.officeAmbience ?? 18,
        ambienceEnabled: dspSliders.ambienceEnabled ?? true,
        speakingSpeed: dspSliders.speakingSpeed ?? 100,
      });
    }
  };

  // Handle Vocal Slider adjustment (including officeAmbience volume)
  const handleSliderChange = (key, value) => {
    setActivePreset('Custom');
    const updated = {
      ...dspSliders,
      [key]: Number(value),
    };
    setDspSliders(updated);
    samplePlayer.getDspChain()?.updateParameters(updated);
    if (key === 'officeAmbience') {
      realOfficeAmbience.setVolume(Number(value));
    }
  };

  // Toggle Real Office Background Audition
  const handleToggleOfficeAmbience = () => {
    if (isAuditioningOfficeAmbience) {
      realOfficeAmbience.stop();
    } else {
      realOfficeAmbience.play(dspSliders.officeAmbience ?? 18);
    }
  };

  // Reset all to default (Natural preset & 20% real office background)
  const handleResetToDefault = () => {
    setSelectedVoice('Kore');
    setActivePreset('Natural');
    setDspSliders({ ...VOCAL_PRESETS.Natural.dsp });
    realOfficeAmbience.stop();
  };

  // Revert unsaved draft to last saved config
  const handleResetUnsaved = () => {
    setSelectedVoice(site.voice || 'Kore');
    setActivePreset(site.preset || 'Natural');
    setDspSliders({ ...(site.dsp || VOCAL_PRESETS.Natural.dsp) });
    samplePlayer.stop();
    realOfficeAmbience.stop();
    setPlaybackState('idle');
  };

  // Save Voice Configuration to Backend
  const handleSaveVoice = () => {
    onSave({
      voice: selectedVoice,
      preset: activePreset,
      dsp: {
        ...dspSliders,
      },
    });
  };

  // Fetch or generate sample sentence audio from backend (checks browser cache first)
  const fetchSampleAudio = async (voiceName) => {
    const cacheKey = `${voiceName}:${FIXED_SAMPLE_SENTENCE}`;
    if (browserPreviewCache.has(cacheKey)) {
      const hit = browserPreviewCache.get(cacheKey);
      setCachedAudioBase64(hit);
      setLastPreviewCached(true);
      return hit;
    }
    if (cachedAudioBase64 && selectedVoice === voiceName) {
      setLastPreviewCached(true);
      return cachedAudioBase64;
    }
    setIsFetchingSample(true);
    setSampleError(null);
    try {
      const res = await apiFetch('/api/preview/sample', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice: voiceName, text: FIXED_SAMPLE_SENTENCE, siteId: site?.id }),
      });
      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.details || errJson.error || 'Failed to fetch sample');
      }
      const data = await res.json();
      if (browserPreviewCache.size >= MAX_BROWSER_PREVIEW_CACHE) {
        const oldestKey = browserPreviewCache.keys().next().value;
        if (oldestKey) browserPreviewCache.delete(oldestKey);
      }
      browserPreviewCache.set(cacheKey, data.audioBase64);
      setCachedAudioBase64(data.audioBase64);
      setLastPreviewCached(Boolean(data.cached));
      return data.audioBase64;
    } catch (err) {
      console.error('Sample fetch error:', err);
      setSampleError(err.message);
      return null;
    } finally {
      setIsFetchingSample(false);
    }
  };

  // Play Original (bypasses DSP)
  const handlePlayOriginal = async () => {
    samplePlayer.stop();
    realOfficeAmbience.stop();
    const audio = await fetchSampleAudio(selectedVoice);
    if (!audio) return;
    setPlaybackState('original');
    await samplePlayer.playSample(audio, {
      bypassDsp: true,
      onEnded: () => setPlaybackState('idle'),
    });
  };

  // Play With Preset (uses selected preset DSP & office background)
  const handlePlayWithPreset = async () => {
    samplePlayer.stop();
    realOfficeAmbience.stop();
    const audio = await fetchSampleAudio(selectedVoice);
    if (!audio) return;
    const presetDsp = VOCAL_PRESETS[activePreset] ? VOCAL_PRESETS[activePreset].dsp : dspSliders;
    setPlaybackState('preset');
    await samplePlayer.playSample(audio, {
      bypassDsp: false,
      dspConfig: presetDsp,
      onEnded: () => setPlaybackState('idle'),
    });
  };

  // Preview Custom Voice (uses current sliders & real office background)
  const handlePreviewCustom = async () => {
    samplePlayer.stop();
    realOfficeAmbience.stop();
    const audio = await fetchSampleAudio(selectedVoice);
    if (!audio) return;
    setPlaybackState('custom');
    await samplePlayer.playSample(audio, {
      bypassDsp: false,
      dspConfig: dspSliders,
      onEnded: () => setPlaybackState('idle'),
    });
  };

  // Stop Playback
  const handleStopPlayback = () => {
    samplePlayer.stop();
    realOfficeAmbience.stop();
    setPlaybackState('idle');
  };

  // Compute simulated EQ curve for visualizer
  const renderEqPath = () => {
    const points = [];
    const width = 600;
    const height = 120;
    const midY = height / 2;

    const bassGain = (((dspSliders?.bass ?? 50) - 50) / 50) * 18;
    const lowMidGain = (((dspSliders?.lowMidWarmth ?? 50) - 50) / 50) * 14;
    const bodyGain = (((dspSliders?.vocalBody ?? 50) - 50) / 50) * 12;
    const presenceGain = (((dspSliders?.presence ?? 50) - 50) / 50) * 16;
    const trebleGain = (((dspSliders?.treble ?? 50) - 50) / 50) * 15;
    const airGain = (((dspSliders?.airiness ?? 50) - 50) / 50) * 16;

    for (let x = 0; x <= width; x += 10) {
      const norm = x / width; // 0 to 1 across 20Hz-20kHz log scale
      let db = 0;
      if (norm < 0.2) db += bassGain * (1 - norm / 0.2);
      if (norm >= 0.1 && norm <= 0.35) db += lowMidGain * Math.sin(((norm - 0.1) / 0.25) * Math.PI);
      if (norm >= 0.3 && norm <= 0.55) db += bodyGain * Math.sin(((norm - 0.3) / 0.25) * Math.PI);
      if (norm >= 0.5 && norm <= 0.75) db += presenceGain * Math.sin(((norm - 0.5) / 0.25) * Math.PI);
      if (norm >= 0.7) db += trebleGain * ((norm - 0.7) / 0.3);
      if (norm >= 0.85) db += airGain * ((norm - 0.85) / 0.15);

      const y = Math.max(10, Math.min(height - 10, midY - db * 1.8));
      points.push(`${x},${y}`);
    }
    return `M ${points.join(' L ')}`;
  };


  return (
    <div className="space-y-5 w-full pb-8">
      {/* Studio Header & Action Workflow */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-white tracking-tight">Voice Customization Studio</h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                isDirty
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                  : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isDirty ? 'bg-amber-400' : 'bg-emerald-400'}`}></span>
              {isDirty ? 'Unsaved Vocal Draft' : 'Saved to Firestore'}
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Tune acoustic textures with real Web Audio DSP filters, compare against original audio, and test live with Gemini.
          </p>
        </div>

        {/* Workflow Action Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleResetToDefault}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Default
          </button>

          <button
            type="button"
            onClick={handlePreviewCustom}
            disabled={isFetchingSample}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              playbackState === 'custom'
                ? 'bg-indigo-600 text-white border-indigo-500 ring-2 ring-indigo-400/30'
                : 'text-indigo-200 bg-indigo-950/70 hover:bg-indigo-900 border-indigo-700/60'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            {playbackState === 'custom' ? 'Playing Preview...' : 'Preview Voice'}
          </button>

          <button
            type="button"
            onClick={handleSaveVoice}
            disabled={!isDirty || isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:hover:bg-indigo-600 rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {isSaving ? 'Saving...' : 'Save Voice'}
          </button>

          <button
            type="button"
            onClick={() => onOpenTestModal({ ...site, voice: selectedVoice, preset: activePreset, dsp: dspSliders })}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg transition-colors cursor-pointer"
          >
            <PhoneCall className="w-3.5 h-3.5 text-emerald-400" />
            Test Live Agent
          </button>
        </div>
      </div>

      {/* Save Status Banner */}
      {saveStatus && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between text-sm border ${
            saveStatus.success || saveStatus.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {saveStatus.success || saveStatus.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            )}
            <span>{saveStatus.message || (saveStatus.error ? `Save failed: ${saveStatus.error}` : 'Voice parameters permanently saved to Firestore DB')}</span>
          </div>
          {isDirty && (
            <button
              type="button"
              onClick={handleResetUnsaved}
              className="text-xs font-semibold underline hover:opacity-80 cursor-pointer"
            >
              Revert to saved
            </button>
          )}
        </div>
      )}

      {/* Sample Generation Error */}
      {sampleError && (
        <div className="bg-amber-500/10 border border-amber-500/30 p-3 rounded-xl flex items-center gap-2 text-xs text-amber-300">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
          <span>{sampleError}</span>
        </div>
      )}

      {/* SECTION 1: VOICE SELECTION */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-indigo-400" />
            1. Select Gemini Base Voice
          </h2>
          <span className="text-xs font-mono text-slate-400">Current: {selectedVoice}</span>
        </div>
        <p className="text-xs text-slate-400">
          Select the core prebuilt Gemini Live vocal persona. DSP equalizers and compression polish this base timbre.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 pt-2">
          {GEMINI_VOICES.map((v) => {
            const isSelected = selectedVoice === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVoice(v.id)}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-indigo-600/15 border-indigo-500 shadow-sm ring-1 ring-indigo-500'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-950'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-semibold text-sm text-slate-100">{v.name}</span>
                    <span className="text-[10px] font-mono text-indigo-400 bg-indigo-950/80 px-1.5 py-0.5 rounded border border-indigo-800/60">
                      {v.gender}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed mb-2">{v.tone}</p>
                </div>
                <div className="text-[10px] text-slate-400 border-t border-slate-800/80 pt-2 line-clamp-2">
                  <span className="font-semibold text-slate-400">Best for:</span> {v.recommendedFor}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 2: AUDIO COMPARISON BAR */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Headphones className="w-4 h-4 text-indigo-400" />
              2. Real-Time Audio Comparison Bar
            </h2>
            <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
              <span>Fixed test sentence: <em className="text-slate-300 font-medium">"{FIXED_SAMPLE_SENTENCE}"</em></span>
              {lastPreviewCached && cachedAudioBase64 && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                  Cached
                </span>
              )}
            </p>
          </div>
          {playbackState !== 'idle' && (
            <button
              type="button"
              onClick={handleStopPlayback}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-300 bg-rose-950/60 border border-rose-800/60 rounded-lg hover:bg-rose-900 transition-colors self-start sm:self-auto cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              Stop Playback
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          {/* Button 1: Original */}
          <button
            type="button"
            onClick={handlePlayOriginal}
            disabled={isFetchingSample}
            className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
              playbackState === 'original'
                ? 'bg-indigo-600/20 border-indigo-500 shadow-md ring-1 ring-indigo-500'
                : 'bg-slate-950/70 border-slate-800 hover:border-slate-700 hover:bg-slate-950'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold text-xs text-slate-200 uppercase tracking-wider">Original Audio</span>
              <Play className={`w-4 h-4 ${playbackState === 'original' ? 'text-indigo-400 animate-pulse' : 'text-slate-500'}`} />
            </div>
            <p className="text-xs text-slate-400 leading-snug">
              Direct bypass of Web Audio EQ and compressor. Pure native voice output.
            </p>
          </button>

          {/* Button 2: With Preset */}
          <button
            type="button"
            onClick={handlePlayWithPreset}
            disabled={isFetchingSample}
            className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
              playbackState === 'preset'
                ? 'bg-indigo-600/20 border-indigo-500 shadow-md ring-1 ring-indigo-500'
                : 'bg-slate-950/70 border-slate-800 hover:border-slate-700 hover:bg-slate-950'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold text-xs text-slate-200 uppercase tracking-wider">
                Preset: {activePreset}
              </span>
              <Play className={`w-4 h-4 ${playbackState === 'preset' ? 'text-indigo-400 animate-pulse' : 'text-slate-500'}`} />
            </div>
            <p className="text-xs text-slate-400 leading-snug">
              Plays fixed sentence processed through the selected preset's curve.
            </p>
          </button>

          {/* Button 3: Custom Sliders */}
          <button
            type="button"
            onClick={handlePreviewCustom}
            disabled={isFetchingSample}
            className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
              playbackState === 'custom'
                ? 'bg-indigo-600/20 border-indigo-500 shadow-md ring-1 ring-indigo-500'
                : 'bg-slate-950/70 border-slate-800 hover:border-slate-700 hover:bg-slate-950'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold text-xs text-slate-200 uppercase tracking-wider">
                Custom Manual DSP
              </span>
              <Play className={`w-4 h-4 ${playbackState === 'custom' ? 'text-indigo-400 animate-pulse' : 'text-slate-500'}`} />
            </div>
            <p className="text-xs text-slate-400 leading-snug">
              Instant preview using your exact slider values + office ambience bed below.
            </p>
          </button>
        </div>
      </div>

      {/* SECTION 3: VOCAL TEXTURE PRESETS */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-400" />
            3. Vocal Texture Presets
          </h2>
          <span className="text-xs font-mono text-slate-400">10 Presets</span>
        </div>
        <p className="text-xs text-slate-400">
          Selecting a preset immediately populates the manual sliders below. Selecting Custom preserves your hand-tuned sliders.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
          {Object.entries(VOCAL_PRESETS).map(([key, item]) => {
            const isSelected = activePreset === key;
            return (
              <label
                key={key}
                onClick={() => handleSelectPreset(key)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'bg-indigo-600/20 border-indigo-500 ring-1 ring-indigo-500 shadow-sm'
                    : 'bg-slate-950/70 border-slate-800 hover:border-slate-700 hover:bg-slate-950'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-100">{item.name}</span>
                  <input
                    type="radio"
                    name="preset_radio"
                    checked={isSelected}
                    onChange={() => {}}
                    className="accent-indigo-500"
                  />
                </div>
                <p className="text-[11px] text-slate-400 leading-snug line-clamp-2">
                  {item.description}
                </p>
              </label>
            );
          })}
        </div>
      </div>

      {/* SECTION 4: REAL-TIME FREQUENCY RESPONSE CURVE VISUALIZER */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-400" />
            4. Composite DSP Equalization Curve
          </h2>
          <span className="text-xs text-slate-500 font-mono">20 Hz - 20 kHz Logarithmic Spectrum</span>
        </div>

        <div className="bg-slate-950 border border-slate-800/80 rounded-xl p-4 overflow-hidden">
          <svg viewBox="0 0 600 120" className="w-full h-28 stroke-indigo-400 fill-none">
            {/* Grid Lines */}
            <line x1="0" y1="60" x2="600" y2="60" stroke="#334155" strokeDasharray="3 3" strokeWidth="1" />
            <line x1="120" y1="0" x2="120" y2="120" stroke="#1e293b" strokeWidth="1" />
            <line x1="240" y1="0" x2="240" y2="120" stroke="#1e293b" strokeWidth="1" />
            <line x1="360" y1="0" x2="360" y2="120" stroke="#1e293b" strokeWidth="1" />
            <line x1="480" y1="0" x2="480" y2="120" stroke="#1e293b" strokeWidth="1" />

            {/* EQ Curve */}
            <path d={renderEqPath()} stroke="#6366f1" strokeWidth="2.5" fill="none" />
          </svg>
          <div className="flex justify-between text-[10px] font-mono text-slate-500 px-2 mt-2">
            <span>20 Hz (Bass)</span>
            <span>280 Hz (Warmth)</span>
            <span>650 Hz (Body)</span>
            <span>3.2 kHz (Presence)</span>
            <span>7.5 kHz (Treble)</span>
            <span>20 kHz (Air)</span>
          </div>
        </div>
      </div>

      {/* SECTION 5: MANUAL VOCAL ADJUSTMENT SLIDERS */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Sliders className="w-4 h-4 text-indigo-400" />
            5. Manual Vocal Adjustment (Web Audio DSP Parameters)
          </h2>
          <span className="text-xs text-slate-400 font-mono">
            Vocal Mode: {activePreset === 'Custom' ? 'Custom Tuning' : activePreset}
          </span>
        </div>
        <p className="text-xs text-slate-400">
          Adjusting any slider switches preset mode to Custom. All values map to bounded BiquadFilter gains and DynamicsCompressor thresholds to prevent distortion.
        </p>

        {/* 11 DSP Slider Grid Cards (Vocal Tuning, Office Background Audio & Speaking Speed) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-1">
          {SLIDER_DEFINITIONS.map((s) => {
            const isOfficeAmbience = s.key === 'officeAmbience';
            const isSpeakingSpeed = s.key === 'speakingSpeed';
            const value = dspSliders[s.key] ?? (isSpeakingSpeed ? 100 : isOfficeAmbience ? 18 : 50);
            const displayValue = isSpeakingSpeed
              ? `${(value / 100).toFixed(2).replace(/\.00$/, '.0').replace(/\.([1-9])0$/, '.$1')}x`
              : `${value}%`;
            return (
              <div
                key={s.key}
                className={`border rounded-xl p-4 space-y-3 transition-colors ${
                  isOfficeAmbience
                    ? 'bg-slate-950/90 border-indigo-500/60 ring-1 ring-indigo-500/30 shadow-md'
                    : isSpeakingSpeed
                    ? 'bg-slate-950/90 border-indigo-600/50 shadow-sm'
                    : 'bg-slate-950/70 border-slate-800/80'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-200 block">{s.label}</span>
                    <span className="text-[10px] font-mono text-indigo-400/90">{s.freq}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isOfficeAmbience && isAuditioningOfficeAmbience && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400 bg-emerald-950/80 px-1.5 py-0.5 rounded border border-emerald-800/60 animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                        LIVE
                      </span>
                    )}
                    <span className="text-xs font-mono font-bold text-indigo-300 bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-800/50">
                      {displayValue}
                    </span>
                  </div>
                </div>

                <input
                  type="range"
                  min={s.min ?? 0}
                  max={s.max ?? 100}
                  step={s.step ?? 1}
                  value={value}
                  onChange={(e) => handleSliderChange(s.key, e.target.value)}
                  className="w-full accent-indigo-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                />

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  {isOfficeAmbience ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleOfficeAmbience}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                          isAuditioningOfficeAmbience
                            ? 'bg-indigo-600 text-white shadow-sm ring-1 ring-indigo-400 animate-pulse'
                            : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800 hover:bg-slate-800'
                        }`}
                        title="Audition attached office background audio loop"
                      >
                        {isAuditioningOfficeAmbience ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>Stop Loop</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3" />
                            <span>Audition Loop</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSliderChange('officeAmbience', value > 0 ? 0 : 18)}
                        className="text-[10px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
                        title={value > 0 ? 'Mute background noise' : 'Unmute to 18%'}
                      >
                        {value > 0 ? 'Mute' : 'Unmute'}
                      </button>
                    </div>
                  ) : (
                    <span className="truncate pr-2">{s.desc}</span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      handleSliderChange(
                        s.key,
                        s.key === 'speakingSpeed'
                          ? 100
                          : s.key === 'volume'
                          ? 80
                          : s.key === 'resonance'
                          ? 20
                          : s.key === 'compression'
                          ? 30
                          : s.key === 'officeAmbience'
                          ? 18
                          : 50
                      )
                    }
                    className="text-[10px] text-slate-400 hover:text-slate-200 underline shrink-0 cursor-pointer"
                    title={isOfficeAmbience ? 'Reset to 18% (Subtle Realism default)' : 'Reset to default'}
                  >
                    Reset
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Audio Engineering Disclosure for Section 5 */}
        <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 flex items-start gap-3 mt-4 text-xs text-slate-400 leading-relaxed">
          <Info className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
          <div>
            <strong className="text-slate-200 block mb-1">Acoustic DSP Disclosure & Engineering Transparency:</strong>
            These controls drive actual browser Web Audio API DSP nodes (biquad peaking, low/high shelving filters, dynamic range compression, real office background audio mixing, and master gain). They effectively alter acoustic tone, warmth, background presence, and clarity in real time. Core vocal anatomy, accent, and physical pitch originate from the selected Gemini base voice model (Kore, Fenrir, Puck, Zephyr, Charon).
          </div>
        </div>
      </div>
    </div>
  );
}
