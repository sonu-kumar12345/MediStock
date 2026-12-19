import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import type { ColorMode } from '../types';

export function ModeToggle({ compact = false }: { compact?: boolean }) {
  const { modePreference, resolvedMode, setModePreference, toggleMode } = useTheme();

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleMode}
        title={`Switch to ${resolvedMode === 'dark' ? 'light' : 'dark'} mode`}
        className="w-9 h-9 rounded-full liquid-glass flex items-center justify-center hover:scale-105 transition-transform"
        style={{ color: 'var(--text-primary)' }}
      >
        {resolvedMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>
    );
  }

  const options: Array<{ value: ColorMode; label: string; icon: typeof Sun }> = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div className="inline-flex items-center p-1 rounded-full liquid-glass gap-0.5">
      {options.map(({ value, label, icon: Icon }) => {
        const active = modePreference === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => setModePreference(value)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all"
            style={
              active
                ? { background: 'var(--pill-active)', color: 'var(--pill-active-fg)' }
                : { color: 'var(--text-muted)' }
            }
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
