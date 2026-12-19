import React, { createContext, useContext, useEffect, useState } from 'react';
import type { ColorMode } from '../types';

interface ThemeContextValue {
  modePreference: ColorMode;
  resolvedMode: 'light' | 'dark';
  setModePreference: (mode: ColorMode) => void;
  toggleMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = 'medistock_color_mode';

function resolveMode(pref: ColorMode): 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') return pref;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [modePreference, setModePreferenceState] = useState<ColorMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEY) as ColorMode | null;
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
  });

  const [resolvedMode, setResolvedMode] = useState<'light' | 'dark'>(() => resolveMode(modePreference));

  useEffect(() => {
    const apply = (pref: ColorMode) => {
      const next = resolveMode(pref);
      setResolvedMode(next);
      document.documentElement.setAttribute('data-mode', next);
      document.documentElement.setAttribute('data-mode-pref', pref);
    };

    apply(modePreference);
    localStorage.setItem(STORAGE_KEY, modePreference);

    if (modePreference !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => apply('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [modePreference]);

  const setModePreference = (mode: ColorMode) => setModePreferenceState(mode);
  const toggleMode = () => setModePreferenceState(resolvedMode === 'dark' ? 'light' : 'dark');

  return (
    <ThemeContext.Provider value={{ modePreference, resolvedMode, setModePreference, toggleMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
