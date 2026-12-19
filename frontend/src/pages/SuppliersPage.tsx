import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, Mail, MapPin, Phone, Plus, Trash2, Truck } from 'lucide-react';
import { useConfirm } from '../components/ConfirmDialog';
import { LiquidCard } from '../components/LiquidCard';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/AuthContext';
import { createApi } from '../lib/api';
import type { Supplier } from '../types';

export function SuppliersPage() {
  const { user, accessToken, isPreviewMode } = useAuth();
  const isAdmin = user?.role === 'admin';
  const qc = useQueryClient();
  const confirm = useConfirm();
  const toastNotify = useToast();
  const api = createApi(accessToken, isPreviewMode, user?.full_name);

  const [editing, setEditing] = useState<Partial<Supplier> | null>(null);

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', isPreviewMode],
    queryFn: () => api.getSuppliers(),
  });

  const saveMut = useMutation({
    mutationFn: (payload: Partial<Supplier>) =>
      payload.id ? api.updateSupplier(payload.id, payload) : api.createSupplier(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      setEditing(null);
    },
  });

  const delMut = useMutation({
    mutationFn: (id: string) => api.deleteSupplier(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      toastNotify('Supplier deleted.', 'warning');
    },
    onError: (err) => toastNotify(err instanceof Error ? err.message : 'Delete failed.', 'danger'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <div className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: 'var(--accent)' }}>
            Supply Chain · PDF Class Diagram
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight mt-0.5">Suppliers</h1>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setEditing({ company_name: '', contact_person: '', phone_number: '', email_address: '', address: '' })}
            className="liquid-btn-primary px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add supplier
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {suppliers.map((s) => (
          <LiquidCard key={s.id} className="p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                  <Truck className="w-5 h-5" />
                </div>
                {isAdmin && (
                  <div className="flex gap-1">
                    <button type="button" onClick={() => setEditing(s)} className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)]">
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'Delete supplier?',
                          description: `Remove ${s.company_name} from your suppliers directory? Existing batches will remain intact.`,
                          detail: `${s.batch_count ?? 0} linked batch(es)`,
                          confirmLabel: 'Delete supplier',
                          cancelLabel: 'Cancel',
                          tone: 'danger',
                        });
                        if (ok) delMut.mutate(s.id);
                      }}
                      className="p-1.5 rounded-xl hover:bg-[var(--danger-soft)]"
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
              <div>
                <h2 className="text-base font-bold">{s.company_name}</h2>
                <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  {s.contact_person}
                </div>
              </div>
              <div className="space-y-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5" /> {s.phone_number || '—'}</div>
                <div className="flex items-center gap-2"><Mail className="w-3.5 h-3.5" /> {s.email_address || '—'}</div>
                <div className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5" /> {s.address || '—'}</div>
              </div>
            </div>
            <div className="flex items-center justify-between pt-3 border-t text-xs" style={{ borderColor: 'var(--divider)' }}>
              <StatusBadge tone="safe" label={`${s.batch_count ?? 0} batches`} />
              <span className="font-bold tabular-nums">{(s.total_units_remaining ?? 0).toLocaleString()} units</span>
            </div>
          </LiquidCard>
        ))}
      </div>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? 'Edit supplier' : 'Add supplier'}>
        {editing && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveMut.mutate(editing);
            }}
          >
            <div>
              <label className="text-xs font-semibold block mb-1">Company Name *</label>
              <input required value={editing.company_name || ''} onChange={(e) => setEditing({ ...editing, company_name: e.target.value })} className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Contact Person</label>
                <input value={editing.contact_person || ''} onChange={(e) => setEditing({ ...editing, contact_person: e.target.value })} className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Phone</label>
                <input value={editing.phone_number || ''} onChange={(e) => setEditing({ ...editing, phone_number: e.target.value })} className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm" />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Email</label>
              <input type="email" value={editing.email_address || ''} onChange={(e) => setEditing({ ...editing, email_address: e.target.value })} className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Address</label>
              <input value={editing.address || ''} onChange={(e) => setEditing({ ...editing, address: e.target.value })} className="liquid-input w-full rounded-2xl px-3.5 py-2 text-sm" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-full text-xs font-semibold liquid-input">Cancel</button>
              <button type="submit" className="liquid-btn-primary px-5 py-2 rounded-full text-xs font-semibold">Save supplier</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
