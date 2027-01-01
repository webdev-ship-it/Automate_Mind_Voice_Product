/**
 * ============================================================================
 * AutomateMind Voice Platform - AI Key & Fallback Logs Monitoring Console
 * ============================================================================
 *
 * Edge-to-edge monitoring view tracking every Gemini AI execution across
 * Live Voice calls, TTS previews, and key/model verification tests.
 * Backed by Firestore `aiLogs` (auto-capped at 200 entries) with one-click
 * inline-confirmed Delete All to keep free-tier DB storage minimal.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ScrollText,
} from 'lucide-react';
import { apiFetch } from '../config/api';
import { formatTierLabel, formatFeatureLabel } from '../constants/aiModels';

const STATUS_META = {
  success: { label: 'Primary OK', textClass: 'text-emerald-400' },
  fallback_success: { label: 'Fallback Recovered', textClass: 'text-amber-400' },
  failed: { label: 'All Failed', textClass: 'text-rose-400' },
};

export default function AiLogsPage({ onOpenGlobalSettings }) {
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    cap: 200,
    primaryCount: 0,
    fallbackCount: 0,
    failedCount: 0,
    primaryRate: 100,
    source: 'firestore',
    lastSyncAt: null,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState('all'); // all | primary | agent_backup | global | failed
  const [featureFilter, setFeatureFilter] = useState('all'); // all | live_voice | tts_preview | key_test | helper
  const [confirmingDeleteAll, setConfirmingDeleteAll] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [feedback, setFeedback] = useState(null); // { ok: boolean, text: string } | null
  const [selectedLog, setSelectedLog] = useState(null);

  const loadLogs = async (forceRefresh = false) => {
    if (forceRefresh) setIsRefreshing(true);
    else setIsLoading(true);
    try {
      const res = await apiFetch(forceRefresh ? '/api/ai-logs?refresh=true' : '/api/ai-logs');
      if (res.ok) {
        const data = await res.json();
        setLogs(Array.isArray(data.logs) ? data.logs : []);
        if (data.summary) setSummary(data.summary);
      } else {
        setFeedback({ ok: false, text: 'Could not load AI monitoring logs.' });
      }
    } catch (err) {
      setFeedback({ ok: false, text: err?.message || 'Network error loading AI logs.' });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadLogs(false);
  }, []);

  const handleDeleteAll = async () => {
    setIsDeletingAll(true);
    setConfirmingDeleteAll(false);
    setFeedback(null);
    try {
      const res = await apiFetch('/api/ai-logs', { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setLogs([]);
        setSelectedLog(null);
        setSummary((prev) => ({
          ...prev,
          total: 0,
          primaryCount: 0,
          fallbackCount: 0,
          failedCount: 0,
          primaryRate: 100,
        }));
        setFeedback({
          ok: true,
          text: data.message || 'Deleted all AI logs from Firestore and local cache.',
        });
      } else {
        setFeedback({ ok: false, text: data.error || 'Failed to delete AI logs.' });
      }
    } catch (err) {
      setFeedback({ ok: false, text: err?.message || 'Network error deleting AI logs.' });
    } finally {
      setIsDeletingAll(false);
      setTimeout(() => setFeedback(null), 5000);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (featureFilter !== 'all' && entry.feature !== featureFilter) return false;

      if (tierFilter === 'primary' && entry.finalTier !== 'primary') return false;
      if (tierFilter === 'agent_backup' && entry.finalTier !== 'agent_backup') return false;
      if (
        tierFilter === 'global' &&
        entry.finalTier !== 'global_override' &&
        entry.finalTier !== 'global_env'
      ) {
        return false;
      }
      if (tierFilter === 'failed' && entry.status !== 'failed') return false;

      if (q) {
        const hay = [
          entry.agentName,
          entry.siteId,
          entry.finalModel,
          entry.maskedKeyUsed,
          entry.feature,
          ...(Array.isArray(entry.attempts)
            ? entry.attempts.map((a) => `${a.model} ${a.errorCategory || ''} ${a.shortError || ''}`)
            : []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, searchQuery, tierFilter, featureFilter]);

  const storagePct = Math.min(100, Math.round((summary.total / (summary.cap || 200)) * 100));

  const formatTime = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
  };

  return (
    <div className="w-full pb-8 space-y-4">
      {/* Page Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Monitoring</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-300">
              {summary.total} / {summary.cap} entries
            </span>
            <span aria-hidden="true">·</span>
            <span>Auto-prunes oldest over {summary.cap}</span>
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            AI Keys & Fallback Logs
          </h1>
          <p className="text-xs text-slate-400">
            Track which API key tier and model handled each live voice call, TTS preview, or verification test. Raw API keys are never logged.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenGlobalSettings && (
            <button
              type="button"
              onClick={onOpenGlobalSettings}
              className="px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Global Fallback Settings
            </button>
          )}

          <button
            type="button"
            onClick={() => loadLogs(true)}
            disabled={isRefreshing || isLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-indigo-400' : ''}`} />
            Refresh
          </button>

          {confirmingDeleteAll ? (
            <div className="flex items-center gap-2 px-2.5 py-1.5 bg-rose-950/50 border border-rose-800/80 rounded-lg">
              <span className="text-[11px] font-medium text-rose-200 whitespace-nowrap">
                Delete all {summary.total} logs?
              </span>
              <button
                type="button"
                onClick={handleDeleteAll}
                disabled={isDeletingAll}
                className="px-2.5 py-1 text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-md cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {isDeletingAll ? 'Deleting...' : 'Confirm Delete All'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDeleteAll(false)}
                className="px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingDeleteAll(true)}
              disabled={summary.total === 0 || isDeletingAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-300 bg-rose-950/40 hover:bg-rose-950/70 border border-rose-800/60 rounded-lg transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete All
            </button>
          )}
        </div>
      </div>

      {/* Inline Feedback */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedback.ok
              ? 'bg-emerald-950/40 border-emerald-800/70 text-emerald-300'
              : 'bg-rose-950/40 border-rose-800/70 text-rose-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline hover:no-underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Flat Single-Elevation Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
          <div className="text-xs text-slate-400">Stored Log Capacity</div>
          <div className="text-2xl font-bold text-white font-mono tabular-nums">
            {summary.total}
            <span className="text-sm font-normal text-slate-500"> / {summary.cap}</span>
          </div>
          <div className="h-1.5 w-full bg-slate-950 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${
                storagePct >= 90 ? 'bg-amber-500' : 'bg-indigo-500'
              }`}
              style={{ width: `${storagePct}%` }}
            />
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Fallback Recoveries</div>
          <div className="text-2xl font-bold text-amber-400 font-mono tabular-nums">
            {summary.fallbackCount}
          </div>
          <div className="text-[11px] text-slate-500">Switched to Backup or Global tier</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Failed All Tiers</div>
          <div className="text-2xl font-bold text-rose-400 font-mono tabular-nums">
            {summary.failedCount}
          </div>
          <div className="text-[11px] text-slate-500">Check key quotas or model IDs</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="text-xs text-slate-400">Success Rate</div>
          <div className="text-2xl font-bold text-emerald-400 font-mono tabular-nums">
            {summary.primaryRate}%
          </div>
          <div className="text-[11px] text-slate-500">
            Source: {summary.source === 'firestore' ? 'Firestore' : 'Local cache'}
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search agent, model, masked key, or error..."
            className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={featureFilter}
            onChange={(e) => setFeatureFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="all" className="bg-slate-900">All Features</option>
            <option value="live_voice" className="bg-slate-900">Live Voice</option>
            <option value="tts_preview" className="bg-slate-900">TTS Preview</option>
            <option value="key_test" className="bg-slate-900">Key Test</option>
            <option value="helper" className="bg-slate-900">Helper</option>
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
            {[
              { id: 'all', label: 'All' },
              { id: 'primary', label: 'Primary' },
              { id: 'agent_backup', label: 'Backup' },
              { id: 'global', label: 'Global' },
              { id: 'failed', label: 'Errors' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTierFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  tierFilter === tab.id
                    ? 'bg-indigo-600 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* High-Density Data Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="divide-y divide-slate-800/70">
            {[...Array(5)].map((_, idx) => (
              <div key={idx} className="h-11 px-4 flex items-center gap-4 animate-pulse">
                <div className="h-3 w-32 bg-slate-800 rounded" />
                <div className="h-3 w-20 bg-slate-800 rounded" />
                <div className="h-3 w-36 bg-slate-800 rounded flex-1" />
                <div className="h-3 w-24 bg-slate-800 rounded" />
                <div className="h-3 w-16 bg-slate-800 rounded" />
              </div>
            ))}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="py-16 px-4 text-center space-y-3">
            <ScrollText className="w-10 h-10 text-slate-600 mx-auto" />
            <div className="text-sm font-semibold text-white">
              {logs.length === 0 ? 'No AI events logged yet' : 'No logs match your current filters'}
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {logs.length === 0
                ? 'Start a live voice call, play a voice preview, or click Test Primary/Backup on an agent to monitor key usage and automatic fallbacks here.'
                : 'Clear your search query or reset the tier and feature filters to see all stored entries.'}
            </p>
            {logs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setTierFilter('all');
                  setFeatureFilter('all');
                }}
                className="px-3.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/70 border-b border-slate-800 text-[11px] text-slate-400 font-medium">
                <tr>
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Feature</th>
                  <th className="py-2.5 px-4">Agent</th>
                  <th className="py-2.5 px-4">Tier Used</th>
                  <th className="py-2.5 px-4">Model</th>
                  <th className="py-2.5 px-4">Key (Masked)</th>
                  <th className="py-2.5 px-4">Outcome</th>
                  <th className="py-2.5 px-4 text-right">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredLogs.map((entry) => {
                  const status = STATUS_META[entry.status] || { label: entry.status, textClass: 'text-slate-300' };
                  const attemptCount = Array.isArray(entry.attempts) ? entry.attempts.length : 1;
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => setSelectedLog(entry)}
                      className="h-10 hover:bg-slate-800/50 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                        {formatTime(entry.timestamp)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-200 whitespace-nowrap">
                        {formatFeatureLabel(entry.feature)}
                      </td>
                      <td className="py-2.5 px-4 text-white font-medium max-w-[200px] truncate">
                        {entry.agentName || 'Global System'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-300 whitespace-nowrap">
                        {formatTierLabel(entry.finalTier)}
                        {attemptCount > 1 && (
                          <span className="text-slate-500 font-mono text-[11px] ml-1.5">
                            · {attemptCount} tries
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-indigo-300 whitespace-nowrap">
                        {entry.finalModel || '—'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {entry.maskedKeyUsed || 'none'}
                      </td>
                      <td className={`py-2.5 px-4 font-medium whitespace-nowrap ${status.textClass}`}>
                        {status.label}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                        {entry.latencyMs}ms
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Attempt Chain Detail Modal */}
      {selectedLog && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white">
                  AI Execution Detail · {formatFeatureLabel(selectedLog.feature)}
                </h2>
                <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                  {formatTime(selectedLog.timestamp)} · {selectedLog.latencyMs}ms · {selectedLog.agentName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Close detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 border-b border-slate-800 pb-3">
                <span>
                  Outcome:{' '}
                  <strong className={STATUS_META[selectedLog.status]?.textClass || 'text-white'}>
                    {STATUS_META[selectedLog.status]?.label || selectedLog.status}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>
                  Final Tier: <strong className="text-white">{formatTierLabel(selectedLog.finalTier)}</strong>
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>
                  Key: <span className="font-mono text-indigo-300">{selectedLog.maskedKeyUsed || 'none'}</span>
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-300">
                  Fallback Attempt Chain ({selectedLog.attempts?.length || 0})
                </div>
                {(selectedLog.attempts || []).map((att, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-slate-950 border border-slate-800 rounded-lg space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                        <span className="font-mono text-slate-500">{idx + 1}.</span>
                        {formatTierLabel(att.tier)}
                        {idx < (selectedLog.attempts?.length || 0) - 1 && (
                          <ArrowRight className="w-3 h-3 text-slate-600" />
                        )}
                      </span>
                      <span className={att.ok ? 'text-emerald-400 font-medium' : 'text-rose-400 font-medium'}>
                        {att.ok ? 'Succeeded' : `Failed (${att.errorCategory || 'error'})`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 text-[11px] font-mono text-slate-400">
                      <span>Model: {att.model || '—'}</span>
                      <span>·</span>
                      <span>Key: {att.maskedKey || 'none'}</span>
                    </div>
                    {att.shortError && (
                      <p className="text-[11px] text-rose-300/90 font-mono break-words pt-1 border-t border-slate-800/80">
                        {att.shortError}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
