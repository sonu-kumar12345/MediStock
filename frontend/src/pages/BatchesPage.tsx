import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, QrCode, ScanLine, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { useConfirm } from '../components/ConfirmDialog';
import { LiquidCard } from '../components/LiquidCard';
import { Modal } from '../components/Modal';
import { QrLabelModal } from '../components/QrLabelModal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/AuthContext';
import { createApi } from '../lib/api';
import type { MedicineBatch } from '../types';

export function BatchesPage() {
  const [searchParams] = useSearchParams();
  const { user, accessToken, isPreviewMode } = useAuth();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const toastNotify = useToast();
  const api = createApi(accessToken, isPreviewMode, user?.full_name);

  const [search, setSearch] = useState('');
  const [expiryFilter, setExpiryFilter] = useState(searchParams.get('expiry') || '');
  const [scanOpen, setScanOpen] = useState(false);
  const [labelBatch, setLabelBatch] = useState<MedicineBatch | null>(null);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [toast, setToast] = useState<{ tone: 'safe' | 'warning' | 'danger'; msg: string } | null>(null);

  const [form, setForm] = useState({
    medicine_id: '',
    supplier_id: '',
    batch_number: '',
    barcode_qr: '',
    quantity_received: 50,
    manufacturing_date: new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10),
    expiry_date: new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10),
    purchase_price: 0,
    expired_policy: 'quarantine' as 'quarantine' | 'reject',
  });

  const { data: batches = [] } = useQuery({
    queryKey: ['batches', isPreviewMode, search, expiryFilter],
    queryFn: () => api.getBatches({ search, expiry_filter: expiryFilter }),
  });

  const { data: meds = [] } = useQuery({
    queryKey: ['medicines-palette', isPreviewMode],
    queryFn: () => api.getMedicines(),
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', isPreviewMode],
    queryFn: () => api.getSuppliers(),
  });

  const intakeMut = useMutation({
    mutationFn: () => api.intakeBatch(form),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['alerts'] });
      setToast({
        tone: res.intake_action === 'quarantine' ? 'warning' : 'safe',
        msg: res.message,
      });
      setIntakeOpen(false);
    },
    onError: (err) => {
      setToast({ tone: 'danger', msg: err instanceof Error ? err.message : 'Intake failed.' });
    },
  });

  const actMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'quarantine' | 'dispose' | 'restore' }) =>
      api.batchAction(id, action),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
      toastNotify(
        vars.action === 'dispose'
          ? 'Batch disposed and logged in the audit ledger.'
          : vars.action === 'quarantine'
            ? 'Batch moved to Quarantine.'
            : 'Batch restored to active stock.',
        vars.action === 'dispose' ? 'warning' : 'safe'
      );
    },
    onError: (err) => toastNotify(err instanceof Error ? err.message : 'Batch action failed.', 'danger'),
  });

  const handleScanDetected = async (code: string) => {
    setSearch(code);
    try {
      const res = await api.lookupCode(code);
      const label =
        res.match_type === 'batch'
          ? `Matched batch ${res.batch.batch_number} (${res.batch.medicine_name})`
          : `Matched medicine ${res.medicine.generic_name}`;
      toastNotify(label, 'safe');
      setToast({ tone: 'safe', msg: `${label} — filtered below.` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : `No match for "${code}".`;
      toastNotify(msg, 'warning');
      setToast({ tone: 'warning', msg });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <div className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: 'var(--accent)' }}>
            Batches &amp; Scanner · Modules M2, M3, M5
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight mt-0.5">Batches</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setScanOpen(true)}
            className="px-4 py-2 rounded-full liquid-glass text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ScanLine className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            Scan Barcode / QR
          </button>
          <button
            type="button"
            onClick={() => {
              setForm((f) => ({ ...f, medicine_id: f.medicine_id || meds[0]?.id || '' }));
              setIntakeOpen(true);
            }}
            className="liquid-btn-primary px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Receive batch
          </button>
        </div>
      </div>

      {toast && (
        <div
          className="rounded-2xl px-4 py-3 text-xs font-semibold flex items-center justify-between"
          style={{
            background: toast.tone === 'safe' ? 'var(--safe-soft)' : toast.tone === 'warning' ? 'var(--warning-soft)' : 'var(--danger-soft)',
            color: toast.tone === 'safe' ? 'var(--safe)' : toast.tone === 'warning' ? 'var(--warning)' : 'var(--danger)',
          }}
        >
          <span>{toast.msg}</span>
          <button type="button" onClick={() => setToast(null)} className="underline ml-4">Dismiss</button>
        </div>
      )}

      <LiquidCard className="p-4 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by batch #, medicine, QR code or supplier..."
            className="liquid-input w-full rounded-full pl-10 pr-4 py-2 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            ['', 'All'],
            ['expired', 'Expired'],
            ['near_expiry', 'Near Expiry'],
            ['safe', 'Safe'],
          ].map(([val, label]) => (
            <button
              key={val || 'all'}
              type="button"
              onClick={() => setExpiryFilter(val)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold"
              style={
                expiryFilter === val
                  ? { background: 'var(--pill-active)', color: 'var(--pill-active-fg)' }
                  : { background: 'var(--input-bg)', color: 'var(--text-secondary)' }
              }
            >
              {label}
            </button>
          ))}
        </div>
      </LiquidCard>

      <LiquidCard className="p-5 overflow-x-auto">
        <table className="w-full text-sm min-w-[820px]">
          <thead>
            <tr className="text-left text-[11px] font-bold uppercase tracking-wider border-b" style={{ color: 'var(--text-muted)', borderColor: 'var(--divider)' }}>
              <th className="py-2.5 pr-4">Batch #</th>
              <th className="py-2.5 pr-4">Medicine</th>
              <th className="py-2.5 pr-4">Supplier</th>
              <th className="py-2.5 pr-4">Mfg / Exp</th>
              <th className="py-2.5 pr-4 text-right">Qty</th>
              <th className="py-2.5 pr-4">Status</th>
              <th className="py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--divider)' }}>
            {batches.map((b) => (
              <tr key={b.id} className="hover:bg-[var(--row-hover)] transition-colors">
                <td className="py-3 pr-4">
                  <div className="font-mono text-xs font-bold">{b.batch_number}</div>
                  <div className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {b.barcode_qr || '—'}
                  </div>
                </td>
                <td className="py-3 pr-4">
                  <div className="font-semibold">{b.medicine_name}</div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {b.category}
                  </div>
                </td>
                <td className="py-3 pr-4 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {b.supplier_name || '—'}
                </td>
                <td className="py-3 pr-4 text-xs tabular-nums">
                  <div>{b.expiry_date}</div>
                  <div style={{ color: 'var(--text-muted)' }}>Mfg {b.manufacturing_date}</div>
                </td>
                <td className="py-3 pr-4 text-right font-bold tabular-nums">
                  {b.quantity_remaining}
                  <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                    /{b.quantity_received}
                  </span>
                </td>
                <td className="py-3 pr-4">
                  <StatusBadge
                    tone={
                      b.status === 'quarantined' || b.expiry_status === 'expired'
                        ? 'danger'
                        : b.status === 'depleted'
                          ? 'neutral'
                          : b.expiry_status === 'near_expiry'
                            ? 'warning'
                            : 'safe'
                    }
                    label={
                      b.status === 'quarantined'
                        ? 'Quarantined'
                        : b.status === 'depleted'
                          ? 'Depleted'
                          : b.days_to_expiry < 0
                            ? `${Math.abs(b.days_to_expiry)}d expired`
                            : `${b.days_to_expiry}d left`
                    }
                    dot
                  />
                </td>
                <td className="py-3 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setLabelBatch(b)}
                      className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)]"
                      title="Print QR label"
                    >
                      <QrCode className="w-4 h-4" />
                    </button>
                    {b.status === 'active' && b.quantity_remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => actMut.mutate({ id: b.id, action: 'quarantine' })}
                        className="p-1.5 rounded-xl hover:bg-[var(--warning-soft)]"
                        style={{ color: 'var(--warning)' }}
                        title="Quarantine batch"
                      >
                        <ShieldAlert className="w-4 h-4" />
                      </button>
                    )}
                    {b.quantity_remaining > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirm({
                            title: 'Dispose batch?',
                            description: `This will permanently zero out all ${b.quantity_remaining} remaining unit(s) of ${b.medicine_name} and log a disposal record.`,
                            detail: `Batch: ${b.batch_number} · Exp: ${b.expiry_date}`,
                            confirmLabel: 'Dispose batch',
                            cancelLabel: 'Keep batch',
                            tone: 'danger',
                          });
                          if (ok) actMut.mutate({ id: b.id, action: 'dispose' });
                        }}
                        className="p-1.5 rounded-xl hover:bg-[var(--danger-soft)]"
                        style={{ color: 'var(--danger)' }}
                        title="Dispose batch"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </LiquidCard>

      <BarcodeScannerModal open={scanOpen} onClose={() => setScanOpen(false)} onDetected={handleScanDetected} />
      <QrLabelModal batch={labelBatch} onClose={() => setLabelBatch(null)} />

      {/* Batch Intake Modal (Activity Diagram 3.5) */}
      <Modal
        open={intakeOpen}
        onClose={() => setIntakeOpen(false)}
        title="Receive Medicine Batch"
        subtitle="Validates manufacturing/expiry dates; already-expired batches are flagged for quarantine or rejection."
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            intakeMut.mutate();
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold block mb-1">Medicine *</label>
              <select
                required
                value={form.medicine_id}
                onChange={(e) => setForm({ ...form, medicine_id: e.target.value })}
                className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
              >
                <option value="">Select medicine</option>
                {meds.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.generic_name} ({m.strength})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Supplier</label>
              <select
                value={form.supplier_id}
                onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
                className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
              >
                <option value="">Direct / Optional</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.company_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Batch Number *</label>
              <input
                required
                value={form.batch_number}
                onChange={(e) => setForm({ ...form, batch_number: e.target.value })}
                placeholder="B-26-999"
                className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Quantity Received *</label>
              <input
                required
                type="number"
                min="1"
                value={form.quantity_received}
                onChange={(e) => setForm({ ...form, quantity_received: Number(e.target.value) })}
                className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Manufacturing Date *</label>
              <input
                required
                type="date"
                value={form.manufacturing_date}
                onChange={(e) => setForm({ ...form, manufacturing_date: e.target.value })}
                className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Expiry Date *</label>
              <input
                required
                type="date"
                value={form.expiry_date}
                onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
                className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold block mb-1">If batch arrives already expired</label>
            <select
              value={form.expired_policy}
              onChange={(e) => setForm({ ...form, expired_policy: e.target.value as 'quarantine' | 'reject' })}
              className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
            >
              <option value="quarantine">Quarantine batch &amp; log QA alert</option>
              <option value="reject">Reject intake immediately</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setIntakeOpen(false)} className="px-4 py-2 rounded-full text-xs font-semibold liquid-input">
              Cancel
            </button>
            <button type="submit" disabled={intakeMut.isPending} className="liquid-btn-primary px-5 py-2 rounded-full text-xs font-semibold">
              {intakeMut.isPending ? 'Validating...' : 'Validate & Receive'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
