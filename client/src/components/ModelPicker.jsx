import React, { useState, useEffect } from 'react';

const CUSTOM_SENTINEL = '__custom__';

/**
 * Reusable preset dropdown + custom model name input.
 * Allows selecting a recommended free-tier model or typing any custom model ID.
 */
export default function ModelPicker({
  label,
  value = '',
  onChange,
  presets = [],
  placeholder = 'e.g. gemini-4-live',
  allowEmpty = false,
  emptyLabel = 'Inherit from Global / .env',
  helperText = '',
  disabled = false,
}) {
  const normalizedVal = (value || '').trim();
  const isKnownPreset = presets.some((p) => p.id === normalizedVal);
  const [customMode, setCustomMode] = useState(Boolean(normalizedVal && !isKnownPreset));

  useEffect(() => {
    const val = (value || '').trim();
    if (val && !presets.some((p) => p.id === val)) {
      setCustomMode(true);
    }
  }, [value, presets]);

  const selectValue = customMode
    ? CUSTOM_SENTINEL
    : !normalizedVal && allowEmpty
    ? ''
    : isKnownPreset
    ? normalizedVal
    : CUSTOM_SENTINEL;

  const handleSelectChange = (e) => {
    const next = e.target.value;
    if (next === CUSTOM_SENTINEL) {
      setCustomMode(true);
      if (isKnownPreset) {
        onChange('');
      }
      return;
    }
    setCustomMode(false);
    onChange(next);
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <label className="block text-xs font-medium text-slate-300">
          {label}
        </label>
      )}
      <select
        value={selectValue}
        onChange={handleSelectChange}
        disabled={disabled}
        className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none cursor-pointer font-mono disabled:opacity-50"
      >
        {allowEmpty && (
          <option value="" className="bg-slate-900 text-slate-300">
            {emptyLabel}
          </option>
        )}
        {presets.map((p) => (
          <option key={p.id} value={p.id} className="bg-slate-900 text-slate-100">
            {p.label}
          </option>
        ))}
        <option value={CUSTOM_SENTINEL} className="bg-slate-900 text-indigo-300">
          Custom model name...
        </option>
      </select>

      {customMode && (
        <input
          type="text"
          value={value || ''}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder={placeholder}
          disabled={disabled}
          className="w-full bg-slate-950 border border-indigo-500/50 focus:border-indigo-500 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-600 font-mono focus:outline-none disabled:opacity-50"
        />
      )}

      {helperText && (
        <p className="text-[11px] text-slate-500 leading-snug">{helperText}</p>
      )}
    </div>
  );
}
