import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, Search } from 'lucide-react';
import { Modal } from './Modal';

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}) {
  const [manual, setManual] = useState('');
  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState('');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const regionId = 'medistock-qr-reader';

  const stopScanner = async () => {
    try {
      if (scannerRef.current && scannerRef.current.isScanning) {
        await scannerRef.current.stop();
      }
      scannerRef.current?.clear();
    } catch {
      // ignore stop errors
    }
    scannerRef.current = null;
    setCamActive(false);
  };

  useEffect(() => {
    if (!open) {
      void stopScanner();
      setCamError('');
    }
    return () => {
      void stopScanner();
    };
  }, [open]);

  const startCamera = async () => {
    setCamError('');
    try {
      const qr = new Html5Qrcode(regionId);
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          void stopScanner();
          onDetected(decodedText.trim());
          onClose();
        },
        () => {}
      );
      setCamActive(true);
    } catch (err) {
      setCamError(
        err instanceof Error
          ? `Camera unavailable: ${err.message}. You can enter a barcode/QR manually below.`
          : 'Camera unavailable. Enter a barcode/QR manually below.'
      );
    }
  };

  const handleManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manual.trim()) return;
    onDetected(manual.trim());
    setManual('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Scan Barcode / QR Code"
      subtitle="Use your device camera or type a batch QR / barcode value (e.g. MS-0001-01)."
    >
      <div className="space-y-4">
        <div
          id={regionId}
          className="rounded-2xl overflow-hidden min-h-[180px] flex items-center justify-center border border-dashed"
          style={{ borderColor: 'var(--input-border)', background: 'var(--input-bg)' }}
        >
          {!camActive && (
            <button
              type="button"
              onClick={startCamera}
              className="liquid-btn-primary px-4 py-2.5 rounded-full text-sm font-semibold inline-flex items-center gap-2"
            >
              <Camera className="w-4 h-4" />
              Start Camera Scanner
            </button>
          )}
        </div>
        {camError && (
          <div className="text-xs rounded-2xl px-3.5 py-2.5" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
            {camError}
          </div>
        )}
        <form onSubmit={handleManual} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="Enter barcode or batch # (e.g. MS-0012-01)"
              className="liquid-input w-full rounded-full pl-10 pr-4 py-2.5 text-sm"
            />
          </div>
          <button type="submit" className="liquid-btn-primary px-5 py-2.5 rounded-full text-sm font-semibold">
            Lookup
          </button>
        </form>
      </div>
    </Modal>
  );
}
