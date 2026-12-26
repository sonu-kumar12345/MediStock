import { CheckCircle2, Download, Printer, Receipt } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Modal } from './Modal';
import { StatusBadge } from './StatusBadge';
import { downloadInvoicePdf, formatINR } from '../lib/invoicePdf';
import type { Invoice } from '../types';

export function InvoiceModal({
  invoice,
  onClose,
  onNewBill,
}: {
  invoice: Invoice | null;
  onClose: () => void;
  onNewBill?: () => void;
}) {
  const { user } = useAuth();
  if (!invoice) return null;

  const shopName = user?.shop_name?.trim() || 'MediStock';
  const shopDetails = {
    shop_name: shopName,
    shop_address: user?.shop_address || '',
    shop_phone: user?.shop_phone || '',
    shop_gst: user?.shop_gst || '',
  };
  const shopMetaLine = [
    user?.shop_address?.trim(),
    user?.shop_phone?.trim(),
    user?.shop_gst?.trim() ? `GST/DL: ${user.shop_gst.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title="Payment Confirmed — Invoice"
      subtitle={`Bill ${invoice.invoice_number} generated & stock updated automatically via FEFO.`}
      width="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Printable Invoice Sheet */}
        <div
          id="medistock-printable-invoice"
          className="rounded-2xl border p-5 sm:p-6 space-y-5 bg-white text-slate-900 border-emerald-200"
        >
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-emerald-100">
            <div>
              <div className="flex items-center gap-2 text-emerald-700 font-extrabold text-xl tracking-tight">
                <Receipt className="w-5 h-5" />
                {shopName}
              </div>
              <div className="text-[11px] font-medium text-slate-500 mt-0.5">
                {shopMetaLine || 'Medicine Expiry & Stock Monitoring · POS Invoice'}
              </div>
            </div>
            <div className="text-left sm:text-right space-y-1">
              <div className="font-mono text-sm font-bold text-emerald-900">{invoice.invoice_number}</div>
              <div className="text-[11px] text-slate-500">
                {new Date(invoice.created_at).toLocaleString('en-IN')}
              </div>
              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                <CheckCircle2 className="w-3 h-3" />
                PAID · {invoice.payment_method.toUpperCase()}
              </div>
            </div>
          </div>

          {/* Customer / Cashier meta */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-emerald-50/70 p-3.5 text-xs">
            <div>
              <div className="text-[10px] font-bold tracking-wider uppercase text-emerald-800">Bill To</div>
              <div className="font-bold text-slate-900 mt-0.5">{invoice.customer_name || 'Walk-in Customer'}</div>
              {invoice.customer_phone && <div className="text-slate-600 font-mono">{invoice.customer_phone}</div>}
            </div>
            <div className="sm:text-right">
              <div className="text-[10px] font-bold tracking-wider uppercase text-emerald-800">Billed By</div>
              <div className="font-semibold text-slate-900 mt-0.5">{invoice.cashier_name || 'Pharmacy Staff'}</div>
              <div className="text-slate-500">{invoice.items.reduce((s, i) => s + i.quantity, 0)} total unit(s) sold</div>
            </div>
          </div>

          {/* Line items */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[10px] font-bold uppercase tracking-wider text-emerald-900 border-b border-emerald-200">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-3">Medicine</th>
                  <th className="py-2 pr-3">Batch(es)</th>
                  <th className="py-2 pr-3 text-right">Qty</th>
                  <th className="py-2 pr-3 text-right">Price</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoice.items.map((item, idx) => (
                  <tr key={`${item.medicine_id}-${idx}`}>
                    <td className="py-2.5 pr-2 text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-bold text-slate-900">
                        {item.medicine_name}{' '}
                        {item.strength && <span className="font-normal text-slate-500">{item.strength}</span>}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {item.brand_name ? `${item.brand_name} · ` : ''}
                        {item.barcode || 'No barcode'}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[10px] text-slate-600">
                      {item.batch_allocations?.length
                        ? item.batch_allocations.map((a) => `${a.batch_number} (×${a.quantity_deducted})`).join(', ')
                        : '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{item.quantity}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{formatINR(item.unit_price)}</td>
                    <td className="py-2.5 text-right font-bold tabular-nums text-slate-900">
                      {formatINR(item.line_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="flex flex-wrap items-end justify-between gap-4 pt-3 border-t border-emerald-200">
            <div className="text-[11px] text-slate-500 max-w-xs space-y-1">
              {invoice.notes && (
                <div>
                  <span className="font-semibold text-slate-700">Note:</span> {invoice.notes}
                </div>
              )}
              <div>Stock automatically deducted via FEFO (First Expiry, First Out).</div>
            </div>
            <div className="w-full sm:w-64 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span className="font-semibold tabular-nums">{formatINR(invoice.subtotal)}</span>
              </div>
              {invoice.discount_amount > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>Discount</span>
                  <span className="font-semibold tabular-nums">−{formatINR(invoice.discount_amount)}</span>
                </div>
              )}
              {invoice.tax_amount > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Tax / GST ({invoice.tax_rate}%)</span>
                  <span className="font-semibold tabular-nums">{formatINR(invoice.tax_amount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold text-emerald-900 pt-2 border-t border-emerald-200">
                <span>Grand Total</span>
                <span className="tabular-nums">{formatINR(invoice.total_amount)}</span>
              </div>
            </div>
          </div>

          <div className="hidden print:block text-center text-[10px] text-slate-500 pt-3 border-t border-slate-200">
            Thank you for shopping at {shopName}!
          </div>
        </div>

        {/* Actions (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <StatusBadge tone="safe" label="Stock synced with inventory" dot />
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2.5 rounded-full text-xs font-semibold liquid-input inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              Print Bill
            </button>
            <button
              type="button"
              onClick={() => downloadInvoicePdf(invoice, shopDetails)}
              className="px-4 py-2.5 rounded-full text-xs font-semibold liquid-input inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNewBill?.();
              }}
              className="liquid-btn-primary px-5 py-2.5 rounded-full text-xs font-semibold"
            >
              {onNewBill ? 'Start New Bill' : 'Done'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
