import { HeartPulse } from 'lucide-react';

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 liquid-btn-primary"
        aria-hidden="true"
      >
        <HeartPulse className="w-5 h-5" strokeWidth={2.2} />
      </div>
      {!compact && (
        <div className="leading-tight min-w-0">
          <div className="text-sm font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            MediStock
          </div>
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            Expiry &amp; Stock Monitor
          </div>
        </div>
      )}
    </div>
  );
}
