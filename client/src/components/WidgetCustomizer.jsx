/**
 * ============================================================================
 * AutomateMind Voice Platform - Embeddable Widget UI Customizer
 * ============================================================================
 * 
 * Purpose:
 *   Interactive visual editor for customizing the embeddable voice call floating widget:
 *     1. Curated Preset Themes: Modern Indigo, Midnight Cyberpunk, Minimal Light, Emerald Studio.
 *     2. Geometry & Placement: Screen coordinates (bottom-right/left, top), offsets, border radii.
 *     3. Iconography & Badges: Phone, microphone, audio waveform, robotic assistant.
 *     4. Dynamic Micro-copy: Callout greeting bubbles, tooltips, and state labels.
 *     5. Live Interactive Sandbox: Test open/close and hover transitions in real-time.
 * 
 * Architecture Role: Widget UI Customization & Sandbox View (Component)
 */

import React, { useState, useEffect } from 'react';
import {
  Palette,
  Layout,
  Type,
  Code,
  Save,
  RotateCcw,
  Sparkles,
  Phone,
  Mic,
  Activity,
  Bot,
  Sliders,
  Check,
  Eye,
  MessageCircle,
  Layers,
  HelpCircle
} from 'lucide-react';

const PRESET_THEMES = [
  {
    id: 'modern',
    name: 'Modern Indigo',
    desc: 'Deep indigo & violet gradient with soft ambient glow',
    primaryColor: '#4f46e5',
    gradientEnd: '#7c3aed',
    activeColor: '#ef4444',
    textColor: '#ffffff',
    borderRadius: 9999,
    theme: 'modern',
  },
  {
    id: 'cyberpunk',
    name: 'Midnight Cyberpunk',
    desc: 'Electric cyan neon with dark glassmorphic styling',
    primaryColor: '#090d16',
    gradientEnd: '#090d16',
    activeColor: '#f43f5e',
    textColor: '#22d3ee',
    borderRadius: 10,
    theme: 'cyberpunk',
  },
  {
    id: 'minimal',
    name: 'Clean Minimal Light',
    desc: 'Slate borders, crisp white background, dark charcoal text',
    primaryColor: '#ffffff',
    gradientEnd: '#ffffff',
    activeColor: '#dc2626',
    textColor: '#0f172a',
    borderRadius: 12,
    theme: 'minimal',
  },
  {
    id: 'emerald',
    name: 'Emerald Studio',
    desc: 'Forest green luxury gradient with vibrant audio pulses',
    primaryColor: '#064e3b',
    gradientEnd: '#059669',
    activeColor: '#e11d48',
    textColor: '#ffffff',
    borderRadius: 9999,
    theme: 'emerald',
  },
  {
    id: 'sunset',
    name: 'Sunset Blaze',
    desc: 'Warm rose and amber gradient for vibrant retail sites',
    primaryColor: '#e11d48',
    gradientEnd: '#ea580c',
    activeColor: '#7c2d12',
    textColor: '#ffffff',
    borderRadius: 9999,
    theme: 'sunset',
  },
  {
    id: 'orb',
    name: 'Floating Mini Orb',
    desc: 'Compact 56px circular floating bubble without text labels',
    primaryColor: '#4f46e5',
    gradientEnd: '#7c3aed',
    activeColor: '#ef4444',
    textColor: '#ffffff',
    borderRadius: 9999,
    theme: 'orb',
  },
];

