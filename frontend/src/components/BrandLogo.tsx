import { HeartPulse } from 'lucide-react';

export function BrandLogo({
  compact = false,
  name,
  subtitle,
}: {
  compact?: boolean;
  name?: string;
  subtitle?: string;
}) {
  const displayName = name?.trim() || 'MediStock';
  const displaySubtitle =
    subtitle ?? (name?.trim() ? 'Powered by MediStock' : 'Expiry & Stock Monitor');

  return (
    <div className="flex items-center gap-2.5 select-none max-w-[240px]">
      <div
        className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 liquid-btn-primary"
        aria-hidden="true"
      >
        <HeartPulse className="w-5 h-5" strokeWidth={2.2} />
      </div>
      {!compact && (
        <div className="leading-tight min-w-0">
          <div className="text-sm font-extrabold tracking-tight truncate" style={{ color: 'var(--text-primary)' }}>
            {displayName}
          </div>
          <div className="text-[11px] font-medium truncate" style={{ color: 'var(--text-muted)' }}>
            {displaySubtitle}
          </div>
        </div>
      )}
    </div>
  );
}
