import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  Minus,
  Plus,
  Printer,
  Receipt,
  ScanLine,
  Search,
  ShoppingCart,
  Smartphone,
  Store,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { useConfirm } from '../components/ConfirmDialog';
import { InvoiceModal } from '../components/InvoiceModal';
import { LiquidCard } from '../components/LiquidCard';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { createApi } from '../lib/api';
import { downloadInvoicePdf, formatINR } from '../lib/invoicePdf';
import type { Invoice, Medicine, PaymentMethod } from '../types';

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayLabel(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatShortDay(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

interface CartLine {
  medicine: Medicine;
  quantity: number;
}

const CATEGORIES = ['Cardiovascular', 'Antibiotic', 'Analgesic', 'Respiratory', 'Vitamin', 'Antidiabetic', 'Gastro'];

const PAYMENT_OPTIONS: Array<{ id: PaymentMethod; label: string; icon: typeof Banknote }> = [
  { id: 'cash', label: 'Cash', icon: Banknote },
  { id: 'upi', label: 'UPI', icon: Smartphone },
  { id: 'card', label: 'Card', icon: CreditCard },
  { id: 'other', label: 'Other', icon: Wallet },
];

export function BillingPage() {
  const { user, accessToken, isPreviewMode } = useAuth();
  const { resolvedMode } = useTheme();
  const isDark = resolvedMode === 'dark';
  const qc = useQueryClient();
  const confirm = useConfirm();
  const toast = useToast();
  const api = createApi(accessToken, isPreviewMode, user?.full_name);

  const [tab, setTab] = useState<'pos' | 'history'>('pos');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [discount, setDiscount] = useState(0);
  const [taxRate, setTaxRate] = useState(0);
  const [notes, setNotes] = useState('');

  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null);
  const scanInputRef = useRef<HTMLInputElement | null>(null);

  const { data: medicines = [], isLoading: medsLoading } = useQuery({
    queryKey: ['medicines', isPreviewMode, 'billing'],
    queryFn: () => api.getMedicines(),
  });

  const { data: batches = [] } = useQuery({
    queryKey: ['batches', isPreviewMode, 'billing-lookup'],
    queryFn: () => api.getBatches(),
  });

  const { data: invoices = [], isLoading: invLoading } = useQuery({
    queryKey: ['invoices', isPreviewMode],
    queryFn: () => api.getInvoices(),
  });

  // Add medicine to current bill (enforces live valid stock limit)
  const addToCart = (med: Medicine, qtyToAdd = 1) => {
    if (med.valid_quantity <= 0) {
      toast(`${med.generic_name} has no valid non-expired stock available.`, 'danger');
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.medicine.id === med.id);
      if (idx >= 0) {
        const currentQty = prev[idx].quantity;
        const nextQty = currentQty + qtyToAdd;
        if (nextQty > med.valid_quantity) {
          toast(`Only ${med.valid_quantity} valid unit(s) of ${med.generic_name} available.`, 'warning');
          return prev;
        }
        const copy = [...prev];
        copy[idx] = { medicine: med, quantity: nextQty };
        toast(`Added ${med.generic_name} (Qty: ${nextQty})`, 'safe');
        return copy;
      }
      const qty = Math.min(qtyToAdd, med.valid_quantity);
      toast(`Added ${med.generic_name} to bill`, 'safe');
      return [...prev, { medicine: med, quantity: qty }];
    });
  };

  // Match scanned barcode (medicine EAN/UPC barcode OR batch barcode_qr / batch_number)
  const handleBarcodeMatch = (rawCode: string) => {
    const code = rawCode.trim().toLowerCase();
    if (!code) return;

    const exactMed = medicines.find(
      (m) =>
        (m.barcode && m.barcode.toLowerCase() === code) ||
        m.generic_name.toLowerCase() === code ||
        m.brand_name.toLowerCase() === code
    );
    if (exactMed) {
      addToCart(exactMed, 1);
      setSearch('');
      scanInputRef.current?.focus();
      return;
    }

    const matchedBatch = batches.find(
      (b) =>
        (b.barcode_qr && b.barcode_qr.toLowerCase() === code) ||
        b.batch_number.toLowerCase() === code
    );
    if (matchedBatch) {
      const med = medicines.find((m) => m.id === matchedBatch.medicine_id);
      if (med) {
        addToCart(med, 1);
        setSearch('');
        scanInputRef.current?.focus();
        return;
      }
    }

    // Fallback: if search matches a single medicine clearly, add it
    const partial = medicines.filter(
      (m) =>
        m.generic_name.toLowerCase().includes(code) ||
        m.brand_name.toLowerCase().includes(code) ||
        (m.barcode || '').toLowerCase().includes(code)
    );
    if (partial.length === 1) {
      addToCart(partial[0], 1);
      setSearch('');
      scanInputRef.current?.focus();
      return;
    }

    toast(`No medicine matched barcode "${rawCode}". Check Medicines catalog or search manually.`, 'warning');
  };

  const updateCartQty = (medId: string, nextQty: number) => {
    setCart((prev) => {
      if (nextQty <= 0) return prev.filter((c) => c.medicine.id !== medId);
      return prev.map((c) => {
        if (c.medicine.id !== medId) return c;
        if (nextQty > c.medicine.valid_quantity) {
          toast(`Max available valid stock for ${c.medicine.generic_name}: ${c.medicine.valid_quantity}`, 'warning');
          return { ...c, quantity: c.medicine.valid_quantity };
        }
        return { ...c, quantity: nextQty };
      });
    });
  };

  const removeFromCart = (medId: string) => {
    setCart((prev) => prev.filter((c) => c.medicine.id !== medId));
  };

  const clearCart = () => {
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setDiscount(0);
    setTaxRate(0);
    setNotes('');
    setPaymentMethod('cash');
  };

  const totals = useMemo(() => {
    const subtotal = cart.reduce((sum, line) => sum + Number(line.medicine.unit_price || 0) * line.quantity, 0);
    const safeDiscount = Math.min(subtotal, Math.max(0, Number(discount || 0)));
    const safeTaxRate = Math.min(100, Math.max(0, Number(taxRate || 0)));
    const taxable = subtotal - safeDiscount;
    const taxAmount = (taxable * safeTaxRate) / 100;
    const total = taxable + taxAmount;
    const unitCount = cart.reduce((sum, line) => sum + line.quantity, 0);
    return {
      subtotal: Number(subtotal.toFixed(2)),
      discount: Number(safeDiscount.toFixed(2)),
      taxAmount: Number(taxAmount.toFixed(2)),
      total: Number(total.toFixed(2)),
      unitCount,
    };
  }, [cart, discount, taxRate]);

  const saleMut = useMutation({
    mutationFn: () =>
      api.completeSale({
        items: cart.map((c) => ({ medicine_id: c.medicine.id, quantity: c.quantity })),
        customer_name: customerName.trim() || 'Walk-in Customer',
        customer_phone: customerPhone.trim(),
        payment_method: paymentMethod,
        discount_amount: totals.discount,
        tax_rate: taxRate,
        notes: notes.trim(),
      }),
    onSuccess: (invoice) => {
      // Sync ALL inventory views immediately
      qc.invalidateQueries({ queryKey: ['medicines'] });
      qc.invalidateQueries({ queryKey: ['medicines-palette'] });
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['alerts'] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
      setActiveInvoice(invoice);
      clearCart();
      toast(`Payment confirmed! Bill ${invoice.invoice_number} generated.`, 'safe');
    },
    onError: (err) => {
      toast(err instanceof Error ? err.message : 'Failed to complete sale.', 'danger');
    },
  });

  const handleConfirmPayment = async () => {
    if (!cart.length) {
      toast('Scan or add at least one medicine to the bill first.', 'warning');
      return;
    }
    const ok = await confirm({
      title: 'Confirm payment & complete sale?',
      description: `Charge ${formatINR(totals.total)} via ${paymentMethod.toUpperCase()} for ${totals.unitCount} unit(s) across ${cart.length} medicine(s). Stock will be deducted automatically via FEFO.`,
      detail: `${customerName.trim() || 'Walk-in Customer'} · ${formatINR(totals.total)}`,
      confirmLabel: 'OK — Confirm Payment',
      cancelLabel: 'Back to Bill',
      tone: 'accent',
    });
    if (ok) saleMut.mutate();
  };

  const filteredMeds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicines.filter((m) => {
      if (category && m.category.toLowerCase() !== category.toLowerCase()) return false;
      if (!q) return true;
      return (
        m.generic_name.toLowerCase().includes(q) ||
        m.brand_name.toLowerCase().includes(q) ||
        (m.barcode || '').toLowerCase().includes(q) ||
        m.manufacturer.toLowerCase().includes(q)
      );
    });
  }, [medicines, search, category]);

  const filteredInvoices = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (selectedDay && toLocalDateKey(inv.created_at) !== selectedDay) return false;
      if (!q) return true;
      return (
        inv.invoice_number.toLowerCase().includes(q) ||
        inv.customer_name.toLowerCase().includes(q) ||
        inv.payment_method.toLowerCase().includes(q) ||
        inv.items.some((i) => i.medicine_name.toLowerCase().includes(q))
      );
    });
  }, [invoices, historySearch, selectedDay]);

  const dailySales = useMemo(() => {
    const map = new Map<
      string,
      {
        dateKey: string;
        label: string;
        shortLabel: string;
        bills: number;
        units: number;
        cash: number;
        upi: number;
        cardOther: number;
        subtotal: number;
        discount: number;
        tax: number;
        total: number;
      }
    >();

    for (const inv of invoices) {
      const key = toLocalDateKey(inv.created_at);
      const entry =
        map.get(key) || {
          dateKey: key,
          label: formatDayLabel(key),
          shortLabel: formatShortDay(key),
          bills: 0,
          units: 0,
          cash: 0,
          upi: 0,
          cardOther: 0,
          subtotal: 0,
          discount: 0,
          tax: 0,
          total: 0,
        };
      const amt = Number(inv.total_amount || 0);
      entry.bills += 1;
      entry.units += inv.items.reduce((a, b) => a + b.quantity, 0);
      if (inv.payment_method === 'cash') entry.cash += amt;
      else if (inv.payment_method === 'upi') entry.upi += amt;
      else entry.cardOther += amt;
      entry.subtotal += Number(inv.subtotal || 0);
      entry.discount += Number(inv.discount_amount || 0);
      entry.tax += Number(inv.tax_amount || 0);
      entry.total += amt;
      map.set(key, entry);
    }

    return Array.from(map.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [invoices]);

  const dailyChartData = useMemo(
    () =>
      [...dailySales]
        .slice(0, 14)
        .reverse()
        .map((d) => ({
          ...d,
          total: Number(d.total.toFixed(2)),
        })),
    [dailySales]
  );

  const exportDailyCsv = () => {
    const headers = ['Date', 'Bills', 'Units Sold', 'Cash (INR)', 'UPI (INR)', 'Card/Other (INR)', 'Subtotal (INR)', 'Discount (INR)', 'Tax (INR)', 'Total Revenue (INR)'];
    const rows = dailySales.map((d) => [
      d.dateKey,
      d.bills,
      d.units,
      d.cash.toFixed(2),
      d.upi.toFixed(2),
      d.cardOther.toFixed(2),
      d.subtotal.toFixed(2),
      d.discount.toFixed(2),
      d.tax.toFixed(2),
      d.total.toFixed(2),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medistock_daily_sales_${toLocalDateKey(new Date().toISOString())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Daily sales history CSV downloaded.', 'safe');
  };

  const historyStats = useMemo(() => {
    const todayStr = toLocalDateKey(new Date().toISOString());
    const todayEntry = dailySales.find((d) => d.dateKey === todayStr);
    return {
      todayRevenue: todayEntry?.total ?? 0,
      todayBills: todayEntry?.bills ?? 0,
      totalRevenue: invoices.reduce((s, i) => s + Number(i.total_amount || 0), 0),
      totalBills: invoices.length,
      unitsSold: invoices.reduce((s, i) => s + i.items.reduce((a, b) => a + b.quantity, 0), 0),
      activeDays: dailySales.length,
    };
  }, [invoices, dailySales]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <div className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: 'var(--accent)' }}>
            Point of Sale · Barcode Billing
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight mt-0.5">Billing &amp; Invoices</h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Scan medicine barcodes one by one, confirm payment, print or download PDF bills, and auto-sync FEFO stock.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-full liquid-glass gap-0.5">
            {[
              ['pos', 'New Bill (POS)'],
              ['history', `Sales History (${invoices.length})`],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id as 'pos' | 'history')}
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
          <button
            type="button"
            onClick={() => {
              setTab('pos');
              setScannerOpen(true);
            }}
            className="liquid-btn-primary px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ScanLine className="w-4 h-4" />
            Scan Barcode
          </button>
        </div>
      </div>

      {!user?.shop_name?.trim() && (
        <LiquidCard className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-2 font-medium" style={{ color: 'var(--text-secondary)' }}>
            <Store className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            Set your personal shop / pharmacy name so it appears on every printed bill, PDF invoice &amp; QR label.
          </span>
          <Link
            to="/settings"
            className="font-bold underline whitespace-nowrap"
            style={{ color: 'var(--accent)' }}
          >
            Set Shop Name →
          </Link>
        </LiquidCard>
      )}

      {tab === 'pos' ? (
        <div className="grid grid-cols-1 xl:grid-cols-[1.28fr_0.72fr] gap-4 items-start">
          {/* LEFT: Barcode scanner input + medicine stock picker */}
          <div className="space-y-4">
            <LiquidCard className="p-4 space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (search.trim()) handleBarcodeMatch(search);
                }}
                className="flex flex-wrap gap-2"
              >
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                  <input
                    ref={scanInputRef}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Scan USB barcode or search medicine name / brand (press Enter to add)..."
                    className="liquid-input w-full rounded-full pl-10 pr-4 py-2.5 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="px-4 py-2.5 rounded-full liquid-glass text-xs font-semibold inline-flex items-center gap-1.5 hover:scale-[1.02] transition-transform"
                  title="Open camera / image barcode scanner"
                >
                  <ScanLine className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  Camera / Image
                </button>
                <button type="submit" className="liquid-btn-primary px-5 py-2.5 rounded-full text-xs font-semibold">
                  Quick Add
                </button>
              </form>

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
                      {cat || 'All'}
                    </button>
                  );
                })}
              </div>
            </LiquidCard>

            <LiquidCard className="p-4">
              {medsLoading ? (
                <div className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                  Loading medicine stock...
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[640px] overflow-y-auto pr-1">
                  {filteredMeds.map((m) => {
                    const outOfStock = m.valid_quantity <= 0;
                    const inCart = cart.find((c) => c.medicine.id === m.id);
                    return (
                      <div
                        key={m.id}
                        className={`rounded-2xl p-3.5 border flex flex-col justify-between gap-2.5 transition-all ${
                          outOfStock ? 'opacity-60' : 'hover:border-[var(--accent)]'
                        }`}
                        style={{
                          background: inCart ? 'var(--accent-soft)' : 'var(--input-bg)',
                          borderColor: inCart ? 'var(--accent)' : 'var(--glass-border)',
                        }}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-bold text-sm leading-snug">{m.generic_name}</div>
                            <span className="text-sm font-extrabold tabular-nums shrink-0" style={{ color: 'var(--accent)' }}>
                              {formatINR(m.unit_price)}
                            </span>
                          </div>
                          <div className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                            {m.brand_name} · {m.strength || m.dosage_form}
                          </div>
                          <div className="font-mono text-[10px] mt-1 truncate" style={{ color: 'var(--text-muted)' }}>
                            {m.barcode || 'No barcode'}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <StatusBadge
                            tone={outOfStock ? 'danger' : m.is_low_stock ? 'warning' : 'safe'}
                            label={outOfStock ? 'Out of stock' : `${m.valid_quantity} left`}
                            dot
                          />
                          <button
                            type="button"
                            disabled={outOfStock}
                            onClick={() => addToCart(m, 1)}
                            className="px-3 py-1.5 rounded-full text-xs font-semibold liquid-btn-primary inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {inCart ? `Add (${inCart.quantity})` : 'Add'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {filteredMeds.length === 0 && (
                    <div className="col-span-full py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      No medicines matched your search.
                    </div>
                  )}
                </div>
              )}
            </LiquidCard>
          </div>

          {/* RIGHT: Active Bill / Cart */}
          <LiquidCard strong className="p-5 space-y-4 xl:sticky xl:top-20">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="w-9 h-9 rounded-2xl flex items-center justify-center"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <ShoppingCart className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-base font-bold leading-tight">Current Bill</h2>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {cart.length} item(s) · {totals.unitCount} unit(s)
                  </p>
                </div>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-xs font-semibold hover:underline"
                  style={{ color: 'var(--danger)' }}
                >
                  Clear bill
                </button>
              )}
            </div>

            {/* Customer details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer name (Walk-in)"
                className="liquid-input rounded-2xl px-3.5 py-2 text-xs"
              />
              <input
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Phone (optional)"
                className="liquid-input rounded-2xl px-3.5 py-2 text-xs font-mono"
              />
            </div>

            {/* Cart items */}
            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {cart.length === 0 ? (
                <div
                  className="rounded-2xl border border-dashed py-10 px-4 text-center space-y-2"
                  style={{ borderColor: 'var(--input-border)', background: 'var(--input-bg)' }}
                >
                  <ScanLine className="w-6 h-6 mx-auto" style={{ color: 'var(--text-muted)' }} />
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Your bill is empty
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Scan a medicine barcode or click <strong>+ Add</strong> to start billing.
                  </div>
                </div>
              ) : (
                cart.map(({ medicine, quantity }) => (
                  <div
                    key={medicine.id}
                    className="rounded-2xl p-3 border flex items-center justify-between gap-2.5"
                    style={{ background: 'var(--input-bg)', borderColor: 'var(--glass-border)' }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{medicine.generic_name}</div>
                      <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {formatINR(medicine.unit_price)} × {quantity} ={' '}
                        <strong style={{ color: 'var(--text-primary)' }}>
                          {formatINR(medicine.unit_price * quantity)}
                        </strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(medicine.id, quantity - 1)}
                        className="w-7 h-7 rounded-full liquid-input flex items-center justify-center"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={medicine.valid_quantity}
                        value={quantity}
                        onChange={(e) => updateCartQty(medicine.id, Math.max(1, Number(e.target.value) || 1))}
                        className="w-11 text-center text-xs font-bold rounded-lg py-1 liquid-input tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => updateCartQty(medicine.id, quantity + 1)}
                        className="w-7 h-7 rounded-full liquid-input flex items-center justify-center"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(medicine.id)}
                        className="w-7 h-7 rounded-full flex items-center justify-center ml-0.5 hover:bg-[var(--danger-soft)]"
                        style={{ color: 'var(--danger)' }}
                        title="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Discount / GST */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider block mb-1" style={{ color: 'var(--text-muted)' }}>
                  Discount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={discount}
                  onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                  className="liquid-input w-full rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider block mb-1" style={{ color: 'var(--text-muted)' }}>
                  GST / Tax (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={taxRate}
                  onChange={(e) => setTaxRate(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                  className="liquid-input w-full rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums"
                />
              </div>
            </div>

            {/* Payment method pills */}
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Payment Method
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {PAYMENT_OPTIONS.map(({ id, label, icon: Icon }) => {
                  const active = paymentMethod === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPaymentMethod(id)}
                      className="py-2 rounded-2xl text-[11px] font-semibold flex flex-col items-center gap-1 border transition-all"
                      style={
                        active
                          ? { background: 'var(--pill-active)', color: 'var(--pill-active-fg)', borderColor: 'transparent' }
                          : { background: 'var(--input-bg)', color: 'var(--text-secondary)', borderColor: 'var(--glass-border)' }
                      }
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Prescription / doctor note (optional)"
              className="liquid-input w-full rounded-2xl px-3.5 py-2 text-xs"
            />

            {/* Totals Summary */}
            <div className="rounded-2xl p-3.5 space-y-1.5 text-xs border" style={{ background: 'var(--input-bg)', borderColor: 'var(--glass-border)' }}>
              <div className="flex justify-between">
                <span style={{ color: 'var(--text-muted)' }}>Subtotal</span>
                <span className="font-semibold tabular-nums">{formatINR(totals.subtotal)}</span>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between" style={{ color: 'var(--danger)' }}>
                  <span>Discount</span>
                  <span className="font-semibold tabular-nums">−{formatINR(totals.discount)}</span>
                </div>
              )}
              {totals.taxAmount > 0 && (
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-muted)' }}>Tax / GST ({taxRate}%)</span>
                  <span className="font-semibold tabular-nums">{formatINR(totals.taxAmount)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-2 border-t text-base font-extrabold" style={{ borderColor: 'var(--divider)' }}>
                <span>Total</span>
                <span className="tabular-nums" style={{ color: 'var(--accent)' }}>
                  {formatINR(totals.total)}
                </span>
              </div>
            </div>

            {/* Confirm Payment CTA */}
            <button
              type="button"
              disabled={!cart.length || saleMut.isPending}
              onClick={() => void handleConfirmPayment()}
              className="liquid-btn-primary w-full py-3 rounded-full text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saleMut.isPending ? 'Processing Sale...' : `OK · Confirm Payment (${formatINR(totals.total)})`}
            </button>
          </LiquidCard>
        </div>
      ) : (
        /* SALES HISTORY TAB */
        <div className="space-y-4">
          {/* KPI Summary Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <LiquidCard strong className="p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                Today&apos;s Revenue
              </div>
              <div className="text-3xl font-extrabold tabular-nums mt-1">{formatINR(historyStats.todayRevenue)}</div>
              <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                {historyStats.todayBills} bill(s) today
              </div>
            </LiquidCard>
            <LiquidCard className="p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--safe)' }}>
                Total Revenue (All Days)
              </div>
              <div className="text-3xl font-extrabold tabular-nums mt-1">{formatINR(historyStats.totalRevenue)}</div>
              <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                Across {historyStats.activeDays} active day(s)
              </div>
            </LiquidCard>
            <LiquidCard className="p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Total Bills Generated
              </div>
              <div className="text-3xl font-extrabold tabular-nums mt-1">{historyStats.totalBills}</div>
              <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                Completed &amp; paid
              </div>
            </LiquidCard>
            <LiquidCard className="p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Total Units Sold
              </div>
              <div className="text-3xl font-extrabold tabular-nums mt-1">{historyStats.unitsSold}</div>
              <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                Deducted via FEFO
              </div>
            </LiquidCard>
          </div>

          {/* Per-Day Selling Amount Chart + Summary Table */}
          {dailySales.length > 0 && (
            <div className="grid grid-cols-1 xl:grid-cols-[0.95fr_1.05fr] gap-4">
              <LiquidCard className="p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="text-base font-bold tracking-tight">Daily Revenue Chart</h2>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Click any bar to filter invoices for that day
                    </p>
                  </div>
                  <StatusBadge tone="safe" label={`Last ${dailyChartData.length} day(s)`} />
                </div>
                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={dailyChartData}
                      margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                      onClick={(state) => {
                        const idx = state?.activeTooltipIndex;
                        if (typeof idx === 'number' && dailyChartData[idx]) {
                          const key = dailyChartData[idx].dateKey;
                          setSelectedDay((prev) => (prev === key ? null : key));
                        }
                      }}
                    >
                      <defs>
                        <linearGradient id="dailySalesGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={isDark ? '#5EEAD4' : '#10B981'} />
                          <stop offset="100%" stopColor={isDark ? '#0D9488' : '#065F46'} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(6,78,59,0.08)'}
                      />
                      <XAxis
                        dataKey="shortLabel"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: isDark ? '#9EC0B6' : '#5D7873', fontSize: 11 }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => `₹${v}`}
                        tick={{ fill: isDark ? '#9EC0B6' : '#5D7873', fontSize: 11 }}
                      />
                      <Tooltip
                        formatter={(value: number) => [formatINR(value), 'Revenue']}
                        cursor={{ fill: isDark ? 'rgba(52,211,153,0.08)' : 'rgba(16,185,129,0.08)', radius: 8 }}
                        contentStyle={{
                          borderRadius: 14,
                          border: isDark ? '1px solid rgba(255,255,255,0.18)' : '1px solid rgba(255,255,255,0.9)',
                          background: isDark ? 'rgba(12,28,25,0.94)' : 'rgba(255,255,255,0.96)',
                          color: isDark ? '#EEFaf6' : '#0A1F1B',
                        }}
                      />
                      <Bar
                        dataKey="total"
                        fill="url(#dailySalesGrad)"
                        radius={[10, 10, 4, 4]}
                        maxBarSize={44}
                        style={{ cursor: 'pointer' }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </LiquidCard>

              <LiquidCard className="p-5 overflow-x-auto">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                    <div>
                      <h2 className="text-base font-bold tracking-tight">Per-Day Selling History</h2>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Exact daily totals broken down by payment method
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={exportDailyCsv}
                    className="px-3.5 py-1.5 rounded-full text-xs font-semibold liquid-input inline-flex items-center gap-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    Export CSV
                  </button>
                </div>

                <table className="w-full text-xs min-w-[540px]">
                  <thead>
                    <tr
                      className="text-left text-[10px] font-bold uppercase tracking-wider border-b"
                      style={{ color: 'var(--text-muted)', borderColor: 'var(--divider)' }}
                    >
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3 text-right">Bills</th>
                      <th className="py-2 pr-3 text-right">Units</th>
                      <th className="py-2 pr-3 text-right">Cash</th>
                      <th className="py-2 pr-3 text-right">UPI</th>
                      <th className="py-2 pr-3 text-right">Card/Other</th>
                      <th className="py-2 text-right">Day Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--divider)' }}>
                    {dailySales.map((d) => {
                      const active = selectedDay === d.dateKey;
                      const isToday = d.dateKey === toLocalDateKey(new Date().toISOString());
                      return (
                        <tr
                          key={d.dateKey}
                          onClick={() => setSelectedDay((prev) => (prev === d.dateKey ? null : d.dateKey))}
                          className="cursor-pointer transition-colors hover:bg-[var(--row-hover)]"
                          style={active ? { background: 'var(--accent-soft)' } : undefined}
                        >
                          <td className="py-2.5 pr-3 font-semibold whitespace-nowrap">
                            {d.label}{' '}
                            {isToday && (
                              <span
                                className="ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                                style={{ background: 'var(--safe-soft)', color: 'var(--safe)' }}
                              >
                                Today
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">{d.bills}</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">{d.units}</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {formatINR(d.cash)}
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {formatINR(d.upi)}
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {formatINR(d.cardOther)}
                          </td>
                          <td className="py-2.5 text-right font-extrabold tabular-nums" style={{ color: 'var(--accent)' }}>
                            {formatINR(d.total)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </LiquidCard>
            </div>
          )}

          {/* Individual Invoices List */}
          <LiquidCard className="p-5 space-y-3 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 max-w-md min-w-[220px]">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                <input
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search invoice #, customer, payment, or medicine..."
                  className="liquid-input w-full rounded-full pl-10 pr-4 py-2 text-xs"
                />
              </div>
              {selectedDay && (
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  Showing: {formatDayLabel(selectedDay)}
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {invLoading ? (
              <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Loading sales history...
              </div>
            ) : (
              <table className="w-full text-sm min-w-[760px]">
                <thead>
                  <tr className="text-left text-[11px] font-bold uppercase tracking-wider border-b" style={{ color: 'var(--text-muted)', borderColor: 'var(--divider)' }}>
                    <th className="py-2.5 pr-4">Invoice #</th>
                    <th className="py-2.5 pr-4">Customer</th>
                    <th className="py-2.5 pr-4">Items</th>
                    <th className="py-2.5 pr-4">Payment</th>
                    <th className="py-2.5 pr-4 text-right">Total</th>
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--divider)' }}>
                  {filteredInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-[var(--row-hover)]">
                      <td className="py-3 pr-4 font-mono text-xs font-bold">{inv.invoice_number}</td>
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-xs">{inv.customer_name}</div>
                        {inv.customer_phone && (
                          <div className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                            {inv.customer_phone}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {inv.items.reduce((s, i) => s + i.quantity, 0)} unit(s) · {inv.items.length} med(s)
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge tone="safe" label={inv.payment_method.toUpperCase()} dot />
                      </td>
                      <td className="py-3 pr-4 text-right font-bold tabular-nums">{formatINR(inv.total_amount)}</td>
                      <td className="py-3 pr-4 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {new Date(inv.created_at).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setActiveInvoice(inv)}
                            className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)]"
                            title="View & Print bill"
                          >
                            <Receipt className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveInvoice(inv);
                              window.setTimeout(() => window.print(), 200);
                            }}
                            className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)]"
                            title="Print"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadInvoicePdf(inv, {
                                shop_name: user?.shop_name || 'MediStock',
                                shop_address: user?.shop_address || '',
                                shop_phone: user?.shop_phone || '',
                                shop_gst: user?.shop_gst || '',
                              })
                            }
                            className="p-1.5 rounded-xl hover:bg-[var(--accent-soft)]"
                            title="Download PDF"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredInvoices.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                        No bills generated yet. Switch to <strong>New Bill (POS)</strong> to scan and bill medicines.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </LiquidCard>
        </div>
      )}

      <BarcodeScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} onDetected={handleBarcodeMatch} />
      <InvoiceModal
        invoice={activeInvoice}
        onClose={() => setActiveInvoice(null)}
        onNewBill={
          tab === 'pos'
            ? () => {
                clearCart();
                scanInputRef.current?.focus();
              }
            : undefined
        }
      />
    </div>
  );
}
