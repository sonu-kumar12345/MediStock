import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Layers } from 'lucide-react';
import { LiquidCard } from '../components/LiquidCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import { createApi } from '../lib/api';
import type { FefoPreviewResponse } from '../types';

export function TransactionsPage() {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<'dispense' | 'intake' | 'ledger'>(
    (searchParams.get('tab') as 'dispense' | 'intake' | 'ledger') || 'dispense'
  );
  const { user, accessToken, isPreviewMode } = useAuth();
  const qc = useQueryClient();
  const api = createApi(accessToken, isPreviewMode, user?.full_name);

  const { data: meds = [] } = useQuery({
    queryKey: ['medicines-palette', isPreviewMode],
    queryFn: () => api.getMedicines(),
  });
  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', isPreviewMode],
    queryFn: () => api.getSuppliers(),
  });
  const { data: transactions = [] } = useQuery({
    queryKey: ['transactions', isPreviewMode],
    queryFn: () => api.getTransactions(),
  });

  // FEFO Dispense state
  const [medId, setMedId] = useState('');
  const [qty, setQty] = useState(20);
  const [dept, setDept] = useState('OPD Pharmacy Counter');
  const [note, setNote] = useState('');
  const [preview, setPreview] = useState<FefoPreviewResponse | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'safe' | 'danger'; msg: string } | null>(null);

  // Stock-in state
  const [inForm, setInForm] = useState({
    medicine_id: '',
    supplier_id: '',
    batch_number: '',
    quantity_received: 100,
    manufacturing_date: new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10),
    expiry_date: new Date(Date.now() + 540 * 86_400_000).toISOString().slice(0, 10),
    purchase_price: 0,
    expired_policy: 'quarantine' as 'quarantine' | 'reject',
  });

  const handlePreview = async () => {
    setFeedback(null);
    setPreview(null);
    try {
      const targetId = medId || meds[0]?.id;
      if (!targetId) throw new Error('Select a medicine first.');
      const res = await api.previewFefo(targetId, qty);
      setPreview(res);
    } catch (err) {
      setFeedback({ tone: 'danger', msg: err instanceof Error ? err.message : 'Preview failed.' });
    }
  };

  const dispenseMut = useMutation({
    mutationFn: () =>
      api.dispenseFefo({
        medicine_id: medId || meds[0]?.id || '',
        quantity: qty,
        recipient_or_department: dept,
        reference_note: note,
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['medicines'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['alerts'] });
      setPreview(null);
      setFeedback({
        tone: 'safe',
        msg: `Dispensed ${qty} units of ${res.medicine_name} using ${res.allocations.length} FEFO batch(es).`,
      });
    },
    onError: (err) => setFeedback({ tone: 'danger', msg: err instanceof Error ? err.message : 'Dispense failed.' }),
  });

  const intakeMut = useMutation({
    mutationFn: () => api.intakeBatch({ ...inForm, medicine_id: inForm.medicine_id || meds[0]?.id || '' }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setFeedback({ tone: 'safe', msg: res.message });
      setInForm((f) => ({ ...f, batch_number: '' }));
    },
    onError: (err) => setFeedback({ tone: 'danger', msg: err instanceof Error ? err.message : 'Stock-in failed.' }),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <div className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: 'var(--accent)' }}>
            Stock Movement · Modules M5 &amp; M6
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight mt-0.5">Stock In / Out</h1>
        </div>
        <div className="inline-flex p-1 rounded-full liquid-glass gap-0.5">
          {[
            ['dispense', 'FEFO Dispense'],
            ['intake', 'Stock In'],
            ['ledger', 'Ledger'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setFeedback(null);
                setTab(id as 'dispense' | 'intake' | 'ledger');
              }}
              className="px-4 py-1.5 rounded-full text-xs font-semibold transition-all"
              style={
                tab === id
                  ? { background: 'var(--pill-active)', color: 'var(--pill-active-fg)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className="rounded-2xl px-4 py-3 text-xs font-semibold"
          style={{
            background: feedback.tone === 'safe' ? 'var(--safe-soft)' : 'var(--danger-soft)',
            color: feedback.tone === 'safe' ? 'var(--safe)' : 'var(--danger)',
          }}
        >
          {feedback.msg}
        </div>
      )}

      {tab === 'dispense' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <LiquidCard className="p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ArrowUpRight className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <h2 className="text-base font-bold">FEFO Stock-Out Request</h2>
            </div>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Automatically selects earliest expiring active non-expired batches and skips expired or quarantined stock.
            </p>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Medicine</label>
                <select
                  value={medId || meds[0]?.id || ''}
                  onChange={(e) => {
                    setMedId(e.target.value);
                    setPreview(null);
                  }}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                >
                  {meds.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.generic_name} ({m.strength}) — {m.valid_quantity} valid
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Quantity</label>
                  <input
                    type="number"
                    min="1"
                    value={qty}
                    onChange={(e) => {
                      setQty(Number(e.target.value));
                      setPreview(null);
                    }}
                    className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Department / Recipient</label>
                  <input
                    value={dept}
                    onChange={(e) => setDept(e.target.value)}
                    className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Reference Note</label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Prescription ID or ward transfer note"
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handlePreview}
                  className="flex-1 py-2.5 rounded-full text-xs font-semibold liquid-input"
                >
                  Preview FEFO Split
                </button>
                <button
                  type="button"
                  disabled={!preview || dispenseMut.isPending}
                  onClick={() => dispenseMut.mutate()}
                  className="flex-1 liquid-btn-primary py-2.5 rounded-full text-xs font-semibold disabled:opacity-50"
                >
                  {dispenseMut.isPending ? 'Dispensing...' : 'Confirm Dispense'}
                </button>
              </div>
            </div>
          </LiquidCard>

          <LiquidCard strong className="p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <h2 className="text-base font-bold">Allocation Plan Preview</h2>
            </div>
            {!preview ? (
              <div className="py-16 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Click <strong>Preview FEFO Split</strong> to see the exact batch-by-batch deduction before confirming.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    Valid available: <strong className="tabular-nums">{preview.available_valid_stock}</strong>
                  </span>
                  <span>
                    After dispense: <strong className="tabular-nums">{preview.remaining_after_dispense}</strong>
                  </span>
                </div>
                {preview.will_trigger_low_stock && (
                  <StatusBadge tone="warning" label="Will trigger Low Stock alert" dot />
                )}
                <div className="space-y-2">
                  {preview.allocations.map((line, i) => (
                    <div
                      key={line.batch_id}
                      className="rounded-2xl p-3.5 border flex items-center justify-between gap-3"
                      style={{ background: 'var(--input-bg)', borderColor: 'var(--glass-border)' }}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                            #{i + 1}
                          </span>
                          <span className="font-mono text-xs font-bold">{line.batch_number}</span>
                        </div>
                        <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                          Exp {line.expiry_date} · {line.quantity_after} left after ({line.new_status})
                        </div>
                      </div>
                      <span className="text-lg font-extrabold tabular-nums" style={{ color: 'var(--accent)' }}>
                        −{line.quantity_deducted}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 text-xs font-medium pt-1" style={{ color: 'var(--safe)' }}>
                  <CheckCircle2 className="w-4 h-4" />
                  Expired &amp; quarantined batches safely excluded.
                </div>
              </div>
            )}
          </LiquidCard>
        </div>
      )}

      {tab === 'intake' && (
        <LiquidCard className="p-6 max-w-2xl">
          <div className="flex items-center gap-2 mb-4">
            <ArrowDownLeft className="w-5 h-5" style={{ color: 'var(--safe)' }} />
            <h2 className="text-base font-bold">Stock-In / New Batch Receipt</h2>
          </div>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              intakeMut.mutate();
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Medicine</label>
                <select
                  value={inForm.medicine_id || meds[0]?.id || ''}
                  onChange={(e) => setInForm({ ...inForm, medicine_id: e.target.value })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                >
                  {meds.map((m) => (
                    <option key={m.id} value={m.id}>{m.generic_name} ({m.strength})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Supplier</label>
                <select
                  value={inForm.supplier_id}
                  onChange={(e) => setInForm({ ...inForm, supplier_id: e.target.value })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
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
                  value={inForm.batch_number}
                  onChange={(e) => setInForm({ ...inForm, batch_number: e.target.value })}
                  placeholder="B-26-550"
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Quantity Received *</label>
                <input
                  required
                  type="number"
                  min="1"
                  value={inForm.quantity_received}
                  onChange={(e) => setInForm({ ...inForm, quantity_received: Number(e.target.value) })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Manufacturing Date *</label>
                <input
                  required
                  type="date"
                  value={inForm.manufacturing_date}
                  onChange={(e) => setInForm({ ...inForm, manufacturing_date: e.target.value })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Expiry Date *</label>
                <input
                  required
                  type="date"
                  value={inForm.expiry_date}
                  onChange={(e) => setInForm({ ...inForm, expiry_date: e.target.value })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
            <button type="submit" disabled={intakeMut.isPending} className="liquid-btn-primary px-6 py-2.5 rounded-full text-xs font-semibold">
              {intakeMut.isPending ? 'Recording...' : 'Validate & Add Stock'}
            </button>
          </form>
        </LiquidCard>
      )}

      {tab === 'ledger' && (
        <LiquidCard className="p-5 overflow-x-auto">
          <table className="w-full text-sm min-w-[740px]">
            <thead>
              <tr className="text-left text-[11px] font-bold uppercase tracking-wider border-b" style={{ color: 'var(--text-muted)', borderColor: 'var(--divider)' }}>
                <th className="py-2.5 pr-4">Time</th>
                <th className="py-2.5 pr-4">Type</th>
                <th className="py-2.5 pr-4">Medicine</th>
                <th className="py-2.5 pr-4">Batch #</th>
                <th className="py-2.5 pr-4 text-right">Qty</th>
                <th className="py-2.5 pr-4">Department</th>
                <th className="py-2.5">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--divider)' }}>
              {transactions.map((t) => (
                <tr key={t.id} className="hover:bg-[var(--row-hover)]">
                  <td className="py-3 pr-4 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {new Date(t.created_at).toLocaleString()}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge
                      tone={t.transaction_type === 'stock_in' ? 'safe' : t.transaction_type === 'stock_out' ? 'accent' : 'danger'}
                      label={t.transaction_type.replace('_', ' ')}
                    />
                  </td>
                  <td className="py-3 pr-4 font-semibold">{t.medicine_name}</td>
                  <td className="py-3 pr-4 font-mono text-xs">{t.batch_number}</td>
                  <td className="py-3 pr-4 text-right font-bold tabular-nums">{t.quantity}</td>
                  <td className="py-3 pr-4 text-xs">{t.recipient_or_department || '—'}</td>
                  <td className="py-3 text-xs" style={{ color: 'var(--text-muted)' }}>{t.reference_note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </LiquidCard>
      )}
    </div>
  );
}
