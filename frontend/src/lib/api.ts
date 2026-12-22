/**
 * Unified API client for MediStock.
 * - Live mode: calls FastAPI backend with Supabase JWT Bearer token.
 * - Preview mode (no Supabase env configured): uses local reactive DemoStore with identical business logic.
 */

import {
  buildDemoMedicines,
  createInitialDemoStore,
  enrichDemoBatches,
  type DemoStore,
} from './demoData';
import { supabaseApi } from './supabaseApi';
import type {
  AlertNotification,
  AppSettings,
  ColorMode,
  CompleteSalePayload,
  DashboardData,
  FefoAllocationLine,
  FefoPreviewResponse,
  Invoice,
  InvoiceItem,
  Medicine,
  MedicineBatch,
  ReportLog,
  StockTransaction,
  Supplier,
  UserProfile,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/$/, '') || '';
const DEMO_KEY = 'medistock_demo_store_v1';

let memStore: DemoStore | null = null;

function getDemoStore(): DemoStore {
  if (memStore) return memStore;
  const saved = localStorage.getItem(DEMO_KEY);
  if (saved) {
    try {
      memStore = JSON.parse(saved) as DemoStore;
      return memStore;
    } catch {
      localStorage.removeItem(DEMO_KEY);
    }
  }
  memStore = createInitialDemoStore();
  localStorage.setItem(DEMO_KEY, JSON.stringify(memStore));
  return memStore;
}

function saveDemoStore(store: DemoStore) {
  memStore = store;
  localStorage.setItem(DEMO_KEY, JSON.stringify(store));
}

async function req<T>(path: string, token: string | null, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      msg = body.detail || body.message || msg;
    } catch {
      // ignore parse errors
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

function computeDemoFefo(store: DemoStore, medId: string, qty: number): FefoPreviewResponse {
  const med = store.medicinesRaw.find((m) => m.id === medId);
  if (!med) throw new Error('Medicine not found.');
  const today = new Date().toISOString().slice(0, 10);
  const candidates = store.batchesRaw
    .filter((b) => b.medicine_id === medId && b.status === 'active' && b.quantity_remaining > 0 && b.expiry_date >= today)
    .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));

  const available = candidates.reduce((s, b) => s + b.quantity_remaining, 0);
  if (available < qty) {
    throw new Error(`Insufficient valid non-expired stock. Available: ${available}, Requested: ${qty}.`);
  }
  let rem = qty;
  const allocations: FefoAllocationLine[] = [];
  for (const b of candidates) {
    if (rem <= 0) break;
    const take = Math.min(b.quantity_remaining, rem);
    const after = b.quantity_remaining - take;
    allocations.push({
      batch_id: b.id,
      batch_number: b.batch_number,
      expiry_date: b.expiry_date,
      quantity_deducted: take,
      quantity_after: after,
      new_status: after === 0 ? 'depleted' : 'active',
    });
    rem -= take;
  }
  const afterTotal = available - qty;
  return {
    medicine_id: med.id,
    medicine_name: med.generic_name,
    requested_quantity: qty,
    available_valid_stock: available,
    remaining_after_dispense: afterTotal,
    will_trigger_low_stock: afterTotal <= med.min_stock_threshold,
    allocations,
  };
}

