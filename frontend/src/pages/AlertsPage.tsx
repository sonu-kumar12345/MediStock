import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCircle2, Mail, MessageSquare, RefreshCw } from 'lucide-react';
import { LiquidCard } from '../components/LiquidCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import { createApi } from '../lib/api';

export function AlertsPage() {
  const [tab, setTab] = useState<'active' | 'dispatch'>('active');
  const [scanMsg, setScanMsg] = useState('');
  const { user, accessToken, isPreviewMode } = useAuth();
  const qc = useQueryClient();
  const api = createApi(accessToken, isPreviewMode, user?.full_name);

  const { data: alerts = [] } = useQuery({
    queryKey: ['alerts', isPreviewMode],
    queryFn: () => api.getAlerts(),
  });

  const scanMut = useMutation({
    mutationFn: () => api.runAlertScan(),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['alerts'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setScanMsg(`Scanned ${res.scanned_batches} batches · ${res.new_alerts_created} new alert(s) logged.`);
    },
  });

  const resolveMut = useMutation({
    mutationFn: (id: string) => api.resolveAlert(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['alerts'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const activeAlerts = alerts.filter((a) => !a.is_resolved);
  const dispatchLogs = alerts.filter((a) => a.channel === 'email_sim' || a.channel === 'sms_sim');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <div className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: 'var(--accent)' }}>
            Notifications · Modules M3 &amp; M4
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight mt-0.5">Alerts</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-full liquid-glass gap-0.5">
            <button
              type="button"
              onClick={() => setTab('active')}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold"
              style={tab === 'active' ? { background: 'var(--pill-active)', color: 'var(--pill-active-fg)' } : { color: 'var(--text-secondary)' }}
            >
              Active ({activeAlerts.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('dispatch')}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold"
              style={tab === 'dispatch' ? { background: 'var(--pill-active)', color: 'var(--pill-active-fg)' } : { color: 'var(--text-secondary)' }}
            >
              Email / SMS Log ({dispatchLogs.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => scanMut.mutate()}
            disabled={scanMut.isPending}
            className="liquid-btn-primary px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanMut.isPending ? 'animate-spin' : ''}`} />
            Run Alert Scan
          </button>
        </div>
      </div>

      {scanMsg && (
        <div className="rounded-2xl px-4 py-3 text-xs font-semibold" style={{ background: 'var(--safe-soft)', color: 'var(--safe)' }}>
          {scanMsg}
        </div>
      )}

      {tab === 'active' ? (
        <div className="space-y-2.5">
          {activeAlerts.map((a) => (
            <LiquidCard key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <span
                  className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
                  style={{
                    background: a.severity === 'critical' ? 'var(--danger-soft)' : 'var(--warning-soft)',
                    color: a.severity === 'critical' ? 'var(--danger)' : 'var(--warning)',
                  }}
                >
                  <Bell className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm">{a.medicine_name}</span>
                    <StatusBadge tone={a.severity === 'critical' ? 'danger' : 'warning'} label={a.alert_type.replace('_', ' ')} dot />
                    <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                      {a.batch_number}
                    </span>
                  </div>
                  <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                    {a.message}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => resolveMut.mutate(a.id)}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold liquid-input inline-flex items-center gap-1.5 shrink-0"
              >
                <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--safe)' }} />
                Resolve
              </button>
            </LiquidCard>
          ))}
          {activeAlerts.length === 0 && (
            <LiquidCard className="p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              All clear — no unresolved alerts right now.
            </LiquidCard>
          )}
        </div>
      ) : (
        <LiquidCard className="p-5 overflow-x-auto">
          <div className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
            Simulated Email &amp; SMS dispatch log (no external gateway required for demo).
          </div>
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="text-left text-[11px] font-bold uppercase tracking-wider border-b" style={{ color: 'var(--text-muted)', borderColor: 'var(--divider)' }}>
                <th className="py-2.5 pr-4">Channel</th>
                <th className="py-2.5 pr-4">Recipient</th>
                <th className="py-2.5 pr-4">Message</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--divider)' }}>
              {dispatchLogs.map((l) => (
                <tr key={l.id} className="hover:bg-[var(--row-hover)]">
                  <td className="py-3 pr-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                      {l.channel === 'email_sim' ? (
                        <Mail className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} />
                      )}
                      {l.channel === 'email_sim' ? 'Email' : 'SMS'}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs">{l.recipient}</td>
                  <td className="py-3 pr-4 text-xs" style={{ color: 'var(--text-secondary)' }}>{l.message}</td>
                  <td className="py-3 pr-4"><StatusBadge tone="safe" label="Simulated Sent" dot /></td>
                  <td className="py-3 text-right text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {new Date(l.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </LiquidCard>
      )}
    </div>
  );
}
