/**
 * ============================================================================
 * AutomateMind Voice Platform - Live Real-Time Call Modal
 * ============================================================================
 * 
 * Purpose:
 *   Interactive call testing console that allows administrators and agency developers
 *   to experience real-time conversational voice interaction with their customized
 *   Gemini Live agent directly inside the dashboard.
 * 
 * Subsystems Orchestrated:
 *   1. Ephemeral Session Token: Fetches token via POST `/api/sessions/token`.
 *   2. LiveCallSession: Initiates bidirectional Web Audio + WebSocket stream.
 *   3. Real-Time RMS Audio Visualizer: Dynamically animates animated voice bars.
 *   4. State Badge: Listening (mic active), Speaking (model streaming), Connecting.
 *   5. Call Controls: Mic Mute toggle, Volume adjust, End Call with telecom chime.
 * 
 * Architecture Role: Presentation Modal / Real-Time Voice Controller (Frontend)
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Sparkles,
  Wifi,
  Activity,
  AlertCircle,
  Radio,
  Sliders,
  X
} from 'lucide-react';
import { LiveCallSession } from '../services/liveCallSession';
import { playCallDropTone } from '../services/telecomAudio';
import { realOfficeAmbience } from '../services/voiceEngine';
import { apiFetch } from '../config/api';

export default function LiveCallModal({ isOpen, onClose, siteConfig }) {
  // Call session states: 'idle' | 'requesting_microphone' | 'connecting' | 'listening' | 'speaking' | 'ending' | 'error'
  const [callState, setCallState] = useState('idle');
  const [durationSec, setDurationSec] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0); // 0 to 1 RMS level for visualizer
  const [errorMessage, setErrorMessage] = useState('');
  const [isMicPermissionError, setIsMicPermissionError] = useState(false);
  const [agentTranscript, setAgentTranscript] = useState('');
  const [capturedLead, setCapturedLead] = useState(null); // { lead, emailDispatched, recipientEmail }
  const [activeCallMeta, setActiveCallMeta] = useState(null); // { model, activeTier, fallbackUsed, fallbackWarning }
  const [silenceCheckin, setSilenceCheckin] = useState(null); // { strike, timestamp }

  // Refs for tracking active session instance & timer interval
  const sessionRef = useRef(null);
  const timerRef = useRef(null);

  const siteId = siteConfig?.id || siteConfig?.siteId || 'default';
  const siteName = siteConfig?.name || siteConfig?.siteName || siteConfig?.businessName || 'Voice Agent';
  const voiceName = siteConfig?.voice || siteConfig?.voiceSettings?.voiceName || 'Puck';

  /**
   * Automatically initiates session when modal opens
   */
  useEffect(() => {
    if (!isOpen) {
      handleEndCall();
      return;
    }

    // Reset state on open
    setCallState('connecting');
    setDurationSec(0);
    setErrorMessage('');
    setIsMicPermissionError(false);
    setAgentTranscript('');
    setCapturedLead(null);
    setSilenceCheckin(null);

    let isCancelled = false;

    async function startSession() {
      try {
        // Step 1: Mint ephemeral 60m session token
        const tokenRes = await apiFetch('/api/sessions/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ siteId })
        });

        if (!tokenRes.ok) {
          const errData = await tokenRes.json().catch(() => ({}));
          if (tokenRes.status === 429 && errData.quotaExceeded) {
            throw new Error(errData.error || 'Daily free-tier call cap reached. Try again after UTC midnight.');
          }
          throw new Error(errData.error || `Failed to mint session token (HTTP ${tokenRes.status})`);
        }

        const data = await tokenRes.json();
        const token = data.token || data.sessionToken;
        if (!token) {
          throw new Error('No session token returned from server');
        }
        if (isCancelled) return;

        // Step 2: Initialize live call session
        const session = new LiveCallSession({
          siteId: data.siteConfig?.id || siteId,
          token: token,
          dsp: siteConfig?.dsp || siteConfig?.dspSettings,
          onStateChange: (state, meta) => {
            if (isCancelled) return;
            setCallState(state);
            if (state === 'idle') {
              onClose();
              return;
            }
            if (meta?.ready) {
              setActiveCallMeta({
                model: meta.model,
                activeTier: meta.activeTier,
                fallbackUsed: meta.fallbackUsed,
                fallbackWarning: meta.fallbackWarning,
              });
            }
            if (state === 'ending') {
              setAgentTranscript('Call concluding. Thank you for connecting!');
            } else if (meta?.isSilenceCheckin) {
              setSilenceCheckin({ strike: meta.strike || 1, timestamp: Date.now() });
              setAgentTranscript(`[Silence Follow-up (Strike ${meta.strike || 1}/3)] Checking in with you...`);
            } else if (state === 'speaking') {
              setAgentTranscript((prev) => prev || `Agent speaking with ${voiceName} vocal persona...`);
            }
          },
          onSilenceCheckin: (info) => {
            if (isCancelled) return;
            setSilenceCheckin({ strike: info.strike || 1, timestamp: Date.now() });
            setAgentTranscript(`[Silence Follow-up (Strike ${info.strike || 1}/3)] Checking in with you...`);
          },
          onVolumeChange: (vol) => {
            if (isCancelled) return;
            setAudioLevel(vol);
          },
          onLeadCaptured: (lead, meta) => {
            if (isCancelled) return;
            console.log('[LiveCallModal] Real-time lead capture received:', lead);
            setCapturedLead({ lead, ...meta });
          },
          onError: (err) => {
            if (isCancelled) return;
            console.error('Live call session error:', err);
            setErrorMessage(err.message || 'Voice connection failed');
            setCallState('error');
          }
        });

        sessionRef.current = session;
        await session.start();

        // Step 3: Start duration timer
        timerRef.current = setInterval(() => {
          setDurationSec((prev) => prev + 1);
        }, 1000);
      } catch (err) {
        if (isCancelled) return;
        console.error('Failed to initiate live call:', err);
        const isPerm = err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || String(err.message || '').toLowerCase().includes('permission');
        setIsMicPermissionError(isPerm);
        setErrorMessage(
          isPerm
            ? 'Microphone access is blocked by browser permissions.'
            : (err.message || 'Could not start call. Check microphone access.')
        );
        setCallState('error');
      }
    }

    startSession();

    return () => {
      isCancelled = true;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (sessionRef.current) {
        const session = sessionRef.current;
        sessionRef.current = null;
        if (typeof session.endCall === 'function') session.endCall();
        else if (typeof session.end === 'function') session.end();
      }
    };
  }, [isOpen, siteId]);

  /**
   * Safely terminates active call session, plays telecom drop tone, and returns to dashboard
   */
  const handleEndCall = () => {
    try {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (sessionRef.current) {
        const session = sessionRef.current;
        sessionRef.current = null;
        if (typeof session.endCall === 'function') {
          session.endCall();
        } else if (typeof session.end === 'function') {
          session.end();
        }
      }
      try {
        realOfficeAmbience.stop();
      } catch {}
      try {
        playCallDropTone();
      } catch {
        // AudioContext might already be closed
      }
    } catch (err) {
      console.warn('Live call teardown notice:', err);
    } finally {
      onClose();
    }
  };

  /**
   * Toggles microphone hardware mute state
   */
  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (sessionRef.current) {
      sessionRef.current.setMuted?.(nextMuted);
    }
  };

  /**
   * Formats duration in mm:ss format
   */
  const formatTimer = (totalSec) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in"
    >
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col p-6 space-y-6">
        {/* Top Info Bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-mono font-bold text-slate-300 tabular-nums">
              {formatTimer(durationSec)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold font-mono">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>{activeCallMeta?.model || siteConfig?.model || 'gemini-4-live'}</span>
            </div>
            <button
              type="button"
              onClick={handleEndCall}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Close & End Call"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Center Visualizer & Avatar */}
        <div className="flex flex-col items-center justify-center py-6 space-y-4">
          <div className="relative flex items-center justify-center">
            {/* Pulsing ring aura */}
            <div
              className={`absolute w-32 h-32 rounded-full transition-all duration-300 ${
                callState === 'speaking'
                  ? 'bg-indigo-500/30 scale-125 blur-xl animate-pulse'
                  : callState === 'listening'
                  ? 'bg-emerald-500/20 scale-110 blur-lg'
                  : 'bg-slate-800/40 blur-md'
              }`}
            />

            {/* Core Avatar Circle */}
            <div className="relative w-24 h-24 rounded-full bg-gradient-to-tr from-indigo-600 via-indigo-500 to-purple-500 flex items-center justify-center shadow-xl border border-white/20">
              <Sparkles className="w-10 h-10 text-white" />
            </div>
          </div>

          <div className="text-center space-y-1">
            <h3 className="text-base font-bold text-white">{siteName}</h3>
            <p className="text-xs text-slate-400">
              Voice: <span className="text-indigo-400 font-semibold">{voiceName}</span>
            </p>
          </div>

          {/* Dynamic Audio Waveform Bars */}
          <div className="flex items-center justify-center gap-1.5 h-10 w-full px-8">
            {[0.4, 0.7, 1.0, 0.8, 0.5, 0.9, 0.6, 0.3].map((heightMultiplier, idx) => {
              const baseHeight = callState === 'speaking' || callState === 'listening'
                ? Math.max(15, (audioLevel * 100 * heightMultiplier) + 20)
                : 6;
              return (
                <div
                  key={idx}
                  className={`w-1.5 rounded-full transition-all duration-100 ${
                    callState === 'speaking'
                      ? 'bg-indigo-400 shadow-sm shadow-indigo-400'
                      : callState === 'listening'
                      ? 'bg-emerald-400'
                      : 'bg-slate-700'
                  }`}
                  style={{ height: `${Math.min(baseHeight, 40)}px` }}
                />
              );
            })}
          </div>

          {/* State Description */}
          <div className="text-xs font-medium">
            {callState === 'requesting_microphone' && (
              <span className="text-amber-400">Requesting microphone access...</span>
            )}
            {callState === 'connecting' && (
              <span className="text-indigo-400">Connecting to Gemini Live WebSocket...</span>
            )}
            {callState === 'listening' && (
              <span className="text-emerald-400">Listening to you (Speak freely)...</span>
            )}
            {callState === 'speaking' && (
              <span className="text-indigo-300 flex items-center justify-center gap-1.5">
                {silenceCheckin && (Date.now() - silenceCheckin.timestamp < 10000) ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-semibold animate-pulse">
                    <span>⚡ Silence Follow-up (Strike {silenceCheckin.strike}/3)</span>
                  </span>
                ) : (
                  <span>Agent is speaking...</span>
                )}
              </span>
            )}
            {callState === 'ending' && (
              <span className="text-amber-400 animate-pulse">Call concluding...</span>
            )}
            {callState === 'error' && (
              <span className="text-rose-400">{errorMessage || 'Connection failed'}</span>
            )}
          </div>
        </div>

        {/* Microphone Permission Recovery Guide */}
        {callState === 'error' && isMicPermissionError && (
          <div className="p-3.5 bg-amber-500/10 border border-amber-500/25 rounded-2xl space-y-2 text-xs text-amber-200 animate-in fade-in">
            <div className="font-bold flex items-center gap-1.5 text-amber-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Microphone Access Blocked</span>
            </div>
            <p className="text-slate-300 text-[11px] leading-relaxed">
              To test real-time voice, click the <strong>lock / site settings</strong> icon in your browser address bar and enable <strong>Microphone</strong> access.
            </p>
            <button
              type="button"
              onClick={handleEndCall}
              className="w-full py-1.5 px-3 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 rounded-xl text-amber-200 font-semibold transition-colors cursor-pointer"
            >
              Close & Retry
            </button>
          </div>
        )}

        {/* Real-Time Lead Captured Alert Banner */}
        {capturedLead && (
          <div className="p-3.5 bg-emerald-950/60 border border-emerald-500/40 rounded-2xl text-xs text-emerald-200 animate-fadeIn space-y-1.5 shadow-lg shadow-emerald-950/50">
            <div className="flex items-center justify-between font-bold text-emerald-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                🎯 Lead Captured in Real Time!
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {capturedLead.deduplicated
                  ? 'Updated'
                  : capturedLead.emailDispatched
                  ? 'Alert Emailed'
                  : 'Recorded'}
              </span>
            </div>
            <div className="text-[11px] text-slate-200 font-medium truncate">
              Caller: <strong>{capturedLead.lead?.callerName || 'Prospective Client'}</strong>{' '}
              {capturedLead.lead?.callerPhone && `• ${capturedLead.lead.callerPhone}`}
            </div>
            <div className="text-[10px] text-emerald-300/80 truncate">
              {capturedLead.emailDispatched
                ? `Dispatched executive alert email to ${capturedLead.recipientEmail || 'client destination'}`
                : `Saved to Leads CRM (Configure Resend in Global Settings to dispatch email alerts)`}
            </div>
          </div>
        )}

        {/* Live Fallback Notice (when Primary failed & Backup/Global took over) */}
        {activeCallMeta?.fallbackUsed && (
          <div className="p-2.5 bg-amber-950/40 border border-amber-500/30 rounded-xl text-[11px] text-amber-200 flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span>
              {activeCallMeta.fallbackWarning ||
                `Connected using fallback tier (${activeCallMeta.activeTier}) · ${activeCallMeta.model}.`}
            </span>
          </div>
        )}

        {/* Live Transcript / Status Toast */}
        {agentTranscript && (
          <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl text-xs text-slate-300 italic text-center">
            "{agentTranscript}"
          </div>
        )}

        {/* Call Controls Footer */}
        <div className="flex items-center justify-center gap-4 pt-2">
          {/* Mute Mic Button */}
          <button
            type="button"
            onClick={handleToggleMute}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
              isMuted
                ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
            title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
          >
            {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* End Call / Hangup Button */}
          <button
            type="button"
            onClick={handleEndCall}
            className="flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-600/30 transition-all cursor-pointer"
          >
            <PhoneOff className="w-5 h-5" />
            <span>End Call</span>
          </button>
        </div>
      </div>
    </div>
  );
}
