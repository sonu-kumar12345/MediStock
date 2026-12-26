import { Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../contexts/AuthContext';
import { Modal } from './Modal';
import type { MedicineBatch } from '../types';

export function QrLabelModal({
  batch,
  onClose,
}: {
  batch: MedicineBatch | null;
  onClose: () => void;
}) {
  const { user } = useAuth();
  if (!batch) return null;
  const code = batch.barcode_qr || batch.batch_number;
  const shopName = user?.shop_name?.trim() || 'MediStock';

  return (
    <Modal open={Boolean(batch)} onClose={onClose} title="Batch QR Label" subtitle="Printable inventory sticker" width="max-w-sm">
      <div className="flex flex-col items-center gap-4">
        <div className="bg-white text-slate-900 rounded-2xl p-5 flex flex-col items-center gap-2 border border-emerald-200 w-full">
          <div className="text-[10px] font-bold tracking-[0.2em] uppercase text-emerald-700 text-center">
            {shopName} · VERIFIED
          </div>
          <QRCodeSVG value={code} size={148} level="M" />
          <div className="text-sm font-bold mt-1">{batch.medicine_name}</div>
          <div className="text-xs font-mono text-slate-600">{code}</div>
          <div className="flex items-center gap-3 text-[11px] text-slate-600 mt-1">
            <span>Batch: {batch.batch_number}</span>
            <span>Exp: {batch.expiry_date}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="liquid-btn-primary w-full py-2.5 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 no-print"
        >
          <Printer className="w-4 h-4" />
          Print Label
        </button>
      </div>
    </Modal>
  );
}
