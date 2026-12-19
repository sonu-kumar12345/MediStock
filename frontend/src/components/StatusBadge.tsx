type Tone = 'safe' | 'warning' | 'danger' | 'neutral' | 'accent';

const TONE_MAP: Record<Tone, { bg: string; color: string }> = {
  safe: { bg: 'var(--safe-soft)', color: 'var(--safe)' },
  warning: { bg: 'var(--warning-soft)', color: 'var(--warning)' },
  danger: { bg: 'var(--danger-soft)', color: 'var(--danger)' },
  accent: { bg: 'var(--accent-soft)', color: 'var(--accent)' },
  neutral: { bg: 'rgba(100,116,139,0.14)', color: 'var(--text-secondary)' },
};

export function StatusBadge({
  tone = 'neutral',
  label,
  dot = false,
}: {
  tone?: Tone;
  label: string;
  dot?: boolean;
}) {
  const s = TONE_MAP[tone];
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap"
      style={{ background: s.bg, color: s.color }}
    >
      {dot && <span className="w-1.5 h-1.5 rounded-full" style={{ background: s.color }} />}
      {label}
    </span>
  );
}
