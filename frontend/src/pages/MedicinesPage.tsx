import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, Eye, Plus, Search, Trash2 } from 'lucide-react';
import { useConfirm } from '../components/ConfirmDialog';
import { LiquidCard } from '../components/LiquidCard';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/AuthContext';
import { createApi } from '../lib/api';
import type { Medicine } from '../types';

const CATEGORIES = ['Cardiovascular', 'Antibiotic', 'Analgesic', 'Respiratory', 'Vitamin', 'Antidiabetic', 'Gastro'];

export function MedicinesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, accessToken, isPreviewMode } = useAuth();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const toastNotify = useToast();
  const api = createApi(accessToken, isPreviewMode, user?.full_name);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [stockFilter, setStockFilter] = useState(searchParams.get('stock') || '');
  const [editing, setEditing] = useState<Partial<Medicine> | null>(null);
  const [viewing, setViewing] = useState<Medicine | null>(null);
  const [formErr, setFormErr] = useState('');

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setEditing({ category: 'Cardiovascular', dosage_form: 'Tablet', min_stock_threshold: 50, unit_price: 0 });
      searchParams.delete('add');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const { data: medicines = [], isLoading } = useQuery({
    queryKey: ['medicines', isPreviewMode, search, category, stockFilter],
    queryFn: () => api.getMedicines({ search, category, stock_filter: stockFilter }),
  });

  const { data: detailBatches = [] } = useQuery({
    queryKey: ['medicine-batches', isPreviewMode, viewing?.id],
    queryFn: () => api.getBatches({ medicine_id: viewing!.id }),
    enabled: Boolean(viewing),
  });

  const saveMut = useMutation({
    mutationFn: (payload: Partial<Medicine>) =>
      payload.id ? api.updateMedicine(payload.id, payload) : api.createMedicine(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medicines'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['medicines-palette'] });
      setEditing(null);
      setFormErr('');
    },
    onError: (err) => setFormErr(err instanceof Error ? err.message : 'Save failed.'),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => api.deleteMedicine(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medicines'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      toastNotify('Medicine removed from catalog.', 'warning');
    },
    onError: (err) => toastNotify(err instanceof Error ? err.message : 'Delete failed.', 'danger'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <div className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: 'var(--accent)' }}>
            Catalog · Module M1
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight mt-0.5">Medicines</h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormErr('');
            setEditing({ category: 'Cardiovascular', dosage_form: 'Tablet', min_stock_threshold: 50, unit_price: 0 });
          }}
          className="liquid-btn-primary px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Add medicine
        </button>
      </div>

      {/* Filters bento */}
      <LiquidCard className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search generic, brand, manufacturer or barcode..."
              className="liquid-input w-full rounded-full pl-10 pr-4 py-2 text-sm"
            />
          </div>
          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
            className="liquid-input rounded-full px-4 py-2 text-xs font-semibold"
          >
            <option value="">All stock states</option>
            <option value="low">Low stock only</option>
            <option value="near_expiry">Has near-expiry batch</option>
            <option value="expired">Has expired batch</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {['', ...CATEGORIES].map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat || 'all'}
                type="button"
                onClick={() => setCategory(cat)}
                className="px-3 py-1 rounded-full text-xs font-semibold transition-all"
                style={
                  active
                    ? { background: 'var(--pill-active)', color: 'var(--pill-active-fg)' }
                    : { background: 'var(--input-bg)', color: 'var(--text-secondary)' }
                }
              >
                {cat || 'All categories'}
              </button>
            );
          })}
        </div>
      </LiquidCard>

      {/* Table */}
      <LiquidCard className="p-5 overflow-x-auto">
        {isLoading ? (
          <div className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            Loading medicines...
          </div>
        ) : (
          <table className="w-full text-sm min-w-[780px]">
            <thead>
              <tr className="text-left text-[11px] font-bold uppercase tracking-wider border-b" style={{ color: 'var(--text-muted)', borderColor: 'var(--divider)' }}>
                <th className="py-2.5 pr-4">Medicine</th>
                <th className="py-2.5 pr-4">Category</th>
                <th className="py-2.5 pr-4">Form / Strength</th>
                <th className="py-2.5 pr-4 text-right">Valid Qty</th>
                <th className="py-2.5 pr-4 text-right">Min</th>
                <th className="py-2.5 pr-4">Next FEFO</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--divider)' }}>
              {medicines.map((m) => (
                <tr key={m.id} className="hover:bg-[var(--row-hover)] transition-colors">
                  <td className="py-3 pr-4">
                    <div className="font-semibold">{m.generic_name}</div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {m.brand_name} · {m.manufacturer}
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-xs">{m.category}</td>
                  <td className="py-3 pr-4 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {m.dosage_form} · {m.strength}
                  </td>
                  <td className="py-3 pr-4 text-right font-bold tabular-nums">{m.valid_quantity}</td>
                  <td className="py-3 pr-4 text-right text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {m.min_stock_threshold}
                  </td>
                  <td className="py-3 pr-4 text-xs tabular-nums">{m.next_fefo_expiry || '—'}</td>
                  <td className="py-3 pr-4">
                    {m.is_low_stock ? (
                      <StatusBadge tone="warning" label="Low stock" dot />
                    ) : m.expired_batch_count > 0 ? (
                      <StatusBadge tone="danger" label={`${m.expired_batch_count} expired`} dot />
                    ) : (
                      <StatusBadge tone="safe" label="Healthy" dot />
                    )}
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewing(m)}
                        className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)]"
                        title="View batches"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFormErr('');
                          setEditing(m);
                        }}
                        className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)]"
                        title="Edit medicine"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {user?.role === 'admin' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirm({
                              title: `Delete ${m.generic_name}?`,
                              description: 'This permanently deletes the medicine record and all associated batches from MediStock.',
                              detail: `${m.brand_name} · ${m.batch_count} batch(es)`,
                              confirmLabel: 'Delete medicine',
                              cancelLabel: 'Cancel',
                              tone: 'danger',
                            });
                            if (ok) delMut.mutate(m.id);
                          }}
                          className="p-1.5 rounded-xl hover:bg-[var(--danger-soft)]"
                          style={{ color: 'var(--danger)' }}
                          title="Delete (Admin only)"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {medicines.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    No medicines matched your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </LiquidCard>

      {/* Add / Edit Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit medicine' : 'Add new medicine'}
        subtitle="Manage catalog details & low-stock alert threshold."
      >
        {editing && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveMut.mutate(editing);
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Generic Name *</label>
                <input
                  required
                  value={editing.generic_name || ''}
                  onChange={(e) => setEditing({ ...editing, generic_name: e.target.value })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Brand Name</label>
                <input
                  value={editing.brand_name || ''}
                  onChange={(e) => setEditing({ ...editing, brand_name: e.target.value })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Category *</label>
                <select
                  value={editing.category || 'Cardiovascular'}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Manufacturer</label>
                <input
                  value={editing.manufacturer || ''}
                  onChange={(e) => setEditing({ ...editing, manufacturer: e.target.value })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Dosage Form</label>
                <input
                  value={editing.dosage_form || ''}
                  onChange={(e) => setEditing({ ...editing, dosage_form: e.target.value })}
                  placeholder="Tablet, Capsule, Syrup..."
                  className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Strength</label>
                <input
                  value={editing.strength || ''}
                  onChange={(e) => setEditing({ ...editing, strength: e.target.value })}
                  placeholder="500mg"
                  className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Unit Price</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editing.unit_price ?? 0}
                  onChange={(e) => setEditing({ ...editing, unit_price: Number(e.target.value) })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Min Stock Threshold</label>
                <input
                  type="number"
                  min="0"
                  value={editing.min_stock_threshold ?? 50}
                  onChange={(e) => setEditing({ ...editing, min_stock_threshold: Number(e.target.value) })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Barcode</label>
              <input
                value={editing.barcode || ''}
                onChange={(e) => setEditing({ ...editing, barcode: e.target.value })}
                placeholder="Optional EAN/UPC barcode"
                className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm font-mono"
              />
            </div>
            {formErr && (
              <div className="text-xs rounded-2xl px-3.5 py-2" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
                {formErr}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-full text-xs font-semibold liquid-input">
                Cancel
              </button>
              <button type="submit" disabled={saveMut.isPending} className="liquid-btn-primary px-5 py-2 rounded-full text-xs font-semibold">
                {saveMut.isPending ? 'Saving...' : 'Save medicine'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Batch Detail Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? `${viewing.generic_name} (${viewing.strength})` : ''}
        subtitle={viewing ? `${viewing.brand_name} · FEFO-sorted batches` : ''}
        width="max-w-2xl"
      >
        <div className="space-y-2.5">
          {detailBatches.map((b) => (
            <div
              key={b.id}
              className="rounded-2xl p-3.5 border flex flex-wrap items-center justify-between gap-3"
              style={{ background: 'var(--input-bg)', borderColor: 'var(--glass-border)' }}
            >
              <div>
                <div className="font-mono text-xs font-bold">{b.batch_number}</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Exp: {b.expiry_date} · {b.supplier_name || 'Direct'}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold tabular-nums">{b.quantity_remaining} left</span>
                <StatusBadge
                  tone={b.status === 'quarantined' ? 'danger' : b.expiry_status === 'expired' ? 'danger' : b.expiry_status === 'near_expiry' ? 'warning' : 'safe'}
                  label={b.status === 'quarantined' ? 'Quarantined' : b.days_to_expiry < 0 ? `${Math.abs(b.days_to_expiry)}d expired` : `${b.days_to_expiry}d left`}
                  dot
                />
              </div>
            </div>
          ))}
          {detailBatches.length === 0 && (
            <div className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
              No batches recorded for this medicine yet.
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
