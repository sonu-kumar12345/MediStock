/**
 * Direct Supabase PostgreSQL + RLS + atomic dispense_fefo RPC client.
 * Runs right from the browser with the public publishable key (no service_role needed,
 * zero CORS issues, instant Vercel deployment!).
 */

import { supabase } from './supabase';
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

function daysUntil(dateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr.slice(0, 10) + 'T00:00:00');
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

function getClient() {
  if (!supabase) throw new Error('Supabase client is not configured.');
  return supabase;
}

function triggerCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function fetchCore() {
  const sb = getClient();
  const [settingsRes, medsRes, batchesRes, supsRes] = await Promise.all([
    sb.from('app_settings').select('*').eq('id', 1).maybeSingle(),
    sb.from('medicines').select('*').order('generic_name', { ascending: true }),
    sb.from('medicine_batches').select('*').order('expiry_date', { ascending: true }),
    sb.from('suppliers').select('*').order('company_name', { ascending: true }),
  ]);
  if (medsRes.error) throw medsRes.error;
  if (batchesRes.error) throw batchesRes.error;
  if (supsRes.error) throw supsRes.error;

  const settings: AppSettings = (settingsRes.data as AppSettings | null) || {
    id: 1,
    near_expiry_days: 90,
    critical_expiry_days: 30,
    email_alerts_enabled: true,
    sms_alerts_enabled: true,
    alert_email_recipient: 'pharmacy-alerts@medistock.local',
    alert_sms_recipient: '+91-90000-00000',
  };
  const meds = medsRes.data || [];
  const batchesRaw = batchesRes.data || [];
  const suppliers = (supsRes.data || []) as Supplier[];
  const medMap = new Map(meds.map((m) => [m.id, m]));
  const supMap = new Map(suppliers.map((s) => [s.id, s]));

  const batches: MedicineBatch[] = batchesRaw.map((b) => {
    const days = daysUntil(String(b.expiry_date));
    const expiryStatus = days < 0 ? 'expired' : days <= settings.near_expiry_days ? 'near_expiry' : 'safe';
    const isCritical = days < 0 || days <= settings.critical_expiry_days;
    const med = medMap.get(b.medicine_id);
    const sup = b.supplier_id ? supMap.get(b.supplier_id) : undefined;
    return {
      ...b,
      medicine_name: med?.generic_name || 'Unknown',
      brand_name: med?.brand_name || '',
      category: med?.category || 'General',
      strength: med?.strength || '',
      supplier_name: sup?.company_name || '',
      days_to_expiry: days,
      expiry_status: expiryStatus,
      is_critical: isCritical,
      recommended_action:
        expiryStatus === 'expired'
          ? 'Remove from shelf / Quarantine'
          : expiryStatus === 'near_expiry'
            ? isCritical
              ? 'Urgent FEFO dispatch'
              : 'Prioritize FEFO dispatch'
            : 'Normal storage',
    } as MedicineBatch;
  });

  const medicines: Medicine[] = meds.map((m) => {
    const list = batches.filter((b) => b.medicine_id === m.id);
    const validQty = list
      .filter((b) => b.status === 'active' && b.expiry_status !== 'expired')
      .reduce((acc, b) => acc + Number(b.quantity_remaining), 0);
    const totalQty = list.reduce((acc, b) => acc + Number(b.quantity_remaining), 0);
    const next = list.find((b) => b.status === 'active' && b.quantity_remaining > 0 && b.expiry_status !== 'expired');
    return {
      ...m,
      unit_price: Number(m.unit_price),
      total_quantity: totalQty,
      valid_quantity: validQty,
      batch_count: list.length,
      expired_batch_count: list.filter((b) => b.expiry_status === 'expired' && b.quantity_remaining > 0).length,
      near_expiry_batch_count: list.filter((b) => b.expiry_status === 'near_expiry' && b.quantity_remaining > 0).length,
      is_low_stock: validQty <= Number(m.min_stock_threshold),
      next_fefo_expiry: next?.expiry_date || null,
      next_fefo_batch: next?.batch_number || null,
    } as Medicine;
  });

  return { settings, medicines, batches, suppliers };
}

