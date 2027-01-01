/**
 * ============================================================================
 * AutomateMind Voice Platform - Inbound Leads CRM Inbox
 * ============================================================================
 * 
 * Purpose:
 *   Centralized CRM view for reviewing, filtering, exporting, and managing leads
 *   captured in real time by voice agents:
 *     1. Filter & Search: By agent, urgency, status (new, contacted, converted, archived).
 *     2. Lead Inspection Modal: Detailed view of caller transcript, timeline, and urgency.
 *     3. Manual Alert Resend: Re-dispatch email notifications on demand.
 *     4. CSV Export: Download structured lead data for external CRM import.
 * 
 * Architecture Role: Lead Management & CRM View (Component)
 */

import React, { useState, useEffect } from 'react';
import {
  Inbox,
  Search,
  Filter,
  Download,
  Phone,
  Mail,
  Flame,
  CheckCircle2,
  AlertCircle,
  Clock,
  Trash2,
  ExternalLink,
  ChevronRight,
  RefreshCw,
  Send,
  Eye,
  X,
  Building,
  UserCheck,
  ShieldCheck,
  Calendar,
  Layers
} from 'lucide-react';
import { fetchEmailDeliveryStatus } from '../services/firebase';
import { apiFetch } from '../config/api';

export default function LeadsInboxPage({ sites, onSelectSite, onNavigateToConfig }) {
  const [leads, setLeads] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAgentFilter, setSelectedAgentFilter] = useState('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('all'); // all | new | contacted | converted | archived
  const [activeLeadModal, setActiveLeadModal] = useState(null);
  const [emailStatus, setEmailStatus] = useState({
    configured: false,
    fromEmail: 'onboarding@resend.dev',
    fromName: 'AutomateMind Agency',
  });
  const [actionFeedback, setActionFeedback] = useState(null); // { message: string, error?: boolean }
  const [retryingLeadId, setRetryingLeadId] = useState(null);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);

  const loadLeads = async () => {
    setIsLoading(true);
    try {
      const res = await apiFetch('/api/leads');
      if (res.ok) {
        const data = await res.json();
        setLeads(Array.isArray(data.leads) ? data.leads : []);
      }
    } catch (err) {
      console.warn('Failed to load leads:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadEmailStatus = async () => {
    try {
      const status = await fetchEmailDeliveryStatus();
      setEmailStatus(status);
    } catch (e) {
      // ignore
    }
  };

  useEffect(() => {
    loadLeads();
    loadEmailStatus();

    const handleEmailStatusUpdated = () => {
      loadEmailStatus();
    };
    window.addEventListener('email-status-updated', handleEmailStatusUpdated);
    return () => window.removeEventListener('email-status-updated', handleEmailStatusUpdated);
  }, []);

  const handleOpenResendSettings = () => {
    window.dispatchEvent(new CustomEvent('open-global-settings', { detail: { tab: 'resend' } }));
  };

  const handleStatusChange = async (leadId, newStatus) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        const data = await res.json();
        setLeads((prev) => prev.map((l) => (l.id === leadId ? data.lead : l)));
        if (activeLeadModal && activeLeadModal.id === leadId) {
          setActiveLeadModal(data.lead);
        }
      }
    } catch (err) {
      console.error('Failed to update lead status:', err);
    }
  };

  const handleDeleteLead = async (leadId) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}`, { method: 'DELETE' });
      if (res.ok) {
        setLeads((prev) => prev.filter((l) => l.id !== leadId));
        if (activeLeadModal?.id === leadId) {
          setActiveLeadModal(null);
        }
        setActionFeedback({ message: 'Lead deleted.' });
        setTimeout(() => setActionFeedback(null), 3000);
      }
    } catch (err) {
      console.error('Failed to delete lead:', err);
    }
  };

  // Scope for Delete All: all leads when 'all' is selected, or only the selected agent's leads
  const agentScopedLeads =
    selectedAgentFilter === 'all'
      ? leads
      : leads.filter((l) => l.siteId === selectedAgentFilter);

  const selectedAgentObj =
    selectedAgentFilter === 'all'
      ? null
      : (sites || []).find((s) => s.id === selectedAgentFilter);

  const selectedAgentLabel = selectedAgentObj
    ? selectedAgentObj.name || selectedAgentObj.businessName || selectedAgentFilter
    : selectedAgentFilter;

  const handleConfirmDeleteAll = async () => {
    setIsDeletingAll(true);
    try {
      const qs =
        selectedAgentFilter === 'all'
          ? ''
          : `?siteId=${encodeURIComponent(selectedAgentFilter)}`;
      const res = await apiFetch(`/api/leads${qs}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete leads.');
      }

      if (selectedAgentFilter === 'all') {
        setLeads([]);
        setActiveLeadModal(null);
      } else {
        setLeads((prev) => prev.filter((l) => l.siteId !== selectedAgentFilter));
        if (activeLeadModal?.siteId === selectedAgentFilter) {
          setActiveLeadModal(null);
        }
      }

      setShowDeleteAllModal(false);
      setActionFeedback({
        message:
          data.message ||
          (selectedAgentFilter === 'all'
            ? 'All leads deleted successfully.'
            : `Deleted all leads for ${selectedAgentLabel}.`),
      });
    } catch (err) {
      setActionFeedback({ message: err?.message || 'Bulk delete failed.', error: true });
    } finally {
      setIsDeletingAll(false);
      setTimeout(() => setActionFeedback(null), 4000);
    }
  };

  const handleRetryEmail = async (leadId) => {
    setRetryingLeadId(leadId);
    try {
      const res = await apiFetch(`/api/leads/${leadId}/retry-email`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (data.lead) {
        setLeads((prev) => prev.map((l) => (l.id === leadId ? data.lead : l)));
        if (activeLeadModal?.id === leadId) {
          setActiveLeadModal(data.lead);
        }
      }
      if (res.ok && data.success) {
        setActionFeedback({ message: 'Lead alert email dispatched successfully via Resend.' });
      } else {
        setActionFeedback({ message: data.error || 'Email retry failed. Check Resend settings.', error: true });
      }
    } catch (err) {
      setActionFeedback({ message: err?.message || 'Network error while retrying email.', error: true });
    } finally {
      setRetryingLeadId(null);
      setTimeout(() => setActionFeedback(null), 4500);
    }
  };

  // Filtered Leads
  const filteredLeads = leads.filter((l) => {
    if (selectedAgentFilter !== 'all' && l.siteId !== selectedAgentFilter) return false;
    if (selectedStatusFilter !== 'all' && l.status !== selectedStatusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = (l.callerName || '').toLowerCase().includes(q);
      const matchPhone = (l.callerPhone || '').toLowerCase().includes(q);
      const matchEmail = (l.callerEmail || '').toLowerCase().includes(q);
      const matchTopic = (l.topic || '').toLowerCase().includes(q);
      const matchSummary = (l.summary || '').toLowerCase().includes(q);
      const matchBusiness = (l.businessName || '').toLowerCase().includes(q);
      if (!matchName && !matchPhone && !matchEmail && !matchTopic && !matchSummary && !matchBusiness) {
        return false;
      }
    }
    return true;
  });

  // Export to CSV helper
  const handleExportCSV = () => {
    if (filteredLeads.length === 0) {
      setActionFeedback({ message: 'No leads match the current filters to export.', error: true });
      setTimeout(() => setActionFeedback(null), 3500);
      return;
    }

    const headers = [
      'Lead ID',
      'Created Date',
      'Agent Name',
      'Business Name',
      'Caller Name',
      'Caller Phone',
      'Caller Email',
      'Topic',
      'Urgency',
      'Summary',
      'Key Notes',
      'CRM Status',
      'Email Sent To',
      'Email Status',
      'Email Attempts',
      'Dedupe Count',
      'Transcript Excerpt',
    ];

    const rows = filteredLeads.map((l) => {
      const transcriptText = Array.isArray(l.transcriptExcerpt)
        ? l.transcriptExcerpt.map((t) => `${t.role}: ${t.text}`).join(' | ')
        : '';
      return [
        `"${l.id}"`,
        `"${new Date(l.createdAt).toLocaleString()}"`,
        `"${l.agentName || ''}"`,
        `"${l.businessName || ''}"`,
        `"${(l.callerName || '').replace(/"/g, '""')}"`,
        `"${l.callerPhone || ''}"`,
        `"${l.callerEmail || ''}"`,
        `"${(l.topic || '').replace(/"/g, '""')}"`,
        `"${l.urgency || 'standard'}"`,
        `"${(l.summary || '').replace(/"/g, '""')}"`,
        `"${(l.keyNotes || '').replace(/"/g, '""')}"`,
        `"${l.status}"`,
        `"${l.emailSentTo || ''}"`,
        `"${l.emailStatus || ''}"`,
        `"${l.emailAttempts || 0}"`,
        `"${l.dedupeCount || 1}"`,
        `"${transcriptText.replace(/"/g, '""')}"`,
      ];
    });

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `leads-export-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // KPI Calculations
  const totalCount = leads.length;
  const newCount = leads.filter((l) => l.status === 'new').length;
  const convertedCount = leads.filter((l) => l.status === 'converted').length;
  const sentEmailsCount = leads.filter((l) => l.emailStatus === 'sent').length;

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Top Header & Overview */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl backdrop-blur-sm">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Inbox className="w-3.5 h-3.5" />
            Agency Leads CRM
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Inbound Voice Caller Leads
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl">
            Live caller inquiries captured in real time by voice agents. Instant click-to-call, lead status tracking, email notification audit trails, and 1-click CSV exporting.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadLeads}
            disabled={isLoading}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
            title="Refresh Leads Table"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-indigo-400' : ''}`} />
          </button>

          {onNavigateToConfig && (
            <button
              type="button"
              onClick={onNavigateToConfig}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-all cursor-pointer shadow-sm"
            >
              <Layers className="w-4 h-4 text-indigo-400" />
              Lead Rules
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-all cursor-pointer shadow-sm"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            Export to CSV
          </button>

          <button
            type="button"
            onClick={() => setShowDeleteAllModal(true)}
            disabled={agentScopedLeads.length === 0 || isDeletingAll}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-rose-300 bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800/80 transition-all cursor-pointer shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
            title={
              selectedAgentFilter === 'all'
                ? 'Delete all leads across all agents'
                : `Delete all leads for ${selectedAgentLabel}`
            }
          >
            <Trash2 className="w-4 h-4 text-rose-400" />
            <span className="tabular-nums">
              {selectedAgentFilter === 'all'
                ? `Delete All (${agentScopedLeads.length})`
                : `Delete Agent (${agentScopedLeads.length})`}
            </span>
          </button>

          {/* Quick Agency Resend Delivery status / configure */}
          <button
            type="button"
            onClick={handleOpenResendSettings}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              emailStatus.configured
                ? 'bg-slate-900 border border-emerald-500/30 text-emerald-300'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/20'
            }`}
            title="Resend Lead Alert Delivery Settings"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">
              {emailStatus.configured
                ? `Resend: ${emailStatus.fromEmail}`
                : 'Configure Resend Email'}
            </span>
          </button>
        </div>
      </div>

      {/* Action Toast Feedback */}
      {actionFeedback && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center gap-2 animate-fadeIn border ${
            actionFeedback.error
              ? 'bg-rose-950/40 border-rose-800 text-rose-300'
              : 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
          }`}
        >
          {actionFeedback.error ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{actionFeedback.message}</span>
        </div>
      )}

      {/* Metric KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl">
          <div className="text-xs text-slate-400 font-medium">Total Captured Leads</div>
          <div className="text-2xl font-bold text-white mt-1 tabular-nums">{totalCount}</div>
          <div className="text-[10px] text-slate-500 mt-1">Across all deployed client agents</div>
        </div>

        <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl relative overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="text-xs text-amber-400 font-medium">New / Uncontacted</div>
            {newCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
            )}
          </div>
          <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">{newCount}</div>
          <div className="text-[10px] text-slate-500 mt-1">Ready for client followup</div>
        </div>

        <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl">
          <div className="text-xs text-emerald-400 font-medium">Converted Clients</div>
          <div className="text-2xl font-bold text-emerald-300 mt-1 tabular-nums">{convertedCount}</div>
          <div className="text-[10px] text-slate-500 mt-1">Won deals & booked appointments</div>
        </div>

        <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl">
          <div className="text-xs text-indigo-400 font-medium">Email Alerts Dispatched</div>
          <div className="text-2xl font-bold text-indigo-300 mt-1 tabular-nums">{sentEmailsCount}</div>
          <div className="text-[10px] text-slate-500 mt-1">Sent 24/7 via Resend API</div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="p-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search leads by name, phone, email, topic, or business..."
            className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
          />
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Agent Filter */}
          <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-300">
            <Building className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={selectedAgentFilter}
              onChange={(e) => setSelectedAgentFilter(e.target.value)}
              className="bg-transparent border-none text-xs text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-slate-900 text-slate-100">All Client Agents</option>
              {sites?.map((s) => (
                <option key={s.id} value={s.id} className="bg-slate-900 text-slate-100">
                  {s.clientName || s.businessName}: {s.agentName}
                </option>
              ))}
            </select>
          </div>

          {/* Status Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl text-xs">
            {['all', 'new', 'contacted', 'converted', 'archived'].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setSelectedStatusFilter(status)}
                className={`px-3 py-1 rounded-lg capitalize font-medium transition-colors cursor-pointer text-xs ${
                  selectedStatusFilter === status
                    ? 'bg-indigo-600 text-white font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Leads Table */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        {isLoading ? (
          <div className="py-20 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-indigo-400" />
            Loading leads database...
          </div>
        ) : filteredLeads.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <Inbox className="w-12 h-12 text-slate-600 mx-auto" />
            <div className="text-sm font-bold text-white">No matching leads found</div>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {searchQuery || selectedStatusFilter !== 'all' || selectedAgentFilter !== 'all'
                ? 'Try adjusting your search criteria or filters.'
                : 'When callers discuss the qualification topics configured for your agents, their contact records will automatically appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] text-slate-400 uppercase bg-slate-950/80 border-b border-slate-800 font-mono">
                <tr>
                  <th className="py-3 px-4">Date / Time</th>
                  <th className="py-3 px-4">Caller Contact</th>
                  <th className="py-3 px-4">Inquiry / Topic</th>
                  <th className="py-3 px-4">Source Agent</th>
                  <th className="py-3 px-4">Email Alert</th>
                  <th className="py-3 px-4">CRM Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-sans">
                {filteredLeads.map((lead) => {
                  const urgencyStyle =
                    lead.urgency === 'high'
                      ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                      : lead.urgency === 'medium'
                      ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                      : 'bg-slate-800 text-slate-400 border-slate-700';

                  return (
                    <tr key={lead.id} className="hover:bg-slate-800/40 transition-colors group">
                      {/* Date / Time */}
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                        <div>{new Date(lead.createdAt).toLocaleDateString()}</div>
                        <div className="text-[10px] text-slate-500">
                          {new Date(lead.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>

                      {/* Caller Contact with Click-to-Call */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                          <span>{lead.callerName || 'Prospective Caller'}</span>
                          {lead.urgency === 'high' && (
                            <span title="High Urgency Lead">
                              <Flame className="w-3.5 h-3.5 text-rose-400" />
                            </span>
                          )}
                          {lead.dedupeCount > 1 && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                              title={`Updated ${lead.dedupeCount} times during the same live call session`}
                            >
                              &times;{lead.dedupeCount}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          {lead.callerPhone && (
                            <a
                              href={`tel:${lead.callerPhone}`}
                              className="inline-flex items-center gap-1 font-mono text-[11px] text-indigo-300 hover:text-indigo-200 hover:underline"
                              title="Click to Call"
                            >
                              <Phone className="w-3 h-3" />
                              {lead.callerPhone}
                            </a>
                          )}
                          {lead.callerEmail && (
                            <a
                              href={`mailto:${lead.callerEmail}`}
                              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 hover:underline"
                              title="Click to Email"
                            >
                              <Mail className="w-3 h-3 text-slate-500" />
                              {lead.callerEmail}
                            </a>
                          )}
                        </div>
                      </td>

                      {/* Inquiry / Topic */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-semibold text-slate-200 truncate">{lead.topic}</div>
                        <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                          {lead.summary}
                        </div>
                      </td>

                      {/* Source Agent */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {onSelectSite && lead.siteId ? (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectSite(lead.siteId);
                              if (onNavigateToConfig) onNavigateToConfig();
                            }}
                            className="text-left group/agent cursor-pointer"
                            title="Open this agent's lead capture settings"
                          >
                            <div className="font-medium text-slate-300 group-hover/agent:text-indigo-300 transition-colors flex items-center gap-1">
                              <span>{lead.businessName}</span>
                              <ChevronRight className="w-3 h-3 opacity-0 group-hover/agent:opacity-100 transition-opacity" />
                            </div>
                            <div className="text-[10px] text-slate-500 font-mono">Agent: {lead.agentName}</div>
                          </button>
                        ) : (
                          <>
                            <div className="font-medium text-slate-300">{lead.businessName}</div>
                            <div className="text-[10px] text-slate-500 font-mono">Agent: {lead.agentName}</div>
                          </>
                        )}
                      </td>

                      {/* Email Alert Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {lead.emailStatus === 'sent' ? (
                          <div
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                            title={`Dispatched to ${lead.emailSentTo || 'client'}${lead.emailAttempts ? ` (attempt ${lead.emailAttempts})` : ''}`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Sent
                          </div>
                        ) : lead.emailStatus === 'retrying' ? (
                          <div
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-500/10 text-amber-300 border border-amber-500/25"
                            title={lead.lastEmailError || 'Retrying Resend dispatch with backoff...'}
                          >
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            Retrying
                          </div>
                        ) : lead.emailStatus === 'failed' ? (
                          <div
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20"
                            title={lead.lastEmailError || 'Email dispatch failed. Verify Resend API key & destination.'}
                          >
                            <AlertCircle className="w-3 h-3" />
                            Failed{lead.emailAttempts ? ` (${lead.emailAttempts})` : ''}
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-500 font-mono">Not configured</span>
                        )}
                      </td>

                      {/* CRM Status Dropdown */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <select
                          value={lead.status}
                          onChange={(e) => handleStatusChange(lead.id, e.target.value)}
                          className={`text-xs font-semibold rounded-lg px-2.5 py-1 border transition-colors cursor-pointer bg-slate-950 focus:outline-none ${
                            lead.status === 'new'
                              ? 'text-amber-400 border-amber-500/40'
                              : lead.status === 'contacted'
                              ? 'text-indigo-400 border-indigo-500/40'
                              : lead.status === 'converted'
                              ? 'text-emerald-400 border-emerald-500/40'
                              : 'text-slate-400 border-slate-700'
                          }`}
                        >
                          <option value="new" className="bg-slate-900 text-amber-300">New</option>
                          <option value="contacted" className="bg-slate-900 text-indigo-300">Contacted</option>
                          <option value="converted" className="bg-slate-900 text-emerald-300">Converted</option>
                          <option value="archived" className="bg-slate-900 text-slate-400">Archived</option>
                        </select>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {(lead.emailStatus === 'failed' || lead.emailStatus === 'retrying') && (
                            <button
                              type="button"
                              onClick={() => handleRetryEmail(lead.id)}
                              disabled={retryingLeadId === lead.id}
                              className="p-1.5 rounded-lg bg-amber-950/60 hover:bg-amber-900/70 text-amber-300 border border-amber-700/50 transition-colors cursor-pointer disabled:opacity-50"
                              title="Retry Resend Email Alert"
                            >
                              <Send className={`w-3.5 h-3.5 ${retryingLeadId === lead.id ? 'animate-pulse' : ''}`} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setActiveLeadModal(lead)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
                            title="View Full Lead Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLead(lead.id)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/40 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                            title="Delete Lead"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Lead Detail Modal */}
      {activeLeadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  Lead Details
                </div>
                <h3 className="text-lg font-bold text-white mt-1">
                  {activeLeadModal.callerName || 'Prospective Caller'}
                </h3>
                <div className="text-xs text-slate-400 mt-0.5">
                  Captured via {activeLeadModal.agentName} ({activeLeadModal.businessName})
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveLeadModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white bg-slate-800/50 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Contact Details */}
            <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3 text-xs">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Contact Information
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-slate-500 text-[10px]">Phone Number</div>
                  <div className="text-slate-200 font-mono font-semibold mt-0.5">
                    {activeLeadModal.callerPhone ? (
                      <a href={`tel:${activeLeadModal.callerPhone}`} className="text-indigo-400 hover:underline">
                        {activeLeadModal.callerPhone}
                      </a>
                    ) : (
                      'Not provided'
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-slate-500 text-[10px]">Email Address</div>
                  <div className="text-slate-200 font-semibold mt-0.5">
                    {activeLeadModal.callerEmail ? (
                      <a href={`mailto:${activeLeadModal.callerEmail}`} className="text-indigo-400 hover:underline">
                        {activeLeadModal.callerEmail}
                      </a>
                    ) : (
                      'Not provided'
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Conversation Summary & Notes */}
            <div className="space-y-3 text-xs">
              <div>
                <div className="text-slate-500 text-[10px] font-bold uppercase">Topic & Purpose</div>
                <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 font-medium mt-1">
                  {activeLeadModal.topic}
                </div>
              </div>

              <div>
                <div className="text-slate-500 text-[10px] font-bold uppercase">Executive Summary</div>
                <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-300 leading-relaxed mt-1">
                  {activeLeadModal.summary}
                </div>
              </div>

              {activeLeadModal.keyNotes && (
                <div>
                  <div className="text-slate-500 text-[10px] font-bold uppercase">Key Caller Notes</div>
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-300 leading-relaxed mt-1">
                    {activeLeadModal.keyNotes}
                  </div>
                </div>
              )}

              {Array.isArray(activeLeadModal.transcriptExcerpt) && activeLeadModal.transcriptExcerpt.length > 0 && (
                <div>
                  <div className="text-slate-500 text-[10px] font-bold uppercase flex items-center justify-between">
                    <span>In-Call Transcript Highlights</span>
                    <span className="font-mono font-normal text-slate-500">
                      {activeLeadModal.transcriptExcerpt.length} turns
                    </span>
                  </div>
                  <div className="mt-1 max-h-44 overflow-y-auto p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
                    {activeLeadModal.transcriptExcerpt.map((entry, idx) => (
                      <div key={idx} className="text-[11px] leading-relaxed">
                        <span
                          className={`font-mono font-bold uppercase mr-1.5 ${
                            entry.role === 'caller' ? 'text-emerald-400' : 'text-indigo-400'
                          }`}
                        >
                          {entry.role === 'caller' ? 'Caller:' : 'Agent:'}
                        </span>
                        <span className="text-slate-300">{entry.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Delivery Audit Info */}
            <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
              <div className="min-w-0">
                <div className="text-slate-500 text-[10px]">Email Delivery Status</div>
                <div className="text-slate-300 mt-0.5">
                  {activeLeadModal.emailStatus === 'sent'
                    ? `Dispatched to ${activeLeadModal.emailSentTo}`
                    : `${activeLeadModal.emailStatus || 'Pending'}${
                        activeLeadModal.emailAttempts ? ` (${activeLeadModal.emailAttempts} attempts)` : ''
                      }`}
                </div>
                {activeLeadModal.lastEmailError && activeLeadModal.emailStatus !== 'sent' && (
                  <div className="text-[10px] text-rose-400 mt-0.5 break-all">
                    {activeLeadModal.lastEmailError}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3 ml-auto">
                <button
                  type="button"
                  onClick={() => handleRetryEmail(activeLeadModal.id)}
                  disabled={retryingLeadId === activeLeadModal.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-950/70 hover:bg-amber-900/70 border border-amber-700/60 text-amber-200 text-[11px] font-sans font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Send className={`w-3 h-3 ${retryingLeadId === activeLeadModal.id ? 'animate-pulse' : ''}`} />
                  {retryingLeadId === activeLeadModal.id ? 'Sending...' : 'Retry Email Alert'}
                </button>
                <div className="text-right">
                  <div className="text-slate-500 text-[10px]">Captured At</div>
                  <div className="text-slate-400 mt-0.5">
                    {new Date(activeLeadModal.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Status Controls */}
            <div className="pt-2 flex items-center justify-between border-t border-slate-800">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Update Status:</span>
                <select
                  value={activeLeadModal.status}
                  onChange={(e) => handleStatusChange(activeLeadModal.id, e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer focus:outline-none"
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="converted">Converted</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                {activeLeadModal.callerPhone && (
                  <a
                    href={`tel:${activeLeadModal.callerPhone}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 shadow-sm transition-colors cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Call Now
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setActiveLeadModal(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* In-App Delete All Confirmation Modal (Iframe-safe, no window.confirm) */}
      {showDeleteAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md bg-slate-900 border border-rose-800/60 rounded-2xl shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-950/80 border border-rose-800/80 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5 text-rose-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    {selectedAgentFilter === 'all'
                      ? 'Delete All Leads?'
                      : `Delete Leads for ${selectedAgentLabel}?`}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    This permanently clears matching CRM records from Firestore.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isDeletingAll && setShowDeleteAllModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-900/60 text-xs text-rose-200 leading-relaxed">
              You are about to permanently delete{' '}
              <strong className="font-mono tabular-nums text-white">{agentScopedLeads.length}</strong>{' '}
              {agentScopedLeads.length === 1 ? 'lead' : 'leads'}{' '}
              {selectedAgentFilter === 'all' ? (
                <>across <strong>all agents</strong>.</>
              ) : (
                <>for agent <strong>{selectedAgentLabel}</strong>. Leads belonging to other agents will remain untouched.</>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowDeleteAllModal(false)}
                disabled={isDeletingAll}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteAll}
                disabled={isDeletingAll}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 transition-colors cursor-pointer shadow-md shadow-rose-900/30 disabled:opacity-50"
              >
                {isDeletingAll ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    Confirm Delete ({agentScopedLeads.length})
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
