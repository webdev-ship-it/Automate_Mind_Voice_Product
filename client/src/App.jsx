/**
 * ============================================================================
 * AutomateMind Voice Platform - Root Client Application Component
 * ============================================================================
 * 
 * Purpose:
 *   Top-level React application container that manages:
 *     1. Active Voice Agent Site State: Selection, creation, deletion, and cloning.
 *     2. Global BYAK Fallback Key UI: Status pill in top navbar + management modal.
 *     3. Tabbed Navigation Routing:
 *        - Client Agents Directory: Agency overview of all deployed agents.
 *        - Agent Purpose & Engine Keys: Business directives, FAQ, greetings, client keys.
 *        - Voice Customization Studio: Studio EQ curves, presence, warmth, ambience.
 *        - Widget UI Designer: Real-time visual customizer & interactive sandbox.
 *        - Website Embed Script & SDK: One-line tags, headless API, and React hooks.
 *        - Diagnostics: 22-point real-time health checks and telemetry.
 *     4. Firestore Sync: Direct cloud database persistence and synchronization.
 * 
 * Architecture Role: Frontend Root Orchestrator (View / Presenter)
 */

import React, { useState, useEffect } from 'react';
import {
  Mic2,
  FileText,
  Sliders,
  Code2,
  Activity,
  PhoneCall,
  Plus,
  Database,
  Users,
  Palette,
  Key,
  Trash2,
  AlertTriangle,
  X,
  Mail,
  Inbox,
  Flame,
  LogOut,
  Menu,
  ChevronRight,
  ScrollText
} from 'lucide-react';
import ClientAgentsDirectory from './components/ClientAgentsDirectory';
import AgentPurposePage from './components/AgentPurposePage';
import VoiceStudioPage from './components/VoiceStudioPage';
import EmbedIntegrationPage from './components/EmbedIntegrationPage';
import DiagnosticsPage from './components/DiagnosticsPage';
import LiveCallModal from './components/LiveCallModal';
import CreateAgentModal from './components/CreateAgentModal';
import GlobalSettingsModal from './components/GlobalSettingsModal';
import WidgetCustomizer from './components/WidgetCustomizer';
import LeadGenerationPage from './components/LeadGenerationPage';
import LeadsInboxPage from './components/LeadsInboxPage';
import AiLogsPage from './components/AiLogsPage';
import AdminAuthGate, { isAllowedAdminEmail } from './components/AdminAuthGate';
import { auth, logoutUser, fetchEmailDeliveryStatus } from './services/firebase';
import { apiFetch, setAuthTokenProvider } from './config/api';

