/**
 * ============================================================================
 * AutomateMind Voice Platform - Client Agents Agency Directory
 * ============================================================================
 * 
 * Purpose:
 *   High-level agency directory and client management dashboard:
 *     1. Multi-Client Agent Overview: View all active client voice agents.
 *     2. Instant Tag & Search Filtering: Filter by client industry tag or name.
 *     3. Agent Lifecycle Actions: Clone profiles, delete, test call, or edit.
 *     4. Quick Embed Code Snippets: Copy one-line script tags right from cards.
 *     5. Clean Empty State: Guides new users to create their first client agent.
 * 
 * Architecture Role: Agency Multi-Agent Directory (View Component)
 */

import React, { useState, useMemo } from 'react';
import {
  Users,
  Search,
  Plus,
  PhoneCall,
  Copy,
  Check,
  Code2,
  Trash2,
  CopyPlus,
  Sliders,
  Key,
  Radio,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  Tag,
  Activity,
  Flame
} from 'lucide-react';
import { API_BASE_URL } from '../config/api';

export default function ClientAgentsDirectory({
  sites = [],
  selectedSiteId,
  onSelectSite,
  onOpenCreateModal,
  onCloneSite,
  onDeleteSite,
  onOpenTestModal,
  onNavigateToTab,
  rateLimits = {},
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('all');
  const [copiedScriptId, setCopiedScriptId] = useState(null);

  // Extract unique client tags with counts
  const tagCounts = useMemo(() => {
    const counts = { all: sites.length };
    sites.forEach((s) => {
      const tag = s.clientTag ? s.clientTag.toLowerCase().trim() : 'general';
      counts[tag] = (counts[tag] || 0) + 1;
    });
    return counts;
  }, [sites]);

  const uniqueTags = useMemo(() => {
    const set = new Set();
    sites.forEach((s) => {
      set.add(s.clientTag ? s.clientTag.toLowerCase().trim() : 'general');
    });
    return Array.from(set).sort();
  }, [sites]);

  // Filtered sites
  const filteredSites = useMemo(() => {
    return sites.filter((site) => {
      const tag = site.clientTag ? site.clientTag.toLowerCase().trim() : 'general';
      const matchesTag = selectedTag === 'all' || tag === selectedTag;

      if (!matchesTag) return false;

      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase().trim();
      const name = (site.name || '').toLowerCase();
      const agent = (site.agentName || '').toLowerCase();
      const client = (site.clientName || site.businessName || '').toLowerCase();
      const voice = (site.voice || '').toLowerCase();
      const purpose = (site.purpose || '').toLowerCase();

      return (
        name.includes(q) ||
        agent.includes(q) ||
        client.includes(q) ||
        voice.includes(q) ||
        purpose.includes(q) ||
        tag.includes(q)
      );
    });
  }, [sites, selectedTag, searchQuery]);

  const handleCopyScript = (site) => {
    const backendOrigin = API_BASE_URL || window.location.origin;
    const script = `<!-- AutomateMind Voice Agent Integration -->
<script
  src="${backendOrigin}/widget/embed.js"
  data-site-id="${site.id}"
  data-auto-render="true"
></script>`;

    navigator.clipboard.writeText(script).then(() => {
      setCopiedScriptId(site.id);
      setTimeout(() => setCopiedScriptId(null), 2500);
    });
  };

  // Render Clean Empty State when 0 client agents exist
  if (sites.length === 0) {
    return (
      <div className="w-full py-8 space-y-6">
        <div className="bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-8 sm:p-12 text-center shadow-xl relative overflow-hidden">
          {/* Subtle Glow Effect */}
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>

          <div className="relative z-10 space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center mx-auto text-indigo-400 shadow-inner">
              <Users className="w-8 h-8" />
            </div>

            <div className="space-y-2 max-w-xl mx-auto">
              <span className="text-xs font-mono text-indigo-400 px-3 py-1 rounded-full bg-indigo-950/70 border border-indigo-800/60 inline-block mb-1">
                Freelancer Client Agent Hub
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                No Client Voice Agents Yet
              </h1>
              <p className="text-slate-400 text-sm leading-relaxed">
                Start fresh and build custom real-time voice agents for your client businesses. Assign independent Gemini API keys with automatic fallback, sculpt vocal timbre curves, and embed widgets onto any website.
              </p>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenCreateModal}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl shadow-lg shadow-indigo-600/30 transition-all hover:scale-[1.02] cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                Create Your First Client Agent
              </button>
            </div>
          </div>
        </div>

        {/* Feature Highlights Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-950/60 border border-emerald-800/50 flex items-center justify-center text-emerald-400">
              <Key className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-white">Independent API Keys</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Assign a client's free or paid Gemini key. If quota expires or errors occur, it automatically falls back to your agency master key.
            </p>
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-950/60 border border-indigo-800/50 flex items-center justify-center text-indigo-400">
              <Sliders className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-white">Vocal Timbre DSP Presets</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Equip each assistant with custom audio DSP curves: Warm (~280Hz boost), Studio Broadcast, Ultra-Crisp, or Natural clarity.
            </p>
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-2.5">
            <div className="w-9 h-9 rounded-lg bg-violet-950/60 border border-violet-800/50 flex items-center justify-center text-violet-400">
              <Code2 className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-white">1-Line Embed Widget</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Provide clients with a clean single-line HTML script tag with built-in voice activation widget and zero frontend dependencies.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 w-full pb-8">
      {/* Header Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-400" />
              Freelancer Client Agents Directory
            </h1>
            <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-indigo-950/70 border border-indigo-800/60 text-indigo-300">
              {sites.length} Active {sites.length === 1 ? 'Agent' : 'Agents'}
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Maintain independent voice agents for each client business. Configure dedicated API keys, custom vocal DSP curves, and deploy via 1-line website embed scripts.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-sm transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Create New Client Agent
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-slate-900/60 border border-slate-800/80 rounded-xl p-3">
        {/* Tag Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedTag('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0 ${
              selectedTag === 'all'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            All Clients ({tagCounts.all || 0})
          </button>
          {uniqueTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(tag)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0 flex items-center gap-1.5 ${
                selectedTag === tag
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Tag className="w-3 h-3 opacity-60" />
              <span>#{tag}</span>
              <span className="text-[10px] opacity-70">({tagCounts[tag] || 0})</span>
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search agents, clients, voice..."
            className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Agents Cards Grid */}
      {filteredSites.length === 0 ? (
        <div className="p-12 text-center bg-slate-900/40 border border-slate-800 rounded-xl space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center mx-auto text-slate-500">
            <Search className="w-6 h-6" />
          </div>
          <p className="text-slate-300 font-medium text-sm">No voice agents match your search filter.</p>
          <p className="text-slate-500 text-xs">Try selecting a different client tag or clearing your search term.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
          {filteredSites.map((site) => {
            const isSelected = site.id === selectedSiteId;
            const clientName = site.clientName || site.businessName || 'Client Business';
            const clientTag = site.clientTag || 'general';
            const hasCustomKey = Boolean(site.hasCustomApiKey || (site.customApiKey && site.customApiKey.trim()));

            return (
              <div
                key={site.id}
                className={`bg-slate-900 border rounded-xl p-5 flex flex-col justify-between transition-all relative ${
                  isSelected
                    ? 'border-indigo-500 shadow-lg shadow-indigo-500/10 ring-1 ring-indigo-500/30'
                    : 'border-slate-800 hover:border-slate-700'
                }`}
              >
                <div>
                  {/* Top Header Row: Client Tag & Active Indicator */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-indigo-400 px-2 py-0.5 rounded bg-indigo-950/70 border border-indigo-800/60 lowercase">
                      #{clientTag}
                    </span>

                    <div className="text-[11px] font-medium text-slate-400">
                      {site.enabled !== false ? 'Live' : 'Paused'}
                    </div>
                  </div>

                  {/* Client Business & Agent Identity */}
                  <div className="mb-3">
                    <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-0.5 truncate">
                      {clientName}
                    </h2>
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <span>{site.agentName}</span>
                      <span className="text-xs font-normal text-slate-400">({site.name})</span>
                    </h3>
                  </div>

                  {/* Purpose / Role Brief */}
                  <p className="text-xs text-slate-300 line-clamp-2 mb-4 leading-relaxed bg-slate-950/50 p-2.5 rounded-lg border border-slate-800/60">
                    {site.purpose || site.welcomeGreeting || 'Inbound voice reception and customer support.'}
                  </p>

                  {/* Specs & Configuration Meta Grid */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] mb-4">
                    <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800">
                      <span className="text-slate-500 block">Voice Timbre:</span>
                      <span className="font-semibold text-slate-200">{site.voice || 'Kore'}</span>
                    </div>
                    <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800">
                      <span className="text-slate-500 block">DSP EQ Curve:</span>
                      <span className="font-semibold text-indigo-300">{site.preset || 'Natural'}</span>
                    </div>
                  </div>

                  {/* Gemini Key Status Badge */}
                  <div className="mb-3">
                    {hasCustomKey ? (
                      <div className="p-2 rounded-lg bg-emerald-950/30 border border-emerald-800/40 text-[11px] text-emerald-300 flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-medium">
                          <Key className="w-3.5 h-3.5 text-emerald-400" />
                          Custom Gemini Key
                        </span>
                        <span className="text-[10px] text-emerald-400 font-mono">Isolated Quota</span>
                      </div>
                    ) : (
                      <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Radio className="w-3.5 h-3.5 text-indigo-400" />
                          Agency Master BYAK Key
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">Shared Fallback</span>
                      </div>
                    )}
                  </div>

                  {/* Live Rate Limit Telemetry Meter */}
                  {(() => {
                    const siteRate = rateLimits[site.id];
                    const used = siteRate?.usedThisMinute ?? 0;
                    const limit = site.rateLimitPerMinute || 30;
                    const pct = siteRate?.percentage ?? Math.min(100, Math.round((used / limit) * 100));
                    const remaining = siteRate?.remaining ?? Math.max(0, limit - used);

                    return (
                      <div className="mb-4 p-2.5 rounded-xl bg-slate-950/90 border border-slate-800/90 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400 flex items-center gap-1.5 font-medium">
                            <Activity className="w-3 h-3 text-indigo-400" />
                            Live Rate Limit:
                          </span>
                          <span
                            className={`font-mono font-bold ${
                              pct >= 85 ? 'text-rose-400' : pct >= 60 ? 'text-amber-400' : 'text-emerald-400'
                            }`}
                          >
                            {used} / {limit} RPM
                          </span>
                        </div>

                        {/* Progress Bar */}
                        <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-500 rounded-full ${
                              pct >= 85 ? 'bg-rose-500' : pct >= 60 ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>Window: 60s active</span>
                          <span className="font-mono">{remaining} calls left</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Bottom Actions Bar */}
                <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {/* Test Call */}
                    <button
                      type="button"
                      onClick={() => onOpenTestModal(site)}
                      className="p-2 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 transition-colors cursor-pointer"
                      title="Test Live Voice Agent"
                    >
                      <PhoneCall className="w-4 h-4" />
                    </button>

                    {/* Configure Lead Generation & Alerts */}
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSite(site.id);
                        onNavigateToTab('lead-config');
                      }}
                      className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                        site.leadConfig?.enabled
                          ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-400 border-slate-700'
                      }`}
                      title={site.leadConfig?.enabled ? 'Lead Generation Active - Click to Configure' : 'Configure Lead Generation & Alerts'}
                    >
                      <Flame className="w-4 h-4" />
                    </button>

                    {/* Copy Embed Script */}
                    <button
                      type="button"
                      onClick={() => handleCopyScript(site)}
                      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                      title="Copy Website Embed Code"
                    >
                      {copiedScriptId === site.id ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Code2 className="w-4 h-4" />
                      )}
                    </button>

                    {/* Clone Agent */}
                    <button
                      type="button"
                      onClick={() => onCloneSite(site.id)}
                      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                      title="Clone Agent for New Client"
                    >
                      <CopyPlus className="w-4 h-4" />
                    </button>

                    {/* Delete Agent */}
                    <button
                      type="button"
                      onClick={() => onDeleteSite(site.id, site.name)}
                      className="p-2 rounded-lg bg-slate-800 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 border border-slate-700 hover:border-rose-800/60 transition-colors cursor-pointer"
                      title="Delete Agent"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Select & Tune Button */}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSite(site.id);
                      onNavigateToTab('purpose');
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                    }`}
                  >
                    {isSelected ? 'Active Agent' : 'Select & Tune'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