export default function WidgetCustomizer({ site, onSave, isSaving }) {
  const currentWidget = site?.widgetConfig || {};

  const [config, setConfig] = useState({
    theme: currentWidget.theme || 'modern',
    position: currentWidget.position || 'bottom-right',
    size: currentWidget.size || 'standard',
    pulseStyle: currentWidget.pulseStyle || 'ping',
    iconType: currentWidget.iconType || 'phone',
    primaryColor: currentWidget.primaryColor || '#4f46e5',
    gradientEnd: currentWidget.gradientEnd || '#7c3aed',
    activeColor: currentWidget.activeColor || '#ef4444',
    textColor: currentWidget.textColor || '#ffffff',
    borderRadius: currentWidget.borderRadius != null ? currentWidget.borderRadius : 9999,
    bottomOffset: currentWidget.bottomOffset != null ? currentWidget.bottomOffset : 24,
    sideOffset: currentWidget.sideOffset != null ? currentWidget.sideOffset : 24,
    zIndex: currentWidget.zIndex != null ? currentWidget.zIndex : 999999,
    idleLabel: currentWidget.idleLabel || 'Talk to {agent}',
    activeLabel: currentWidget.activeLabel || 'Listening (End Call)',
    speakingLabel: currentWidget.speakingLabel || '{agent} Speaking...',
    tooltipText: currentWidget.tooltipText || 'Have a question? Talk with our voice assistant live!',
    tooltipEnabled: currentWidget.tooltipEnabled !== false,
    customCss: currentWidget.customCss || '',
  });

  const [activeTab, setActiveTab] = useState('presets'); // presets | style | content | css
  const [simulatedState, setSimulatedState] = useState('idle'); // idle | listening | speaking
  const [showSimTooltip, setShowSimTooltip] = useState(true);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    const freshWidget = site?.widgetConfig || {};
    setConfig({
      theme: freshWidget.theme || 'modern',
      position: freshWidget.position || 'bottom-right',
      size: freshWidget.size || 'standard',
      pulseStyle: freshWidget.pulseStyle || 'ping',
      iconType: freshWidget.iconType || 'phone',
      primaryColor: freshWidget.primaryColor || '#4f46e5',
      gradientEnd: freshWidget.gradientEnd || '#7c3aed',
      activeColor: freshWidget.activeColor || '#ef4444',
      textColor: freshWidget.textColor || '#ffffff',
      borderRadius: freshWidget.borderRadius != null ? freshWidget.borderRadius : 9999,
      bottomOffset: freshWidget.bottomOffset != null ? freshWidget.bottomOffset : 24,
      sideOffset: freshWidget.sideOffset != null ? freshWidget.sideOffset : 24,
      zIndex: freshWidget.zIndex != null ? freshWidget.zIndex : 999999,
      idleLabel: freshWidget.idleLabel || 'Talk to {agent}',
      activeLabel: freshWidget.activeLabel || 'Listening (End Call)',
      speakingLabel: freshWidget.speakingLabel || '{agent} Speaking...',
      tooltipText: freshWidget.tooltipText || 'Have a question? Talk with our voice assistant live!',
      tooltipEnabled: freshWidget.tooltipEnabled !== false,
      customCss: freshWidget.customCss || '',
    });
    setIsDirty(false);
  }, [site]);

  const handleChange = (field, value) => {
    setConfig((prev) => {
      const next = { ...prev, [field]: value };
      setIsDirty(true);
      return next;
    });
  };

  const applyPreset = (preset) => {
    setConfig((prev) => ({
      ...prev,
      theme: preset.theme,
      primaryColor: preset.primaryColor,
      gradientEnd: preset.gradientEnd,
      activeColor: preset.activeColor,
      textColor: preset.textColor,
      borderRadius: preset.borderRadius,
    }));
    setIsDirty(true);
  };

  const handleSave = () => {
    if (!site) return;
    onSave({
      ...site,
      widgetConfig: config,
    });
    setIsDirty(false);
  };

  const handleResetToDefault = () => {
    applyPreset(PRESET_THEMES[0]);
    handleChange('position', 'bottom-right');
    handleChange('size', 'standard');
    handleChange('iconType', 'phone');
    handleChange('customCss', '');
  };

  const agentName = site?.agentName || 'Voice Agent';
  const isOrb = config.theme === 'orb';

  // Compute live styling for preview button
  const getButtonStyles = () => {
    const isStateActive = simulatedState === 'listening' || simulatedState === 'speaking';

    let bg = `linear-gradient(135deg, ${config.primaryColor} 0%, ${config.gradientEnd} 100%)`;
    let color = config.textColor;
    let border = 'none';
    let boxShadow = `0 10px 25px -5px ${config.primaryColor}66`;

    if (config.theme === 'cyberpunk') {
      bg = '#090d16';
      color = '#22d3ee';
      border = '1px solid #06b6d4';
      boxShadow = '0 0 20px rgba(6, 182, 212, 0.4)';
    } else if (config.theme === 'minimal') {
      bg = '#ffffff';
      color = '#0f172a';
      border = '1px solid #cbd5e1';
      boxShadow = '0 8px 30px rgba(0, 0, 0, 0.1)';
    }

    if (isStateActive) {
      bg = config.activeColor;
      boxShadow = `0 10px 25px -5px ${config.activeColor}88`;
      color = '#ffffff';
    }

    let padding = '12px 20px';
    let fontSize = '14px';
    if (config.size === 'compact') {
      padding = '8px 14px';
      fontSize = '12px';
    } else if (config.size === 'spacious') {
      padding = '16px 26px';
      fontSize = '16px';
    }
    if (isOrb) {
      padding = '0';
      fontSize = '14px';
    }

    return {
      background: bg,
      color,
      border,
      boxShadow,
      borderRadius: isOrb ? '50%' : `${config.borderRadius}px`,
      padding,
      fontSize,
      width: isOrb ? '56px' : 'auto',
      height: isOrb ? '56px' : 'auto',
      justifyContent: 'center',
    };
  };

  const renderIcon = () => {
    switch (config.iconType) {
      case 'mic':
        return <Mic className="w-4 h-4 shrink-0" />;
      case 'waveform':
        return <Activity className="w-4 h-4 shrink-0" />;
      case 'sparkle':
        return <Sparkles className="w-4 h-4 shrink-0" />;
      case 'bot':
        return <Bot className="w-4 h-4 shrink-0" />;
      case 'phone':
      default:
        return <Phone className="w-4 h-4 shrink-0" />;
    }
  };

  const getLabelText = () => {
    if (isOrb) return '';
    if (simulatedState === 'listening') return config.activeLabel;
    if (simulatedState === 'speaking') {
      return config.speakingLabel.replace('{agent}', agentName);
    }
    return config.idleLabel.replace('{agent}', agentName);
  };

  return (
    <div className="space-y-5 w-full pb-8">
      {/* Header Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <Palette className="w-6 h-6 text-indigo-400" />
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">
                Widget UI Designer & 100% Customizer
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Target Agent: <span className="text-indigo-300 font-semibold">{agentName}</span> ({site?.clientName || site?.businessName})
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetToDefault}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-sm transition-colors cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {isSaving ? 'Saving...' : 'Save Widget UI'}
          </button>
        </div>
      </div>

      {/* Main Split Grid: Controls (Left) vs Real-Time Sandbox Preview (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Configuration Controls */}
        <div className="lg:col-span-7 space-y-4">
          {/* Sub Navigation Tabs */}
          <div className="flex border-b border-slate-800 bg-slate-900/60 p-1 rounded-xl gap-1">
            <button
              onClick={() => setActiveTab('presets')}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'presets'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Presets
            </button>
            <button
              onClick={() => setActiveTab('style')}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'style'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              Colors & Layout
            </button>
            <button
              onClick={() => setActiveTab('content')}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'content'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              Labels & Tooltip
            </button>
            <button
              onClick={() => setActiveTab('css')}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'css'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Code className="w-3.5 h-3.5" />
              Custom CSS
            </button>
          </div>

          {/* TAB 1: CURATED PRESETS */}
          {activeTab === 'presets' && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                <span>Select a Curated Theme Preset</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PRESET_THEMES.map((theme) => {
                  const isSelected = config.theme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => applyPreset(theme)}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer relative ${
                        isSelected
                          ? 'bg-indigo-600/15 border-indigo-500 ring-1 ring-indigo-500 text-white'
                          : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold">{theme.name}</span>
                        {isSelected && <Check className="w-4 h-4 text-indigo-400" />}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                        {theme.desc}
                      </p>
                      <div className="flex items-center gap-1.5 mt-2.5">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/20"
                          style={{ backgroundColor: theme.primaryColor }}
                        />
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/20"
                          style={{ backgroundColor: theme.gradientEnd }}
                        />
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/20"
                          style={{ backgroundColor: theme.activeColor }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: COLORS, SIZING & POSITIONING */}
          {activeTab === 'style' && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-5">
              {/* Position */}
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-2">
                  Screen Placement
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'bottom-right', label: 'Bottom Right' },
                    { id: 'bottom-left', label: 'Bottom Left' },
                    { id: 'top-right', label: 'Top Right' },
                    { id: 'bottom-center', label: 'Bottom Center' },
                  ].map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => handleChange('position', pos.id)}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border transition-all cursor-pointer ${
                        config.position === pos.id
                          ? 'bg-indigo-600/20 border-indigo-500 text-white'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Launcher Icon Selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-2">
                  Launcher Button Icon
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[
                    { id: 'phone', label: 'Handset', icon: Phone },
                    { id: 'mic', label: 'Mic', icon: Mic },
                    { id: 'waveform', label: 'Wave', icon: Activity },
                    { id: 'sparkle', label: 'Sparkle', icon: Sparkles },
                    { id: 'bot', label: 'Bot', icon: Bot },
                  ].map((ic) => {
                    const IconComp = ic.icon;
                    return (
                      <button
                        key={ic.id}
                        type="button"
                        onClick={() => handleChange('iconType', ic.id)}
                        className={`p-2.5 rounded-lg border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                          config.iconType === ic.id
                            ? 'bg-indigo-600/20 border-indigo-500 text-white'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <IconComp className="w-4 h-4" />
                        <span className="text-[10px]">{ic.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sizing & Pulse */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    Button Size
                  </label>
                  <select
                    value={config.size}
                    onChange={(e) => handleChange('size', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="compact">Compact (Mobile friendly)</option>
                    <option value="standard">Standard (Default)</option>
                    <option value="spacious">Spacious (Prominent)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    Audio Pulse Indicator
                  </label>
                  <select
                    value={config.pulseStyle}
                    onChange={(e) => handleChange('pulseStyle', e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="ping">Animated Ping Pulse (Live)</option>
                    <option value="none">Hidden</option>
                  </select>
                </div>
              </div>

              {/* Color Customizers */}
              <div className="border-t border-slate-800/80 pt-4 space-y-3">
                <span className="text-xs font-semibold text-slate-300 block">
                  Color Scheme Customization
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Primary Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={config.primaryColor}
                        onChange={(e) => handleChange('primaryColor', e.target.value)}
                        className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={config.primaryColor}
                        onChange={(e) => handleChange('primaryColor', e.target.value)}
                        className="w-20 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-300"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Gradient End</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={config.gradientEnd}
                        onChange={(e) => handleChange('gradientEnd', e.target.value)}
                        className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={config.gradientEnd}
                        onChange={(e) => handleChange('gradientEnd', e.target.value)}
                        className="w-20 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-300"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Active/Call Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={config.activeColor}
                        onChange={(e) => handleChange('activeColor', e.target.value)}
                        className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={config.activeColor}
                        onChange={(e) => handleChange('activeColor', e.target.value)}
                        className="w-20 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-300"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={config.textColor}
                        onChange={(e) => handleChange('textColor', e.target.value)}
                        className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={config.textColor}
                        onChange={(e) => handleChange('textColor', e.target.value)}
                        className="w-20 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-300"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Border Radius & Offsets Slider */}
              <div className="border-t border-slate-800/80 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-300">Border Radius:</span>
                    <span className="font-mono text-indigo-400">{config.borderRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="9999"
                    step="4"
                    value={config.borderRadius}
                    onChange={(e) => handleChange('borderRadius', Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>Sharp (0px)</span>
                    <span>Pill (9999px)</span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-300">Offset Margin:</span>
                    <span className="font-mono text-indigo-400">{config.bottomOffset}px</span>
                  </div>
                  <input
                    type="range"
                    min="8"
                    max="80"
                    step="2"
                    value={config.bottomOffset}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      handleChange('bottomOffset', val);
                      handleChange('sideOffset', val);
                    }}
                    className="w-full accent-indigo-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LABELS & CALLOUT TOOLTIP */}
          {activeTab === 'content' && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                Custom State Labels
              </h3>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Idle State Label <span className="text-slate-500 font-mono">(use {'{agent}'} for dynamic agent name)</span>
                  </label>
                  <input
                    type="text"
                    value={config.idleLabel}
                    onChange={(e) => handleChange('idleLabel', e.target.value)}
                    placeholder="Talk to {agent}"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      In-Call / Listening Label
                    </label>
                    <input
                      type="text"
                      value={config.activeLabel}
                      onChange={(e) => handleChange('activeLabel', e.target.value)}
                      placeholder="Listening (End Call)"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Agent Speaking Label
                    </label>
                    <input
                      type="text"
                      value={config.speakingLabel}
                      onChange={(e) => handleChange('speakingLabel', e.target.value)}
                      placeholder="{agent} Speaking..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              {/* Greeting Callout Tooltip Bubble */}
              <div className="border-t border-slate-800/80 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">
                      Greeting Callout Tooltip Bubble
                    </span>
                    <p className="text-[11px] text-slate-400">
                      Displays a floating teaser bubble above the call button to boost user engagement.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.tooltipEnabled}
                    onChange={(e) => handleChange('tooltipEnabled', e.target.checked)}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-0 cursor-pointer"
                  />
                </div>

                {config.tooltipEnabled && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1">
                      Callout Message
                    </label>
                    <input
                      type="text"
                      value={config.tooltipText}
                      onChange={(e) => handleChange('tooltipText', e.target.value)}
                      placeholder="Have a question? Talk with our assistant live!"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: 100% MANUAL CUSTOM CSS EDITOR */}
          {activeTab === 'css' && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                    <Code className="w-4 h-4 text-indigo-400" />
                    100% Manual CSS Overrides
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Target classes: <code className="text-indigo-300">.am-widget-btn</code>, <code className="text-indigo-300">.am-widget-tooltip</code>, <code className="text-indigo-300">.am-pulse</code>
                  </p>
                </div>
              </div>

              <textarea
                rows={9}
                value={config.customCss}
                onChange={(e) => handleChange('customCss', e.target.value)}
                placeholder={`.am-widget-btn {
  /* Add your custom styles here */
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.15);
}`}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-xs text-emerald-400 focus:outline-none focus:border-indigo-500 leading-relaxed"
              />

              <p className="text-[11px] text-slate-500">
                Any valid CSS entered here is injected directly into the external website whenever the widget is loaded.
              </p>
            </div>
          )}
        </div>

        {/* Right Column: Live Interactive Sandbox Preview */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-indigo-400" />
                Live Interactive Sandbox
              </span>
              <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/60">
                Instant Updates
              </span>
            </div>

            {/* Simulated State Switcher */}
            <div className="flex bg-slate-950 p-1 rounded-lg gap-1 border border-slate-800">
              {[
                { id: 'idle', label: 'Idle State' },
                { id: 'listening', label: 'In-Call' },
                { id: 'speaking', label: 'Speaking' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSimulatedState(st.id)}
                  className={`flex-1 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                    simulatedState === st.id
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Sandbox Canvas */}
            <div className="relative h-80 rounded-xl bg-slate-950/90 border border-slate-800/80 overflow-hidden flex flex-col justify-between p-4 shadow-inner">
              {/* Fake Website Header Mock */}
              <div className="flex items-center justify-between opacity-30 pointer-events-none">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 rounded bg-slate-600" />
                  <div className="w-20 h-2 rounded bg-slate-600" />
                </div>
                <div className="flex gap-2">
                  <div className="w-12 h-2 rounded bg-slate-700" />
                  <div className="w-12 h-2 rounded bg-slate-700" />
                </div>
              </div>

              {/* Fake Website Content Mock */}
              <div className="space-y-2 opacity-20 pointer-events-none max-w-xs">
                <div className="w-3/4 h-3 rounded bg-slate-600" />
                <div className="w-full h-2 rounded bg-slate-700" />
                <div className="w-5/6 h-2 rounded bg-slate-700" />
              </div>

              {/* Dynamic Injected CSS for Preview */}
              {config.customCss && (
                <style dangerouslySetInnerHTML={{ __html: config.customCss }} />
              )}

              {/* Floating Widget Live Container */}
              <div
                className={`absolute ${
                  config.position === 'bottom-left'
                    ? 'bottom-4 left-4 flex-col items-start'
                    : config.position === 'top-right'
                    ? 'top-4 right-4 flex-col-reverse items-end'
                    : config.position === 'bottom-center'
                    ? 'bottom-4 left-1/2 -translate-x-1/2 flex-col items-center'
                    : 'bottom-4 right-4 flex-col items-end'
                } flex gap-3 z-20 max-w-[calc(100%-2rem)]`}
              >
                {/* Tooltip Callout Mock (smart alignment + directional tail per layout) */}
                {config.tooltipEnabled && config.tooltipText && showSimTooltip && (
                  <div className="relative bg-slate-900 text-slate-100 text-xs font-medium px-3 py-2 rounded-xl border border-slate-700 shadow-xl flex items-center gap-2 max-w-[240px] animate-fade-in">
                    <span className="leading-snug">{config.tooltipText}</span>
                    <button
                      type="button"
                      onClick={() => setShowSimTooltip(false)}
                      className="text-slate-400 hover:text-white text-xs ml-auto cursor-pointer shrink-0"
                    >
                      &times;
                    </button>
                    <span
                      aria-hidden="true"
                      className={`absolute w-2.5 h-2.5 bg-slate-900 border-slate-700 rotate-45 pointer-events-none ${
                        config.position === 'top-right'
                          ? '-top-[6px] right-5 border-t border-l'
                          : config.position === 'bottom-left'
                          ? '-bottom-[6px] left-5 border-b border-r'
                          : config.position === 'bottom-center'
                          ? '-bottom-[6px] left-1/2 -translate-x-1/2 border-b border-r'
                          : '-bottom-[6px] right-5 border-b border-r'
                      }`}
                    />
                  </div>
                )}

                {/* The Widget Button itself */}
                <button
                  type="button"
                  onClick={() =>
                    setSimulatedState((prev) => (prev === 'idle' ? 'listening' : 'idle'))
                  }
                  style={getButtonStyles()}
                  className="am-widget-btn flex items-center gap-2.5 cursor-pointer transition-transform active:scale-95 select-none"
                  title="Click to toggle live simulation"
                >
                  {/* Status Ping Dot */}
                  {config.pulseStyle !== 'none' && (
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        simulatedState === 'speaking'
                          ? 'bg-sky-400'
                          : simulatedState === 'listening'
                          ? 'bg-emerald-400 animate-ping'
                          : 'bg-emerald-400'
                      }`}
                    />
                  )}

                  {/* Icon */}
                  {renderIcon()}

                  {/* Text */}
                  {!isOrb && (
                    <span className="font-semibold">{getLabelText()}</span>
                  )}
                </button>
              </div>
            </div>

            {/* Interactive hint */}
            <p className="text-[11px] text-slate-400 text-center">
              Click the button in the canvas to toggle between <strong>Idle</strong> and <strong>In-Call</strong> states!
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