export default function App() {
  const [sites, setSites] = useState([]);
  const [selectedSiteId, setSelectedSiteId] = useState('default');
  const [activeTab, setActiveTab] = useState('directory'); // directory | purpose | studio | widget | embed | diagnostics
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null); // { success: boolean, error?: string, message?: string }
  const [testModalConfig, setTestModalConfig] = useState(null); // open modal when truthy
  const [isCreatingModalOpen, setIsCreatingModalOpen] = useState(false);
  const [isGlobalKeyModalOpen, setIsGlobalKeyModalOpen] = useState(false);
  const [deleteTargetAgent, setDeleteTargetAgent] = useState(null); // { id: string, name: string } | null
  const [isDeletingAgent, setIsDeletingAgent] = useState(false);
  const [globalKeySummary, setGlobalKeySummary] = useState({
    configured: false,
    maskedKey: '',
    source: 'none',
  });
  const [dbInfo, setDbInfo] = useState({ status: 'connected', database: 'firestore' });
  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [isSyncingFirestore, setIsSyncingFirestore] = useState(false);
  const [rateLimitsData, setRateLimitsData] = useState(null);
  const [emailStatus, setEmailStatus] = useState({
    configured: false,
    fromEmail: 'onboarding@resend.dev',
    fromName: 'AutomateMind Agency',
  });
  const [globalSettingsInitialTab, setGlobalSettingsInitialTab] = useState('gemini');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [authRefreshTick, setAuthRefreshTick] = useState(0);

  const isAuthorizedAdmin = Boolean(
    currentUser?.email &&
      currentUser.emailVerified &&
      isAllowedAdminEmail(currentUser.email)
  );

  // Fetch sites from server (single writer + TTL cache on backend)
  const fetchSites = async (forceRefresh = false) => {
    setIsLoading(true);
    try {
      const res = await apiFetch(forceRefresh ? '/api/sites?refresh=true' : '/api/sites');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.sites)) {
        setSites(data.sites);
        if (data.sites.length > 0) {
          if (!data.sites.some((s) => s.id === selectedSiteId)) {
            setSelectedSiteId(data.sites[0].id);
          }
        } else {
          setSelectedSiteId('');
          setActiveTab('directory');
        }
      }

      // Check DB Status
      try {
        const dbRes = await apiFetch('/api/db/status');
        if (dbRes.ok) {
          const statusData = await dbRes.json();
          setDbInfo(statusData);
        }
      } catch (e) {
        // Ignore fallback
      }
    } catch (err) {
      console.error('Failed to load sites:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchGlobalSettingsSummary = async () => {
    try {
      const res = await apiFetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        setGlobalKeySummary(data);
      }
    } catch (e) {
      console.warn('Could not fetch global settings summary:', e);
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

  // Poll live rolling 60-second rate-limit telemetry
  const fetchRateLimits = async () => {
    try {
      const res = await apiFetch('/api/sessions/ratelimits');
      if (res.ok) {
        const data = await res.json();
        setRateLimitsData(data);
      }
    } catch (e) {
      // background polling notice
    }
  };

  // Register Firebase ID token provider and track auth readiness
  useEffect(() => {
    setAuthTokenProvider(() => (auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve(null)));

    const unsubscribe = auth.onAuthStateChanged((user) => {
      setCurrentUser(user);
      setIsAuthChecking(false);
    });

    const handleEmailUpdate = () => {
      if (auth.currentUser) loadEmailStatus();
    };
    const handleOpenSettings = (e) => {
      const targetTab = e?.detail?.tab || 'gemini';
      setGlobalSettingsInitialTab(targetTab);
      setIsGlobalKeyModalOpen(true);
    };

    window.addEventListener('email-status-updated', handleEmailUpdate);
    window.addEventListener('open-global-settings', handleOpenSettings);

    return () => {
      unsubscribe();
      setAuthTokenProvider(null);
      window.removeEventListener('email-status-updated', handleEmailUpdate);
      window.removeEventListener('open-global-settings', handleOpenSettings);
    };
  }, []);

  // Load admin data & visibility-paused telemetry polling only after admin signs in
  useEffect(() => {
    if (!isAuthorizedAdmin) {
      setIsLoading(false);
      return;
    }

    fetchSites();
    fetchGlobalSettingsSummary();
    loadEmailStatus();
    fetchRateLimits();

    const rateLimitTimer = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        fetchRateLimits();
      }
    }, 10000);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        fetchRateLimits();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(rateLimitTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthorizedAdmin]);

  // Refresh server cache from Firestore (single-writer model avoids duplicate client writes)
  const handleSyncToFirestore = async () => {
    setIsSyncingFirestore(true);
    try {
      await fetchSites(true);
      setSaveStatus({ success: true, message: 'Synced latest agent profiles from Firestore DB.' });
      setTimeout(() => setSaveStatus(null), 4000);
    } catch (e) {
      console.error('Failed to refresh sites from Firestore:', e);
      setSaveStatus({ error: e.message || 'Firestore refresh failed' });
    } finally {
      setIsSyncingFirestore(false);
    }
  };

  const currentSite = sites.find((s) => s.id === selectedSiteId) || sites[0] || null;

  // Save current site config to server
  const handleSaveSite = async (updatedFields) => {
    if (!currentSite) return;
    setIsSaving(true);
    setSaveStatus(null);

    try {
      const res = await apiFetch(`/api/sites/${currentSite.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedFields),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to save configuration');
      }

      const data = await res.json();
      setSites((prev) =>
        prev.map((s) => (s.id === currentSite.id ? data.site : s))
      );

      setSaveStatus({ success: true, message: 'Settings permanently saved to Firestore DB' });
      setTimeout(() => setSaveStatus(null), 4000);
    } catch (err) {
      console.error('Error saving site:', err);
      setSaveStatus({ error: err.message || 'Save failed' });
    } finally {
      setIsSaving(false);
    }
  };

  // Create a new client voice agent from modal
  const handleCreateAgentFromModal = async (agentData) => {
    const res = await apiFetch('/api/sites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(agentData),
    });

    if (!res.ok) {
      const errJson = await res.json();
      throw new Error(errJson.error || 'Failed to create agent');
    }

    const data = await res.json();
    setSites((prev) => [...prev, data.site]);
    setSelectedSiteId(data.site.id);

    setSaveStatus({ success: true, message: `Client Agent "${data.site.name}" created and synced to DB!` });
    setTimeout(() => setSaveStatus(null), 4000);
  };

  // Clone an existing agent for a new client
  const handleCloneSite = async (sourceId) => {
    try {
      const res = await apiFetch(`/api/sites/${sourceId}/clone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Clone failed');
      }

      const data = await res.json();
      setSites((prev) => [...prev, data.site]);
      setSelectedSiteId(data.site.id);

      setSaveStatus({ success: true, message: `Cloned agent "${data.site.name}" created and synced to Firestore!` });
      setTimeout(() => setSaveStatus(null), 4000);
    } catch (err) {
      console.error('Clone agent error:', err);
      setSaveStatus({ error: err.message || 'Failed to clone agent' });
      setTimeout(() => setSaveStatus(null), 5000);
    }
  };

  // Triggers the custom in-app delete confirmation modal
  const handleDeleteSite = (siteId, name) => {
    setDeleteTargetAgent({ id: siteId, name: name || 'Voice Agent' });
  };

  // Executes the permanent deletion after user confirms in modal
  const confirmDeleteAgent = async () => {
    if (!deleteTargetAgent) return;
    const { id: siteId, name } = deleteTargetAgent;
    setIsDeletingAgent(true);

    try {
      // 1. Delete on server (single writer removes from cache, disk, and Firestore)
      const res = await apiFetch(`/api/sites/${siteId}`, { method: 'DELETE' });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Failed to delete agent from server');
      }

      // 2. Update React state
      const nextSites = sites.filter((s) => s.id !== siteId);
      setSites(nextSites);
      if (selectedSiteId === siteId) {
        setSelectedSiteId(nextSites.length > 0 ? nextSites[0].id : '');
      }

      setSaveStatus({ success: true, message: `Voice agent "${name}" deleted permanently.` });
      setTimeout(() => setSaveStatus(null), 4000);
      setDeleteTargetAgent(null);
    } catch (err) {
      console.error('Delete error:', err);
      setSaveStatus({ error: err.message || 'Failed to delete agent' });
      setTimeout(() => setSaveStatus(null), 5000);
    } finally {
      setIsDeletingAgent(false);
    }
  };

  if (isAuthChecking || !isAuthorizedAdmin) {
    return (
      <AdminAuthGate
        key={authRefreshTick}
        currentUser={currentUser}
        isAuthChecking={isAuthChecking}
        onUserReloaded={(reloadedUser) => {
          setCurrentUser(reloadedUser);
          setAuthRefreshTick((t) => t + 1);
        }}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-400 font-mono text-sm space-y-3">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
        <div>Initializing AutomateMind Freelancer Voice Platform...</div>
      </div>
    );
  }

  const navItems = [
    { id: 'directory', label: 'Agents Directory', icon: Users, meta: String(sites.length) },
    { id: 'purpose', label: 'Purpose & Keys', icon: FileText },
    { id: 'studio', label: 'Voice Studio', icon: Sliders },
    { id: 'widget', label: 'Widget Designer', icon: Palette },
    { id: 'embed', label: 'Embed & SDK', icon: Code2 },
    {
      id: 'lead-config',
      label: 'Lead Capture',
      icon: Flame,
      meta: currentSite?.leadConfig?.enabled ? 'On' : '',
    },
    { id: 'leads-crm', label: 'Leads CRM Inbox', icon: Inbox },
    { id: 'ai-logs', label: 'AI Logs', icon: ScrollText },
    { id: 'diagnostics', label: 'Diagnostics', icon: Activity, meta: '22' },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label || 'Workspace';

  const handleSelectNav = (tabId) => {
    setActiveTab(tabId);
    setIsMobileSidebarOpen(false);
  };

  return (
    <div className="min-h-screen w-full bg-slate-950 text-slate-100 flex font-sans selection:bg-indigo-500/30 selection:text-indigo-200 overflow-x-clip">
      {/* Mobile Sidebar Backdrop */}
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation Rail (248px fixed on lg+, slide-over drawer on mobile) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[248px] shrink-0 bg-slate-900 border-r border-slate-800 flex flex-col transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Sidebar Brand Zone */}
        <div className="h-14 px-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shrink-0">
              <Mic2 className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm tracking-tight text-white whitespace-nowrap truncate">
              AutomateMind
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 lg:hidden cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Client Agent Selector */}
        <div className="p-3 border-b border-slate-800 shrink-0 space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-medium text-slate-400">Active Agent</span>
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(false);
                setIsCreatingModalOpen(true);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer whitespace-nowrap"
              title="Add New Client Voice Agent"
            >
              <Plus className="w-3.5 h-3.5" />
              New
            </button>
          </div>
          <select
            value={selectedSiteId}
            onChange={(e) => setSelectedSiteId(e.target.value)}
            disabled={sites.length === 0}
            className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 focus:border-indigo-500 rounded-lg px-2.5 py-2 text-xs text-slate-200 font-medium focus:outline-none cursor-pointer truncate disabled:opacity-50"
          >
            {sites.length === 0 ? (
              <option value="" disabled className="bg-slate-900 text-slate-400">
                No agents created yet
              </option>
            ) : (
              sites.map((s) => (
                <option key={s.id} value={s.id} className="bg-slate-900 text-slate-100">
                  {s.clientName || s.businessName}: {s.agentName}
                </option>
              ))
            )}
          </select>
        </div>

        {/* Primary Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-indigo-600/15 text-indigo-300 border border-indigo-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-500'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.meta && (
                  <span
                    className={`text-[11px] font-mono tabular-nums shrink-0 ${
                      item.meta === 'On'
                        ? 'text-emerald-400'
                        : isActive
                        ? 'text-indigo-300'
                        : 'text-slate-500'
                    }`}
                  >
                    {item.meta}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Compact Settings, Quota & Account Footer */}
        <div className="p-3 border-t border-slate-800 space-y-2 shrink-0 bg-slate-950/40">
          {/* BYAK Global Fallback Key Trigger */}
          <button
            type="button"
            onClick={() => {
              setIsMobileSidebarOpen(false);
              setGlobalSettingsInitialTab('gemini');
              setIsGlobalKeyModalOpen(true);
            }}
            className="w-full px-2.5 py-2 rounded-lg border border-slate-800 hover:border-slate-700 bg-slate-950 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
            title="View and update Global BYAK Fallback Gemini API key"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Key className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="text-[11px] text-slate-300 truncate">Gemini Key</span>
            </span>
            <span
              className={`text-[11px] font-mono tabular-nums truncate ${
                globalKeySummary.configured ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {globalKeySummary.configured ? 'Ready' : 'Missing'}
            </span>
          </button>

          {/* Resend Email Delivery Trigger */}
          <button
            type="button"
            onClick={() => {
              setIsMobileSidebarOpen(false);
              setGlobalSettingsInitialTab('resend');
              setIsGlobalKeyModalOpen(true);
            }}
            className="w-full px-2.5 py-2 rounded-lg border border-slate-800 hover:border-slate-700 bg-slate-950 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
            title={
              emailStatus.configured
                ? `Resend Active (${emailStatus.fromName} <${emailStatus.fromEmail}>)`
                : 'Configure Resend API key for instant lead alert emails'
            }
          >
            <span className="flex items-center gap-2 min-w-0">
              <Mail className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="text-[11px] text-slate-300 truncate">Resend Email</span>
            </span>
            <span
              className={`text-[11px] font-mono truncate ${
                emailStatus.configured ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {emailStatus.configured ? 'Active' : 'Setup'}
            </span>
          </button>

          {/* Live Quota & Daily Cap Summary */}
          {rateLimitsData?.global && (
            <div
              className="px-2.5 py-2 rounded-lg border border-slate-800 bg-slate-950 text-[11px] font-mono tabular-nums flex items-center justify-between text-slate-400"
              title={`Rolling 60s: ${rateLimitsData.global.usedThisMinute}/${rateLimitsData.global.limitPerMinute} RPM | Daily Cap (UTC ${rateLimitsData.usageDateUtc || ''}): ${rateLimitsData.global.dailyUsed ?? 0}/${rateLimitsData.global.dailyCap ?? 150} calls`}
            >
              <span
                className={
                  rateLimitsData.global.percentage >= 85
                    ? 'text-rose-400 font-semibold'
                    : rateLimitsData.global.percentage >= 60
                    ? 'text-amber-400 font-semibold'
                    : 'text-emerald-400 font-semibold'
                }
              >
                {rateLimitsData.global.usedThisMinute}/{rateLimitsData.global.limitPerMinute} RPM
              </span>
              {typeof rateLimitsData.global.dailyCap === 'number' && (
                <span className="text-slate-300">
                  {rateLimitsData.global.dailyUsed ?? 0}/{rateLimitsData.global.dailyCap} today
                </span>
              )}
            </div>
          )}

          {/* Refresh DB & Sign Out Actions */}
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleSyncToFirestore}
              disabled={isSyncingFirestore}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 bg-slate-800/80 hover:bg-slate-800 rounded-lg border border-slate-700/80 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              title="Refresh agent cache from Firestore database"
            >
              <Database className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{isSyncingFirestore ? 'Refreshing...' : 'Refresh DB'}</span>
            </button>

            <button
              type="button"
              onClick={() => logoutUser()}
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 transition-colors cursor-pointer shrink-0"
              title={`Sign out (${currentUser?.email || 'Admin'})`}
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
          <div className="px-1 text-[10px] text-slate-500 truncate font-mono" title={currentUser?.email || ''}>
            {currentUser?.email || 'Admin'}
            {dbInfo?.databaseId ? ` · Firestore` : ''}
          </div>
        </div>
      </aside>

      {/* Right Fluid Workspace Column (100% remaining width) */}
      <div className="flex-1 min-w-0 flex flex-col w-full">
        {/* Minimal Single-Row Top Bar */}
        <header className="h-14 w-full border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-30 px-3 sm:px-4 lg:px-5 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 lg:hidden cursor-pointer shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 text-xs min-w-0 truncate">
              <span className="font-semibold text-white whitespace-nowrap">{activeNavLabel}</span>
              {currentSite && activeTab !== 'directory' && activeTab !== 'leads-crm' && activeTab !== 'ai-logs' && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span className="text-slate-400 truncate">
                    {currentSite.clientName || currentSite.businessName} · {currentSite.agentName}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentSite && (
              <button
                type="button"
                onClick={() => setTestModalConfig({ ...currentSite })}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                Test Live Call
              </button>
            )}
          </div>
        </header>

        {/* Edge-to-Edge Main Body View (100% display width, minimal balanced padding) */}
        <main className="flex-1 w-full min-w-0 px-3 sm:px-4 lg:px-5 py-4">
        {activeTab === 'directory' && (
          <ClientAgentsDirectory
            sites={sites}
            selectedSiteId={selectedSiteId}
            onSelectSite={(id) => setSelectedSiteId(id)}
            onOpenCreateModal={() => setIsCreatingModalOpen(true)}
            onCloneSite={handleCloneSite}
            onDeleteSite={handleDeleteSite}
            onOpenTestModal={(draft) => setTestModalConfig(draft)}
            onNavigateToTab={(tab) => setActiveTab(tab)}
            rateLimits={rateLimitsData?.sites || {}}
          />
        )}

        {activeTab === 'leads-crm' && (
          <LeadsInboxPage
            sites={sites}
            onSelectSite={(id) => {
              setSelectedSiteId(id);
              setActiveTab('lead-config');
            }}
            onNavigateToConfig={() => setActiveTab('lead-config')}
          />
        )}

        {activeTab === 'ai-logs' && (
          <AiLogsPage
            onOpenGlobalSettings={() => {
              setGlobalSettingsInitialTab('gemini');
              setIsGlobalKeyModalOpen(true);
            }}
          />
        )}

        {currentSite ? (
          <>
            {activeTab === 'purpose' && (
              <AgentPurposePage
                site={currentSite}
                onSave={handleSaveSite}
                onOpenTestModal={(draft) => setTestModalConfig(draft)}
                isSaving={isSaving}
                saveStatus={saveStatus}
              />
            )}

            {activeTab === 'lead-config' && (
              <LeadGenerationPage
                site={currentSite}
                onSave={handleSaveSite}
                onNavigateToCRM={() => setActiveTab('leads-crm')}
                isSaving={isSaving}
                saveStatus={saveStatus}
              />
            )}

            {activeTab === 'studio' && (
              <VoiceStudioPage
                site={currentSite}
                onSave={handleSaveSite}
                onOpenTestModal={(draft) => setTestModalConfig(draft)}
                isSaving={isSaving}
                saveStatus={saveStatus}
              />
            )}

            {activeTab === 'widget' && (
              <WidgetCustomizer
                site={currentSite}
                onSave={handleSaveSite}
                isSaving={isSaving}
              />
            )}

            {activeTab === 'embed' && <EmbedIntegrationPage site={currentSite} />}

            {activeTab === 'diagnostics' && <DiagnosticsPage site={currentSite} />}
          </>
        ) : (
          activeTab !== 'directory' && activeTab !== 'leads-crm' && activeTab !== 'ai-logs' && (
            <div className="text-center py-20 max-w-md mx-auto space-y-4">
              <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto text-indigo-400">
                <Mic2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white">No Client Voice Agent Selected</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Create your first client voice agent to access prompt instructions, vocal DSP tuning curves, and embed widgets.
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingModalOpen(true)}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors cursor-pointer"
                >
                  Create Client Agent
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('directory')}
                  className="px-4 py-2 text-xs font-semibold text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  Return to Directory
                </button>
              </div>
            </div>
          )
        )}
        </main>
      </div>

      {/* Modal for Creating New Client Voice Agent */}
      <CreateAgentModal
        isOpen={isCreatingModalOpen}
        onClose={() => setIsCreatingModalOpen(false)}
        onCreate={handleCreateAgentFromModal}
      />

      {/* Global BYAK Fallback Key Management Modal */}
      <GlobalSettingsModal
        isOpen={isGlobalKeyModalOpen}
        initialTab={globalSettingsInitialTab}
        onClose={() => {
          setIsGlobalKeyModalOpen(false);
          loadEmailStatus();
        }}
        onSettingsUpdated={() => {
          fetchGlobalSettingsSummary();
          loadEmailStatus();
        }}
      />

      {/* Live Call Modal */}
      <LiveCallModal
        isOpen={Boolean(testModalConfig)}
        onClose={() => setTestModalConfig(null)}
        siteConfig={testModalConfig || currentSite}
      />

      {/* In-App Delete Confirmation Modal (Iframe-safe, no blocked window.confirm) */}
      {deleteTargetAgent && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
        >
          <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden p-6 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-white">Delete Voice Agent</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Are you sure you want to delete <strong className="text-slate-200">{deleteTargetAgent.name}</strong>? This action will permanently remove the voice persona, prompt directives, and vocal DSP settings from the server and Firestore database.
                </p>
              </div>
            </div>

            <div className="p-3 bg-rose-500/5 border border-rose-500/20 rounded-xl text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>This action cannot be undone.</span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTargetAgent(null)}
                disabled={isDeletingAgent}
                className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteAgent}
                disabled={isDeletingAgent}
                className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-50 rounded-xl transition-all cursor-pointer shadow-lg shadow-rose-600/20"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeletingAgent ? 'Deleting Agent...' : 'Delete Voice Agent'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