async function currentUserId(): Promise<string> {
  const sb = getClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) throw new Error('Authentication required.');
  return data.user.id;
}

export const supabaseApi = {
  async getDashboard(): Promise<DashboardData> {
    const sb = getClient();
    const [{ settings, medicines, batches }, alertsRes] = await Promise.all([
      fetchCore(),
      sb.from('alert_notifications').select('id', { count: 'exact', head: true }).eq('is_resolved', false),
    ]);
    const active = batches.filter((b) => b.quantity_remaining > 0 && b.status !== 'depleted');
    const safeCount = active.filter((b) => b.expiry_status === 'safe').length;
    const nearCount = active.filter((b) => b.expiry_status === 'near_expiry').length;
    const expCount = active.filter((b) => b.expiry_status === 'expired').length;
    const lowCount = medicines.filter((m) => m.is_low_stock).length;
    const validUnits = active
      .filter((b) => b.status === 'active' && b.expiry_status !== 'expired')
      .reduce((s, b) => s + Number(b.quantity_remaining), 0);

    const catTotals: Record<string, number> = {};
    for (const b of active) catTotals[b.category] = (catTotals[b.category] || 0) + Number(b.quantity_remaining);
    const stockByCat = Object.entries(catTotals)
      .map(([category, quantity]) => ({ category, quantity }))
      .sort((a, b) => b.quantity - a.quantity);

    const fefo = active
      .filter((b) => b.status === 'active' && b.expiry_status !== 'expired')
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
      .slice(0, 8);

    return {
      thresholds: {
        near_expiry_days: settings.near_expiry_days,
        critical_expiry_days: settings.critical_expiry_days,
      },
      kpis: {
        total_medicines: medicines.length,
        total_batches: active.length,
        total_valid_units: validUnits,
        expired_batches: expCount,
        near_expiry_batches: nearCount,
        safe_batches: safeCount,
        low_stock_medicines: lowCount,
        open_alerts: alertsRes.count || 0,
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
    const { medicines } = await fetchCore();
    let rows = medicines;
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
    const sb = getClient();
    const uid = await currentUserId();
    const { data, error } = await sb
      .from('medicines')
      .insert({
        generic_name: payload.generic_name,
        brand_name: payload.brand_name || '',
        category: payload.category || 'Cardiovascular',
        manufacturer: payload.manufacturer || '',
        dosage_form: payload.dosage_form || 'Tablet',
        strength: payload.strength || '',
        unit_price: Number(payload.unit_price || 0),
        min_stock_threshold: Number(payload.min_stock_threshold || 50),
        barcode: payload.barcode || null,
        created_by: uid,
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateMedicine(id: string, payload: Partial<Medicine>) {
    const sb = getClient();
    const { data, error } = await sb
      .from('medicines')
      .update({
        generic_name: payload.generic_name,
        brand_name: payload.brand_name,
        category: payload.category,
        manufacturer: payload.manufacturer,
        dosage_form: payload.dosage_form,
        strength: payload.strength,
        unit_price: payload.unit_price,
        min_stock_threshold: payload.min_stock_threshold,
        barcode: payload.barcode || null,
      })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async deleteMedicine(id: string) {
    const sb = getClient();
    const { error } = await sb.from('medicines').delete().eq('id', id);
    if (error) throw error;
    return { deleted: true };
  },

  async getBatches(params?: { expiry_filter?: string; status_filter?: string; medicine_id?: string; search?: string }): Promise<MedicineBatch[]> {
    const { batches } = await fetchCore();
    let rows = batches;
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
    if (payload.quantity_received <= 0) throw new Error('Quantity received must be greater than zero.');
    if (payload.expiry_date <= payload.manufacturing_date) {
      throw new Error('Expiry date must be after the manufacturing date.');
    }
    const isExpired = daysUntil(payload.expiry_date) < 0;
    if (isExpired && payload.expired_policy === 'reject') {
      throw new Error('Batch is already expired and was rejected on intake.');
    }
    const sb = getClient();
    const uid = await currentUserId();
    const status = isExpired ? 'quarantined' : 'active';
    const { data: batch, error } = await sb
      .from('medicine_batches')
      .insert({
        medicine_id: payload.medicine_id,
        supplier_id: payload.supplier_id || null,
        batch_number: payload.batch_number.trim(),
        barcode_qr: payload.barcode_qr || null,
        quantity_received: payload.quantity_received,
        quantity_remaining: payload.quantity_received,
        manufacturing_date: payload.manufacturing_date,
        expiry_date: payload.expiry_date,
        status,
        purchase_price: payload.purchase_price || 0,
        notes: payload.notes || '',
      })
      .select()
      .single();
    if (error) throw error;

    await sb.from('stock_transactions').insert({
      transaction_type: isExpired ? 'quarantine' : 'stock_in',
      medicine_id: payload.medicine_id,
      batch_id: batch.id,
      quantity: payload.quantity_received,
      recipient_or_department: 'Receiving Bay',
      reference_note: isExpired ? 'Expired on intake — quarantined' : payload.notes || 'Stock-in receipt',
      performed_by: uid,
    });

    if (isExpired) {
      await sb.from('alert_notifications').insert({
        alert_type: 'quarantine',
        medicine_id: payload.medicine_id,
        batch_id: batch.id,
        severity: 'critical',
        channel: 'in_app',
        recipient: 'Pharmacy QA',
        message: `Batch ${batch.batch_number} arrived expired and was quarantined on intake.`,
        delivery_status: 'logged',
      });
    }

    return {
      intake_action: isExpired ? 'quarantine' : 'accept',
      message: isExpired
        ? 'Expired batch flagged and placed into Quarantine with QA alert logged.'
        : 'Batch validated and accepted into active stock.',
    };
  },

  async batchAction(batchId: string, action: 'quarantine' | 'dispose' | 'restore', reason = '') {
    const sb = getClient();
    const uid = await currentUserId();
    const { data: b, error: fe } = await sb.from('medicine_batches').select('*').eq('id', batchId).single();
    if (fe || !b) throw new Error('Batch not found.');
    const qty = Number(b.quantity_remaining);
    const newStatus = action === 'quarantine' ? 'quarantined' : action === 'dispose' ? 'depleted' : qty > 0 ? 'active' : 'depleted';
    const newQty = action === 'dispose' ? 0 : qty;
    const { data, error } = await sb
      .from('medicine_batches')
      .update({ status: newStatus, quantity_remaining: newQty })
      .eq('id', batchId)
      .select()
      .single();
    if (error) throw error;
    if (qty > 0) {
      await sb.from('stock_transactions').insert({
        transaction_type: action === 'dispose' ? 'disposal' : action === 'quarantine' ? 'quarantine' : 'adjustment',
        medicine_id: b.medicine_id,
        batch_id: batchId,
        quantity: qty,
        recipient_or_department: 'Compliance / QA',
        reference_note: reason || `Batch ${action}`,
        performed_by: uid,
      });
    }
    return data;
  },

  async getTransactions(): Promise<StockTransaction[]> {
    const sb = getClient();
    const [txRes, medsRes, batRes] = await Promise.all([
      sb.from('stock_transactions').select('*').order('created_at', { ascending: false }).limit(150),
      sb.from('medicines').select('id,generic_name'),
      sb.from('medicine_batches').select('id,batch_number'),
    ]);
    if (txRes.error) throw txRes.error;
    const medMap = new Map((medsRes.data || []).map((m) => [m.id, m.generic_name]));
    const batMap = new Map((batRes.data || []).map((b) => [b.id, b.batch_number]));
    return (txRes.data || []).map((t) => ({
      ...t,
      medicine_name: medMap.get(t.medicine_id) || 'Unknown',
      batch_number: batMap.get(t.batch_id) || '—',
    })) as StockTransaction[];
  },

  async previewFefo(medicineId: string, quantity: number): Promise<FefoPreviewResponse> {
    const { medicines, batches } = await fetchCore();
    const med = medicines.find((m) => m.id === medicineId);
    if (!med) throw new Error('Medicine not found.');
    const eligible = batches
      .filter((b) => b.medicine_id === medicineId && b.status === 'active' && b.quantity_remaining > 0 && b.expiry_status !== 'expired')
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
    const available = eligible.reduce((s, b) => s + Number(b.quantity_remaining), 0);
    if (available < quantity) {
      throw new Error(`Insufficient valid non-expired stock. Available: ${available}, Requested: ${quantity}.`);
    }
    let rem = quantity;
    const allocations: FefoAllocationLine[] = [];
    for (const b of eligible) {
      if (rem <= 0) break;
      const take = Math.min(Number(b.quantity_remaining), rem);
      const after = Number(b.quantity_remaining) - take;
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
    const afterTotal = available - quantity;
    return {
      medicine_id: med.id,
      medicine_name: med.generic_name,
      requested_quantity: quantity,
      available_valid_stock: available,
      remaining_after_dispense: afterTotal,
      will_trigger_low_stock: afterTotal <= med.min_stock_threshold,
      allocations,
    };
  },

  async dispenseFefo(payload: {
    medicine_id: string;
    quantity: number;
    recipient_or_department: string;
    reference_note: string;
  }): Promise<FefoPreviewResponse> {
    const sb = getClient();
    const { data, error } = await sb.rpc('dispense_fefo', {
      p_medicine_id: payload.medicine_id,
      p_quantity: payload.quantity,
      p_recipient: payload.recipient_or_department || '',
      p_reference_note: payload.reference_note || 'FEFO auto-allocation',
    });
    if (error) throw new Error(error.message);
    return {
      medicine_id: data.medicine_id,
      medicine_name: data.medicine_name,
      requested_quantity: data.total_dispensed,
      available_valid_stock: data.remaining_valid_stock + data.total_dispensed,
      remaining_after_dispense: data.remaining_valid_stock,
      will_trigger_low_stock: false,
      allocations: data.allocations || [],
    };
  },

  async getAlerts(): Promise<AlertNotification[]> {
    const sb = getClient();
    const [aRes, mRes, bRes] = await Promise.all([
      sb.from('alert_notifications').select('*').order('created_at', { ascending: false }).limit(250),
      sb.from('medicines').select('id,generic_name'),
      sb.from('medicine_batches').select('id,batch_number'),
    ]);
    if (aRes.error) throw aRes.error;
    const medMap = new Map((mRes.data || []).map((m) => [m.id, m.generic_name]));
    const batMap = new Map((bRes.data || []).map((b) => [b.id, b.batch_number]));
    return (aRes.data || []).map((a) => ({
      ...a,
      medicine_name: medMap.get(a.medicine_id) || 'Unknown',
      batch_number: a.batch_id ? batMap.get(a.batch_id) || '—' : '—',
    })) as AlertNotification[];
  },

  async runAlertScan(): Promise<{ scanned_batches: number; new_alerts_created: number }> {
    const sb = getClient();
    const { settings, batches } = await fetchCore();
    const { data: existing } = await sb
      .from('alert_notifications')
      .select('alert_type,medicine_id,batch_id,channel')
      .eq('is_resolved', false);
    const keys = new Set((existing || []).map((e) => `${e.alert_type}:${e.batch_id || e.medicine_id}:${e.channel}`));
    const toInsert: Array<Record<string, unknown>> = [];

    for (const b of batches) {
      if (b.quantity_remaining <= 0 || b.status === 'depleted') continue;
      if (b.expiry_status === 'expired' || b.expiry_status === 'near_expiry') {
        const ch = settings.email_alerts_enabled ? 'email_sim' : 'in_app';
        const key = `${b.expiry_status}:${b.id}:${ch}`;
        if (!keys.has(key)) {
          toInsert.push({
            alert_type: b.expiry_status,
            medicine_id: b.medicine_id,
            batch_id: b.id,
            severity: b.is_critical ? 'critical' : 'warning',
            channel: ch,
            recipient: ch === 'email_sim' ? settings.alert_email_recipient : 'Inventory Team',
            message:
              b.expiry_status === 'expired'
                ? `EXPIRED: ${b.medicine_name} (${b.batch_number}) expired ${Math.abs(b.days_to_expiry)}d ago.`
                : `NEAR EXPIRY: ${b.medicine_name} (${b.batch_number}) expires in ${b.days_to_expiry}d.`,
            delivery_status: ch === 'email_sim' ? 'sent_simulated' : 'logged',
          });
        }
      }
    }
    if (toInsert.length > 0) {
      const { error } = await sb.from('alert_notifications').insert(toInsert);
      if (error) throw error;
    }
    return { scanned_batches: batches.length, new_alerts_created: toInsert.length };
  },

  async resolveAlert(id: string) {
    const sb = getClient();
    const uid = await currentUserId();
    const { data, error } = await sb
      .from('alert_notifications')
      .update({ is_resolved: true, resolved_by: uid, resolved_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async getSuppliers(): Promise<Supplier[]> {
    const { suppliers, batches } = await fetchCore();
    return suppliers.map((s) => {
      const list = batches.filter((b) => b.supplier_id === s.id);
      return {
        ...s,
        batch_count: list.length,
        total_units_remaining: list.reduce((sum, b) => sum + Number(b.quantity_remaining), 0),
      };
    });
  },

  async createSupplier(payload: Partial<Supplier>) {
    const sb = getClient();
    const { data, error } = await sb.from('suppliers').insert(payload).select().single();
    if (error) throw error;
    return data;
  },

  async updateSupplier(id: string, payload: Partial<Supplier>) {
    const sb = getClient();
    const { data, error } = await sb.from('suppliers').update(payload).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },

  async deleteSupplier(id: string) {
    const sb = getClient();
    const { error } = await sb.from('suppliers').delete().eq('id', id);
    if (error) throw error;
    return { deleted: true };
  },

  async getReportLogs(): Promise<ReportLog[]> {
    const sb = getClient();
    const { data, error } = await sb.from('report_logs').select('*').order('created_at', { ascending: false }).limit(50);
    if (error) throw error;
    return (data || []) as ReportLog[];
  },

  async exportReport(reportType: ReportLog['report_type'], fileFormat: 'pdf' | 'csv') {
    const sb = getClient();
    const uid = await currentUserId();
    const { medicines, batches } = await fetchCore();
    let headers: string[] = [];
    let rows: Array<Array<string | number>> = [];

    if (reportType === 'expiry') {
      headers = ['Medicine', 'Batch', 'Category', 'Expiry Date', 'Days Left', 'Qty Left', 'Status'];
      rows = batches
        .filter((b) => b.expiry_status !== 'safe' && b.quantity_remaining > 0)
        .map((b) => [b.medicine_name, b.batch_number, b.category, b.expiry_date, b.days_to_expiry, b.quantity_remaining, b.expiry_status]);
    } else if (reportType === 'low_stock') {
      headers = ['Medicine', 'Brand', 'Category', 'Valid Stock', 'Min Threshold', 'Next Expiry'];
      rows = medicines
        .filter((m) => m.is_low_stock)
        .map((m) => [m.generic_name, m.brand_name, m.category, m.valid_quantity, m.min_stock_threshold, m.next_fefo_expiry || '—']);
    } else if (reportType === 'fefo') {
      headers = ['Priority', 'Medicine', 'Batch', 'Expiry Date', 'Days Left', 'Qty Left', 'Supplier'];
      rows = batches
        .filter((b) => b.status === 'active' && b.expiry_status !== 'expired' && b.quantity_remaining > 0)
        .map((b, i) => [i + 1, b.medicine_name, b.batch_number, b.expiry_date, b.days_to_expiry, b.quantity_remaining, b.supplier_name || '—']);
    } else if (reportType === 'transactions') {
      const txs = await this.getTransactions();
      headers = ['Timestamp', 'Type', 'Medicine', 'Batch', 'Qty', 'Department', 'Note'];
      rows = txs.map((t) => [t.created_at.slice(0, 19), t.transaction_type, t.medicine_name, t.batch_number, t.quantity, t.recipient_or_department, t.reference_note]);
    } else {
      headers = ['Medicine', 'Brand', 'Category', 'Batches', 'Valid Qty', 'Total Qty', 'Est. Value'];
      rows = medicines.map((m) => [m.generic_name, m.brand_name, m.category, m.batch_count, m.valid_quantity, m.total_quantity, (m.unit_price * m.valid_quantity).toFixed(2)]);
    }

    await sb.from('report_logs').insert({
      report_type: reportType,
      file_format: fileFormat,
      filters_json: { row_count: rows.length },
      generated_by: uid,
    });

    if (fileFormat === 'csv') triggerCsv(`medistock_${reportType}.csv`, headers, rows);
    else window.print();
  },

  async lookupCode(code: string) {
    const { medicines, batches } = await fetchCore();
    const batch = batches.find(
      (b) => b.barcode_qr?.toLowerCase() === code.toLowerCase() || b.batch_number.toLowerCase() === code.toLowerCase()
    );
    if (batch) return { match_type: 'batch' as const, batch };
    const med = medicines.find((m) => m.barcode?.toLowerCase() === code.toLowerCase());
    if (med) return { match_type: 'medicine' as const, medicine: med, batches: batches.filter((b) => b.medicine_id === med.id) };
    throw new Error(`No medicine or batch matched code "${code}".`);
  },

  async getSettings(): Promise<AppSettings> {
    return (await fetchCore()).settings;
  },

  async updateSettings(payload: Partial<AppSettings>): Promise<AppSettings> {
    const sb = getClient();
    const uid = await currentUserId();
    const { data, error } = await sb.from('app_settings').update({ ...payload, updated_by: uid }).eq('id', 1).select().single();
    if (error) throw error;
    return data as AppSettings;
  },

  async updateMyColorMode(color_mode: ColorMode) {
    const sb = getClient();
    const uid = await currentUserId();
    await sb.from('profiles').update({ color_mode }).eq('id', uid);
    return { color_mode };
  },

  async getUsers(): Promise<UserProfile[]> {
    const sb = getClient();
    const { data, error } = await sb
      .from('profiles')
      .select('id,full_name,email,role,color_mode,last_login_at,created_at')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []) as UserProfile[];
  },

  async updateUserRole(userId: string, role: 'admin' | 'staff') {
    const sb = getClient();
    const { data, error } = await sb.from('profiles').update({ role }).eq('id', userId).select().single();
    if (error) throw error;
    return data;
  },

  async getInvoices(): Promise<Invoice[]> {
    const sb = getClient();
    const [invRes, itemsRes] = await Promise.all([
      sb.from('invoices').select('*').order('created_at', { ascending: false }).limit(100),
      sb.from('invoice_items').select('*'),
    ]);
    if (invRes.error) throw invRes.error;
    if (itemsRes.error) throw itemsRes.error;

    const byInv = new Map<string, InvoiceItem[]>();
    for (const raw of itemsRes.data || []) {
      const list = byInv.get(raw.invoice_id) || [];
      list.push({
        ...raw,
        unit_price: Number(raw.unit_price),
        line_total: Number(raw.line_total),
        batch_allocations: Array.isArray(raw.batch_allocations) ? raw.batch_allocations : [],
      });
      byInv.set(raw.invoice_id, list);
    }

    return (invRes.data || []).map((inv) => ({
      ...inv,
      subtotal: Number(inv.subtotal),
      discount_amount: Number(inv.discount_amount),
      tax_rate: Number(inv.tax_rate),
      tax_amount: Number(inv.tax_amount),
      total_amount: Number(inv.total_amount),
      items: byInv.get(inv.id) || [],
    })) as Invoice[];
  },

  async completeSale(payload: CompleteSalePayload): Promise<Invoice> {
    const sb = getClient();
    const { data, error } = await sb.rpc('complete_sale', {
      p_items: payload.items,
      p_customer_name: payload.customer_name || 'Walk-in Customer',
      p_customer_phone: payload.customer_phone || '',
      p_payment_method: payload.payment_method,
      p_discount_amount: payload.discount_amount || 0,
      p_tax_rate: payload.tax_rate || 0,
      p_notes: payload.notes || '',
    });
    if (error) throw new Error(error.message);
    return {
      ...(data as Invoice),
      subtotal: Number(data.subtotal),
      discount_amount: Number(data.discount_amount),
      tax_rate: Number(data.tax_rate),
      tax_amount: Number(data.tax_amount),
      total_amount: Number(data.total_amount),
      items: (data.items || []).map((item: InvoiceItem) => ({
        ...item,
        unit_price: Number(item.unit_price),
        line_total: Number(item.line_total),
      })),
    };
  },
};
