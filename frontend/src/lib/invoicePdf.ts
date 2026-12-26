import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Invoice, ShopProfile } from '../types';

export function formatINR(value: number): string {
  return `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

// Note: standard Helvetica font in jsPDF lacks the ₹ glyph, so use "Rs." inside generated PDFs.
function pdfMoney(value: number): string {
  return `Rs. ${Number(value || 0).toFixed(2)}`;
}

export function downloadInvoicePdf(invoice: Invoice, shop?: Partial<ShopProfile>) {
  const shopName = shop?.shop_name?.trim() || 'MediStock';
  const shopContact = [shop?.shop_address?.trim(), shop?.shop_phone?.trim(), shop?.shop_gst?.trim() ? `GST/DL: ${shop.shop_gst.trim()}` : '']
    .filter(Boolean)
    .join('  ·  ');

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Branded Emerald header bar
  doc.setFillColor(6, 78, 59); // #064E3B
  doc.rect(0, 0, pageWidth, 36, 'F');

  doc.setFillColor(16, 185, 129); // #10B981 accent stripe
  doc.rect(0, 36, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(shopName, 14, 15, { maxWidth: pageWidth - 88 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(shopContact || 'Pharmacy Inventory & POS Billing Invoice', 14, 23, { maxWidth: pageWidth - 88 });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(invoice.invoice_number, pageWidth - 14, 15, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Date: ${new Date(invoice.created_at).toLocaleString('en-IN')}`, pageWidth - 14, 21.5, { align: 'right' });
  doc.text(`Status: ${invoice.payment_status.toUpperCase()}`, pageWidth - 14, 27.5, { align: 'right' });

  // Customer & Payment summary box
  doc.setDrawColor(209, 250, 229);
  doc.setFillColor(244, 251, 249);
  doc.roundedRect(14, 42, pageWidth - 28, 22, 3, 3, 'FD');

  doc.setTextColor(10, 31, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('BILL TO', 19, 49);
  doc.text('PAYMENT DETAILS', pageWidth / 2 + 4, 49);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(invoice.customer_name || 'Walk-in Customer', 19, 55);
  if (invoice.customer_phone) {
    doc.setTextColor(93, 120, 115);
    doc.setFontSize(8.5);
    doc.text(invoice.customer_phone, 19, 60);
  }

  doc.setTextColor(10, 31, 27);
  doc.setFontSize(9.5);
  doc.text(`Method: ${invoice.payment_method.toUpperCase()}`, pageWidth / 2 + 4, 55);
  doc.setTextColor(93, 120, 115);
  doc.setFontSize(8.5);
  doc.text(`Cashier: ${invoice.cashier_name || 'Pharmacy Staff'}`, pageWidth / 2 + 4, 60);

  // Itemized medicines table
  const rows = invoice.items.map((item, idx) => {
    const batchSummary = item.batch_allocations?.length
      ? item.batch_allocations.map((a) => `${a.batch_number} (x${a.quantity_deducted})`).join(', ')
      : '—';
    return [
      String(idx + 1),
      `${item.medicine_name}${item.strength ? ` (${item.strength})` : ''}${item.brand_name ? `\n${item.brand_name}` : ''}`,
      item.barcode || '—',
      batchSummary,
      String(item.quantity),
      pdfMoney(item.unit_price),
      pdfMoney(item.line_total),
    ];
  });

  autoTable(doc, {
    startY: 72,
    head: [['#', 'Medicine', 'Barcode', 'FEFO Batch(es)', 'Qty', 'Unit Price', 'Total']],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: [6, 78, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'left',
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [15, 23, 42],
      lineColor: [209, 250, 229],
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: [236, 253, 245],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      4: { cellWidth: 14, halign: 'right' },
      5: { cellWidth: 26, halign: 'right' },
      6: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
  const totalsX = pageWidth - 84;
  let y = finalY + 10;

  doc.setDrawColor(209, 250, 229);
  doc.setFillColor(244, 251, 249);
  const boxH = invoice.discount_amount > 0 || invoice.tax_amount > 0 ? 38 : 24;
  doc.roundedRect(totalsX, y - 5, 70, boxH, 3, 3, 'FD');

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal:', totalsX + 5, y + 1);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfMoney(invoice.subtotal), pageWidth - 19, y + 1, { align: 'right' });

  if (invoice.discount_amount > 0) {
    y += 7;
    doc.setTextColor(71, 85, 105);
    doc.text('Discount:', totalsX + 5, y + 1);
    doc.setTextColor(190, 18, 60);
    doc.text(`- ${pdfMoney(invoice.discount_amount)}`, pageWidth - 19, y + 1, { align: 'right' });
  }

  if (invoice.tax_amount > 0) {
    y += 7;
    doc.setTextColor(71, 85, 105);
    doc.text(`Tax (${invoice.tax_rate}%):`, totalsX + 5, y + 1);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfMoney(invoice.tax_amount), pageWidth - 19, y + 1, { align: 'right' });
  }

  y += 9;
  doc.setDrawColor(16, 185, 129);
  doc.line(totalsX + 5, y - 3, pageWidth - 19, y - 3);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(6, 78, 59);
  doc.text('Grand Total:', totalsX + 5, y + 3);
  doc.text(pdfMoney(invoice.total_amount), pageWidth - 19, y + 3, { align: 'right' });

  if (invoice.notes) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Notes: ${invoice.notes}`, 14, finalY + 12, { maxWidth: totalsX - 20 });
  }

  // Footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Thank you for shopping at ${shopName}! Stock deducted automatically via FEFO.`,
    pageWidth / 2,
    pageHeight - 12,
    { align: 'center' }
  );

  doc.save(`${invoice.invoice_number}.pdf`);
}