function triggerCsvDownload(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function createApi(token: string | null, isPreview: boolean, currentUserName = 'Staff') {
  // When Supabase is connected and no external FastAPI URL is configured (e.g., on Vercel),
  // talk directly to Supabase PostgreSQL + RLS + atomic dispense_fefo RPC.
  if (!isPreview && !API_BASE) {
    return supabaseApi;
  }

  return {
    async getDashboard(): Promise<DashboardData> {
      if (!isPreview) return req('/dashboard', token);
      const store = getDemoStore();
      const enriched = enrichDemoBatches(store);
      const active = enriched.filter((b) => b.quantity_remaining > 0 && b.status !== 'depleted');
      const safeCount = active.filter((b) => b.expiry_status === 'safe').length;
      const nearCount = active.filter((b) => b.expiry_status === 'near_expiry').length;
      const expCount = active.filter((b) => b.expiry_status === 'expired').length;
      const meds = buildDemoMedicines(store);
      const lowCount = meds.filter((m) => m.is_low_stock).length;
      const validUnits = active
        .filter((b) => b.status === 'active' && b.expiry_status !== 'expired')
        .reduce((s, b) => s + b.quantity_remaining, 0);

      const catTotals: Record<string, number> = {};
      for (const b of active) {
        catTotals[b.category] = (catTotals[b.category] || 0) + b.quantity_remaining;
      }
      const stockByCat = Object.entries(catTotals)
        .map(([category, quantity]) => ({ category, quantity }))
        .sort((a, b) => b.quantity - a.quantity);

      const fefo = active
        .filter((b) => b.status === 'active' && b.expiry_status !== 'expired')
        .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
        .slice(0, 8);

      return {
        thresholds: {
          near_expiry_days: store.settings.near_expiry_days,
          critical_expiry_days: store.settings.critical_expiry_days,
        },
        kpis: {
          total_medicines: meds.length,
          total_batches: active.length,
          total_valid_units: validUnits,
          expired_batches: expCount,
          near_expiry_batches: nearCount,
          safe_batches: safeCount,
          low_stock_medicines: lowCount,
          open_alerts: store.alerts.filter((a) => !a.is_resolved).length,
          safe_percentage: active.length ? Number(((safeCount / active.length) * 100).toFixed(1)) : 100,
        },
        stock_by_category: stockByCat,
        expiry_status: [
          { name: 'Safe', value: safeCount, color: '#10B981' },
          { name: 'Near expiry', value: nearCount, color: '#F59E0B' },
          { name: 'Expired', value: expCount, color: '#F43F5E' },
        ],
        next_fefo: fefo[0] || null,
        fefo_watchlist: fefo,
      };
    },

    async getMedicines(params?: { search?: string; category?: string; stock_filter?: string }): Promise<Medicine[]> {
      if (!isPreview) {
        const qs = new URLSearchParams();
        if (params?.search) qs.set('search', params.search);
        if (params?.category) qs.set('category', params.category);
        if (params?.stock_filter) qs.set('stock_filter', params.stock_filter);
        return req(`/medicines${qs.toString() ? `?${qs}` : ''}`, token);
      }
      let rows = buildDemoMedicines(getDemoStore());
      if (params?.search) {
        const q = params.search.toLowerCase();
        rows = rows.filter(
          (r) =>
            r.generic_name.toLowerCase().includes(q) ||
            r.brand_name.toLowerCase().includes(q) ||
            (r.barcode || '').toLowerCase().includes(q) ||
            r.manufacturer.toLowerCase().includes(q)
        );
      }
      if (params?.category) rows = rows.filter((r) => r.category.toLowerCase() === params.category!.toLowerCase());
      if (params?.stock_filter === 'low') rows = rows.filter((r) => r.is_low_stock);
      if (params?.stock_filter === 'expired') rows = rows.filter((r) => r.expired_batch_count > 0);
      if (params?.stock_filter === 'near_expiry') rows = rows.filter((r) => r.near_expiry_batch_count > 0);
      return rows;
    },

    async createMedicine(payload: Partial<Medicine>) {
      if (!isPreview) return req('/medicines', token, { method: 'POST', body: JSON.stringify(payload) });
      const store = getDemoStore();
      const med = {
        id: `med-${Date.now()}`,
        generic_name: payload.generic_name || '',
        brand_name: payload.brand_name || '',
        category: payload.category || 'Cardiovascular',
        manufacturer: payload.manufacturer || '',
        dosage_form: payload.dosage_form || 'Tablet',
        strength: payload.strength || '',
        unit_price: Number(payload.unit_price || 0),
        min_stock_threshold: Number(payload.min_stock_threshold || 50),
        barcode: payload.barcode || null,
      };
      store.medicinesRaw.push(med);
      saveDemoStore(store);
      return med;
    },

    async updateMedicine(id: string, payload: Partial<Medicine>) {
      if (!isPreview) return req(`/medicines/${id}`, token, { method: 'PATCH', body: JSON.stringify(payload) });
      const store = getDemoStore();
      const idx = store.medicinesRaw.findIndex((m) => m.id === id);
      if (idx === -1) throw new Error('Medicine not found.');
      store.medicinesRaw[idx] = { ...store.medicinesRaw[idx], ...payload };
      saveDemoStore(store);
      return store.medicinesRaw[idx];
    },

    async deleteMedicine(id: string) {
      if (!isPreview) return req(`/medicines/${id}`, token, { method: 'DELETE' });
      const store = getDemoStore();
      store.medicinesRaw = store.medicinesRaw.filter((m) => m.id !== id);
      store.batchesRaw = store.batchesRaw.filter((b) => b.medicine_id !== id);
      saveDemoStore(store);
      return { deleted: true };
    },

    async getBatches(params?: { expiry_filter?: string; status_filter?: string; medicine_id?: string; search?: string }): Promise<MedicineBatch[]> {
      if (!isPreview) {
        const qs = new URLSearchParams();
        if (params?.expiry_filter) qs.set('expiry_filter', params.expiry_filter);
        if (params?.status_filter) qs.set('status_filter', params.status_filter);
        if (params?.medicine_id) qs.set('medicine_id', params.medicine_id);
        if (params?.search) qs.set('search', params.search);
        return req(`/batches${qs.toString() ? `?${qs}` : ''}`, token);
      }
      let rows = enrichDemoBatches(getDemoStore());
      if (params?.medicine_id) rows = rows.filter((b) => b.medicine_id === params.medicine_id);
      if (params?.expiry_filter) rows = rows.filter((b) => b.expiry_status === params.expiry_filter);
      if (params?.status_filter) rows = rows.filter((b) => b.status === params.status_filter);
      if (params?.search) {
        const q = params.search.toLowerCase();
        rows = rows.filter(
          (b) =>
            b.batch_number.toLowerCase().includes(q) ||
            b.medicine_name.toLowerCase().includes(q) ||
            (b.barcode_qr || '').toLowerCase().includes(q) ||
            (b.supplier_name || '').toLowerCase().includes(q)
        );
      }
      return rows;
    },

    async intakeBatch(payload: {
      medicine_id: string;
      supplier_id?: string | null;
      batch_number: string;
      barcode_qr?: string | null;
      quantity_received: number;
      manufacturing_date: string;
      expiry_date: string;
      purchase_price: number;
      expired_policy: 'quarantine' | 'reject';
      notes?: string;
    }): Promise<{ intake_action: string; message: string }> {
      if (!isPreview) return req('/batches/intake', token, { method: 'POST', body: JSON.stringify(payload) });
      const store = getDemoStore();
      if (payload.quantity_received <= 0) throw new Error('Quantity received must be greater than zero.');
      if (payload.expiry_date <= payload.manufacturing_date) {
        throw new Error('Expiry date must be after the manufacturing date.');
      }
      const today = new Date().toISOString().slice(0, 10);
      const isExpired = payload.expiry_date < today;
      if (isExpired && payload.expired_policy === 'reject') {
        throw new Error('Batch is already expired and was rejected on intake.');
      }
      const med = store.medicinesRaw.find((m) => m.id === payload.medicine_id);
      if (!med) throw new Error('Medicine not found.');

      const status = isExpired ? 'quarantined' : 'active';
      const batchId = `bat-${Date.now()}`;
      store.batchesRaw.push({
        id: batchId,
        medicine_id: payload.medicine_id,
        supplier_id: payload.supplier_id || null,
        batch_number: payload.batch_number.trim(),
        barcode_qr: payload.barcode_qr || `MS-${Date.now().toString().slice(-6)}`,
        quantity_received: payload.quantity_received,
        quantity_remaining: payload.quantity_received,
        manufacturing_date: payload.manufacturing_date,
        expiry_date: payload.expiry_date,
        status,
        purchase_price: payload.purchase_price,
      });
      store.transactions.unshift({
        id: `tx-${Date.now()}`,
        transaction_type: isExpired ? 'quarantine' : 'stock_in',
        medicine_id: med.id,
        batch_id: batchId,
        quantity: payload.quantity_received,
        recipient_or_department: 'Receiving Bay',
        reference_note: isExpired ? 'Expired on intake — quarantined' : payload.notes || 'Stock-in receipt',
        performed_by_name: currentUserName,
        medicine_name: med.generic_name,
        batch_number: payload.batch_number.trim(),
        created_at: new Date().toISOString(),
      });
      if (isExpired) {
        store.alerts.unshift({
          id: `alt-${Date.now()}`,
          alert_type: 'quarantine',
          medicine_id: med.id,
          batch_id: batchId,
          severity: 'critical',
          channel: 'in_app',
          recipient: 'Pharmacy QA',
          message: `${med.generic_name} batch ${payload.batch_number} arrived expired and was quarantined.`,
          delivery_status: 'logged',
          is_resolved: false,
          medicine_name: med.generic_name,
          batch_number: payload.batch_number,
          created_at: new Date().toISOString(),
        });
      }
      saveDemoStore(store);
      return {
        intake_action: isExpired ? 'quarantine' : 'accept',
        message: isExpired
          ? 'Expired batch flagged and placed into Quarantine with QA alert logged.'
          : 'Batch validated and accepted into active stock.',
      };
    },

    async batchAction(batchId: string, action: 'quarantine' | 'dispose' | 'restore', reason = '') {
      if (!isPreview) {
        return req(`/batches/${batchId}/action`, token, {
          method: 'POST',
          body: JSON.stringify({ action, reason }),
        });
      }
      const store = getDemoStore();
      const b = store.batchesRaw.find((x) => x.id === batchId);
      if (!b) throw new Error('Batch not found.');
      const med = store.medicinesRaw.find((m) => m.id === b.medicine_id);
      const qty = b.quantity_remaining;
      if (action === 'quarantine') b.status = 'quarantined';
      else if (action === 'dispose') {
        b.status = 'depleted';
        b.quantity_remaining = 0;
      } else {
        b.status = b.quantity_remaining > 0 ? 'active' : 'depleted';
      }
      if (qty > 0) {
        store.transactions.unshift({
          id: `tx-${Date.now()}`,
          transaction_type: action === 'dispose' ? 'disposal' : action === 'quarantine' ? 'quarantine' : 'adjustment',
          medicine_id: b.medicine_id,
          batch_id: b.id,
          quantity: qty,
          recipient_or_department: 'Compliance / QA',
          reference_note: reason || `Batch ${action}`,
          performed_by_name: currentUserName,
          medicine_name: med?.generic_name || 'Unknown',
          batch_number: b.batch_number,
          created_at: new Date().toISOString(),
        });
      }
      saveDemoStore(store);
      return b;
    },

    async getTransactions(): Promise<StockTransaction[]> {
      if (!isPreview) return req('/transactions', token);
      return getDemoStore().transactions;
    },

    async previewFefo(medicineId: string, quantity: number): Promise<FefoPreviewResponse> {
      if (!isPreview) {
        return req('/transactions/fefo-preview', token, {
          method: 'POST',
          body: JSON.stringify({ medicine_id: medicineId, quantity }),
        });
      }
      return computeDemoFefo(getDemoStore(), medicineId, quantity);
    },

    async dispenseFefo(payload: {
      medicine_id: string;
      quantity: number;
      recipient_or_department: string;
      reference_note: string;
    }): Promise<FefoPreviewResponse> {
      if (!isPreview) {
        return req('/transactions/dispense-fefo', token, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      const store = getDemoStore();
      const plan = computeDemoFefo(store, payload.medicine_id, payload.quantity);
      for (const line of plan.allocations) {
        const b = store.batchesRaw.find((x) => x.id === line.batch_id);
        if (b) {
          b.quantity_remaining = line.quantity_after;
          b.status = line.new_status;
        }
        store.transactions.unshift({
          id: `tx-${Date.now()}-${line.batch_id}`,
          transaction_type: 'stock_out',
          medicine_id: plan.medicine_id,
          batch_id: line.batch_id,
          quantity: line.quantity_deducted,
          recipient_or_department: payload.recipient_or_department || 'OPD Pharmacy',
          reference_note: payload.reference_note || 'FEFO auto-allocation',
          performed_by_name: currentUserName,
          medicine_name: plan.medicine_name,
          batch_number: line.batch_number,
          created_at: new Date().toISOString(),
        });
      }
      if (plan.will_trigger_low_stock) {
        store.alerts.unshift({
          id: `alt-low-${Date.now()}`,
          alert_type: 'low_stock',
          medicine_id: plan.medicine_id,
          severity: plan.remaining_after_dispense === 0 ? 'critical' : 'warning',
          channel: 'sms_sim',
          recipient: store.settings.alert_sms_recipient,
          message: `LOW STOCK: ${plan.medicine_name} has ${plan.remaining_after_dispense} unit(s) left after dispense.`,
          delivery_status: 'sent_simulated',
          is_resolved: false,
          medicine_name: plan.medicine_name,
          batch_number: '—',
          created_at: new Date().toISOString(),
        });
      }
      saveDemoStore(store);
      return plan;
    },

    async getAlerts(): Promise<AlertNotification[]> {
      if (!isPreview) return req('/alerts', token);
      return getDemoStore().alerts;
    },

    async runAlertScan(): Promise<{ scanned_batches: number; new_alerts_created: number }> {
      if (!isPreview) return req('/alerts/scan', token, { method: 'POST' });
      const store = getDemoStore();
      const batches = enrichDemoBatches(store);
      const existing = new Set(store.alerts.filter((a) => !a.is_resolved).map((a) => `${a.alert_type}:${a.batch_id || a.medicine_id}:${a.channel}`));
      let added = 0;
      for (const b of batches) {
        if (b.quantity_remaining <= 0 || b.status === 'depleted') continue;
        if (b.expiry_status === 'expired' || b.expiry_status === 'near_expiry') {
          const type = b.expiry_status;
          const ch = store.settings.email_alerts_enabled ? 'email_sim' : 'in_app';
          const key = `${type}:${b.id}:${ch}`;
          if (!existing.has(key)) {
            store.alerts.unshift({
              id: `alt-scan-${Date.now()}-${added}`,
              alert_type: type,
              medicine_id: b.medicine_id,
              batch_id: b.id,
              severity: b.is_critical ? 'critical' : 'warning',
              channel: ch,
              recipient: ch === 'email_sim' ? store.settings.alert_email_recipient : 'Inventory Team',
              message:
                type === 'expired'
                  ? `EXPIRED: ${b.medicine_name} (${b.batch_number}) expired ${Math.abs(b.days_to_expiry)}d ago.`
                  : `NEAR EXPIRY: ${b.medicine_name} (${b.batch_number}) expires in ${b.days_to_expiry}d.`,
              delivery_status: ch === 'email_sim' ? 'sent_simulated' : 'logged',
              is_resolved: false,
              medicine_name: b.medicine_name,
              batch_number: b.batch_number,
              created_at: new Date().toISOString(),
            });
            added += 1;
          }
        }
      }
      saveDemoStore(store);
      return { scanned_batches: batches.length, new_alerts_created: added };
    },

    async resolveAlert(id: string) {
      if (!isPreview) return req(`/alerts/${id}/resolve`, token, { method: 'POST' });
      const store = getDemoStore();
      const a = store.alerts.find((x) => x.id === id);
      if (a) a.is_resolved = true;
      saveDemoStore(store);
      return a;
    },

    async getSuppliers(): Promise<Supplier[]> {
      if (!isPreview) return req('/suppliers', token);
      const store = getDemoStore();
      return store.suppliers.map((s) => {
        const list = store.batchesRaw.filter((b) => b.supplier_id === s.id);
        return {
          ...s,
          batch_count: list.length,
          total_units_remaining: list.reduce((sum, b) => sum + b.quantity_remaining, 0),
        };
      });
    },

    async createSupplier(payload: Partial<Supplier>) {
      if (!isPreview) return req('/suppliers', token, { method: 'POST', body: JSON.stringify(payload) });
      const store = getDemoStore();
      const row: Supplier = {
        id: `sup-${Date.now()}`,
        company_name: payload.company_name || '',
        contact_person: payload.contact_person || '',
        phone_number: payload.phone_number || '',
        email_address: payload.email_address || '',
        address: payload.address || '',
        notes: payload.notes || '',
      };
      store.suppliers.push(row);
      saveDemoStore(store);
      return row;
    },

    async updateSupplier(id: string, payload: Partial<Supplier>) {
      if (!isPreview) return req(`/suppliers/${id}`, token, { method: 'PATCH', body: JSON.stringify(payload) });
      const store = getDemoStore();
      const idx = store.suppliers.findIndex((s) => s.id === id);
      if (idx === -1) throw new Error('Supplier not found.');
      store.suppliers[idx] = { ...store.suppliers[idx], ...payload };
      saveDemoStore(store);
      return store.suppliers[idx];
    },

    async deleteSupplier(id: string) {
      if (!isPreview) return req(`/suppliers/${id}`, token, { method: 'DELETE' });
      const store = getDemoStore();
      store.suppliers = store.suppliers.filter((s) => s.id !== id);
      saveDemoStore(store);
      return { deleted: true };
    },

    async getReportLogs(): Promise<ReportLog[]> {
      if (!isPreview) return req('/reports/logs', token);
      return getDemoStore().reportLogs;
    },

    async exportReport(reportType: ReportLog['report_type'], fileFormat: 'pdf' | 'csv') {
      if (!isPreview) {
        const res = await fetch(
          `${API_BASE}/reports/export?report_type=${reportType}&file_format=${fileFormat}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        if (!res.ok) throw new Error('Failed to export report.');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `medistock_${reportType}.${fileFormat}`;
        a.click();
        URL.revokeObjectURL(url);
        return;
      }

      const store = getDemoStore();
      const batches = enrichDemoBatches(store);
      const meds = buildDemoMedicines(store);
      let headers: string[] = [];
      let rows: Array<Array<string | number>> = [];

      if (reportType === 'expiry') {
        headers = ['Medicine', 'Batch', 'Category', 'Expiry Date', 'Days Left', 'Qty Left', 'Status'];
        rows = batches
          .filter((b) => b.expiry_status !== 'safe' && b.quantity_remaining > 0)
          .map((b) => [b.medicine_name, b.batch_number, b.category, b.expiry_date, b.days_to_expiry, b.quantity_remaining, b.expiry_status]);
      } else if (reportType === 'low_stock') {
        headers = ['Medicine', 'Brand', 'Category', 'Valid Stock', 'Min Threshold', 'Next Expiry'];
        rows = meds
          .filter((m) => m.is_low_stock)
          .map((m) => [m.generic_name, m.brand_name, m.category, m.valid_quantity, m.min_stock_threshold, m.next_fefo_expiry || '—']);
      } else if (reportType === 'fefo') {
        headers = ['Priority', 'Medicine', 'Batch', 'Expiry Date', 'Days Left', 'Qty Left', 'Supplier'];
        rows = batches
          .filter((b) => b.status === 'active' && b.expiry_status !== 'expired' && b.quantity_remaining > 0)
          .map((b, i) => [i + 1, b.medicine_name, b.batch_number, b.expiry_date, b.days_to_expiry, b.quantity_remaining, b.supplier_name || '—']);
      } else if (reportType === 'transactions') {
        headers = ['Timestamp', 'Type', 'Medicine', 'Batch', 'Qty', 'Department', 'Note'];
        rows = store.transactions.map((t) => [t.created_at.slice(0, 19), t.transaction_type, t.medicine_name, t.batch_number, t.quantity, t.recipient_or_department, t.reference_note]);
      } else {
        headers = ['Medicine', 'Brand', 'Category', 'Batches', 'Valid Qty', 'Total Qty', 'Est. Value'];
        rows = meds.map((m) => [m.generic_name, m.brand_name, m.category, m.batch_count, m.valid_quantity, m.total_quantity, (m.unit_price * m.valid_quantity).toFixed(2)]);
      }

      store.reportLogs.unshift({
        id: `rep-${Date.now()}`,
        report_type: reportType,
        file_format: fileFormat,
        filters_json: { row_count: rows.length },
        created_at: new Date().toISOString(),
      });
      saveDemoStore(store);

      if (fileFormat === 'csv') {
        triggerCsvDownload(`medistock_${reportType}.csv`, headers, rows);
      } else {
        window.print();
      }
    },

    async lookupCode(
      code: string
    ): Promise<
      | { match_type: 'batch'; batch: MedicineBatch }
      | { match_type: 'medicine'; medicine: Medicine; batches: MedicineBatch[] }
    > {
      if (!isPreview) return req(`/scanner/lookup/${encodeURIComponent(code)}`, token);
      const store = getDemoStore();
      const batches = enrichDemoBatches(store);
      const batch = batches.find(
        (b) => b.barcode_qr?.toLowerCase() === code.toLowerCase() || b.batch_number.toLowerCase() === code.toLowerCase()
      );
      if (batch) return { match_type: 'batch' as const, batch };
      const meds = buildDemoMedicines(store);
      const med = meds.find((m) => m.barcode?.toLowerCase() === code.toLowerCase());
      if (med) return { match_type: 'medicine' as const, medicine: med, batches: batches.filter((b) => b.medicine_id === med.id) };
      throw new Error(`No medicine or batch matched code "${code}".`);
    },

    async getSettings(): Promise<AppSettings> {
      if (!isPreview) return req('/settings', token);
      return getDemoStore().settings;
    },

    async updateSettings(payload: Partial<AppSettings>): Promise<AppSettings> {
      if (!isPreview) return req('/settings', token, { method: 'PATCH', body: JSON.stringify(payload) });
      const store = getDemoStore();
      store.settings = { ...store.settings, ...payload };
      saveDemoStore(store);
      return store.settings;
    },

    async updateMyColorMode(color_mode: ColorMode) {
      if (!isPreview) {
        return req('/settings/me/appearance', token, {
          method: 'PATCH',
          body: JSON.stringify({ color_mode }),
        });
      }
      return { color_mode };
    },

    async getUsers(): Promise<UserProfile[]> {
      if (!isPreview) return req('/settings/users', token);
      return getDemoStore().users;
    },

    async updateUserRole(userId: string, role: 'admin' | 'staff') {
      if (!isPreview) {
        return req(`/settings/users/${userId}/role`, token, {
          method: 'PATCH',
          body: JSON.stringify({ role }),
        });
      }
      const store = getDemoStore();
      const u = store.users.find((x) => x.id === userId);
      if (u) u.role = role;
      saveDemoStore(store);
      return u;
    },

    async getInvoices(): Promise<Invoice[]> {
      if (!isPreview) {
        return supabaseApi.getInvoices();
      }
      const store = getDemoStore();
      return store.invoices || [];
    },

    async completeSale(payload: CompleteSalePayload): Promise<Invoice> {
      if (!isPreview) {
        return supabaseApi.completeSale(payload);
      }
      const store = getDemoStore();
      if (!payload.items.length) throw new Error('Add at least one medicine to generate a bill.');
      const plans: Array<{ med: typeof store.medicinesRaw[number]; plan: FefoPreviewResponse; qty: number }> = [];
      for (const reqItem of payload.items) {
        const med = store.medicinesRaw.find((m) => m.id === reqItem.medicine_id);
        if (!med) throw new Error('Medicine not found.');
        const plan = computeDemoFefo(store, reqItem.medicine_id, reqItem.quantity);
        plans.push({ med, plan, qty: reqItem.quantity });
      }

      const invoiceNumber = `INV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String((store.invoices?.length || 0) + 1).padStart(4, '0')}`;
      const invoiceId = `inv-${Date.now()}`;
      let subtotal = 0;
      const items: InvoiceItem[] = [];

      for (const { med, plan, qty } of plans) {
        for (const line of plan.allocations) {
          const b = store.batchesRaw.find((x) => x.id === line.batch_id);
          if (b) {
            b.quantity_remaining = line.quantity_after;
            b.status = line.new_status;
          }
          store.transactions.unshift({
            id: `tx-${Date.now()}-${line.batch_id}`,
            transaction_type: 'stock_out',
            medicine_id: med.id,
            batch_id: line.batch_id,
            quantity: line.quantity_deducted,
            recipient_or_department: payload.customer_name || 'Walk-in Customer',
            reference_note: `POS Bill ${invoiceNumber} (${payload.payment_method.toUpperCase()})`,
            performed_by_name: currentUserName,
            medicine_name: med.generic_name,
            batch_number: line.batch_number,
            created_at: new Date().toISOString(),
          });
        }
        const unitPrice = Number(med.unit_price || 0);
        const lineTotal = Number((unitPrice * qty).toFixed(2));
        subtotal += lineTotal;
        items.push({
          medicine_id: med.id,
          medicine_name: med.generic_name,
          brand_name: med.brand_name,
          strength: med.strength,
          barcode: med.barcode,
          quantity: qty,
          unit_price: unitPrice,
          line_total: lineTotal,
          batch_allocations: plan.allocations.map((a) => ({
            batch_id: a.batch_id,
            batch_number: a.batch_number,
            expiry_date: a.expiry_date,
            quantity_deducted: a.quantity_deducted,
            quantity_after: a.quantity_after,
          })),
        });

        if (plan.will_trigger_low_stock) {
          store.alerts.unshift({
            id: `alt-low-${Date.now()}-${med.id}`,
            alert_type: 'low_stock',
            medicine_id: med.id,
            severity: plan.remaining_after_dispense === 0 ? 'critical' : 'warning',
            channel: 'sms_sim',
            recipient: store.settings.alert_sms_recipient,
            message: `LOW STOCK after ${invoiceNumber}: ${med.generic_name} has ${plan.remaining_after_dispense} unit(s) left.`,
            delivery_status: 'sent_simulated',
            is_resolved: false,
            medicine_name: med.generic_name,
            batch_number: '—',
            created_at: new Date().toISOString(),
          });
        }
      }

      const discount = Math.min(subtotal, Math.max(0, Number(payload.discount_amount || 0)));
      const taxRate = Math.min(100, Math.max(0, Number(payload.tax_rate || 0)));
      const taxable = subtotal - discount;
      const taxAmount = Number(((taxable * taxRate) / 100).toFixed(2));
      const total = Number((taxable + taxAmount).toFixed(2));

      const invoice: Invoice = {
        id: invoiceId,
        invoice_number: invoiceNumber,
        customer_name: payload.customer_name?.trim() || 'Walk-in Customer',
        customer_phone: payload.customer_phone?.trim() || '',
        payment_method: payload.payment_method,
        payment_status: 'paid',
        subtotal: Number(subtotal.toFixed(2)),
        discount_amount: Number(discount.toFixed(2)),
        tax_rate: taxRate,
        tax_amount: taxAmount,
        total_amount: total,
        notes: payload.notes || '',
        cashier_name: currentUserName,
        created_at: new Date().toISOString(),
        items,
      };
      store.invoices = [invoice, ...(store.invoices || [])];
      saveDemoStore(store);
      return invoice;
    },
  };
}
