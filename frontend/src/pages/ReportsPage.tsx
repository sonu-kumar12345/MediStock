import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { LiquidCard } from '../components/LiquidCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import { createApi } from '../lib/api';
import type { ReportLog } from '../types';

const REPORT_DEFS: Array<{ type: ReportLog['report_type']; title: string; desc: string }> = [
  { type: 'expiry', title: 'Expiry Monitoring Report', desc: 'All expired and near-expiry batches with remaining days & action notes.' },
  { type: 'stock', title: 'Inventory Stock & Valuation', desc: 'Full medicine catalog with valid stock, batch count, and estimated value.' },
  { type: 'low_stock', title: 'Low Stock Reorder Report', desc: 'Medicines at or below minimum threshold ready for supplier purchase orders.' },
  { type: 'fefo', title: 'FEFO Dispatch Priority Plan', desc: 'Active valid batches sorted strictly by earliest expiry date.' },
  { type: 'transactions', title: 'Stock Transaction Ledger', desc: 'Audit trail of stock-in, FEFO dispense, quarantine, and disposal entries.' },
];

export function ReportsPage() {
  const { user, accessToken, isPreviewMode } = useAuth();
  const qc = useQueryClient();
  const api = createApi(accessToken, isPreviewMode, user?.full_name);

  const { data: logs = [] } = useQuery({
    queryKey: ['report-logs', isPreviewMode],
    queryFn: () => api.getReportLogs(),
  });

  const exportMut = useMutation({
    mutationFn: ({ type, format }: { type: ReportLog['report_type']; format: 'pdf' | 'csv' }) =>
      api.exportReport(type, format),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['report-logs'] }),
  });

  return (
    <div className="space-y-4">
      <div className="px-1">
        <div className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: 'var(--accent)' }}>
          Analytics &amp; Exports · Module M7
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight mt-0.5">Reports</h1>
        <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Export branded PDF reports (via FastAPI ReportLab in live mode) or instant CSV spreadsheets.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {REPORT_DEFS.map((r) => (
          <LiquidCard key={r.type} className="p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center mb-3" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                <FileText className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold">{r.title}</h2>
              <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {r.desc}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => exportMut.mutate({ type: r.type, format: 'pdf' })}
                className="flex-1 liquid-btn-primary py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => exportMut.mutate({ type: r.type, format: 'csv' })}
                className="flex-1 liquid-input py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                CSV
              </button>
            </div>
          </LiquidCard>
        ))}
      </div>

      <LiquidCard className="p-5">
        <h2 className="text-sm font-bold mb-3">Export History</h2>
        <div className="divide-y text-xs" style={{ borderColor: 'var(--divider)' }}>
          {logs.map((l) => (
            <div key={l.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <StatusBadge tone="accent" label={l.file_format.toUpperCase()} />
                <span className="font-semibold capitalize">{l.report_type.replace('_', ' ')} report</span>
              </div>
              <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {new Date(l.created_at).toLocaleString()}
              </span>
            </div>
          ))}
          {logs.length === 0 && (
            <div className="py-6 text-center" style={{ color: 'var(--text-muted)' }}>
              No reports exported yet.
            </div>
          )}
        </div>
      </LiquidCard>
    </div>
  );
}
