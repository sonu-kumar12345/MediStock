import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, CameraOff, ImageUp, Loader2, RefreshCw, Search } from 'lucide-react';
import { Modal } from './Modal';

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
];

interface CameraOption {
  id: string;
  label: string;
}

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}) {
  const uniqueId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const regionId = `medistock-qr-region-${uniqueId}`;
  const fileRegionId = `medistock-qr-file-${uniqueId}`;

  const [manual, setManual] = useState('');
  const [camActive, setCamActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [scanningFile, setScanningFile] = useState(false);
  const [camError, setCamError] = useState('');
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [selectedCamId, setSelectedCamId] = useState('');

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const busyRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopScanner = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // ignore stop errors when camera was already closed
      }
      try {
        instance.clear();
      } catch {
        // ignore DOM clear errors on unmount
      }
    }
    setCamActive(false);
    setStarting(false);
  }, []);

  const handleClose = useCallback(() => {
    void stopScanner();
    onClose();
  }, [stopScanner, onClose]);

  useEffect(() => {
    if (!open) {
      void stopScanner();
      setCamError('');
      setManual('');
      return;
    }

    // Check available cameras gently when modal opens (won't crash if blocked/unsupported)
    let alive = true;
    Html5Qrcode.getCameras()
      .then((list) => {
        if (!alive || !list.length) return;
        const mapped = list.map((c, idx) => ({
          id: c.id,
          label: c.label || `Camera ${idx + 1}`,
        }));
        setCameras(mapped);
        // Prefer rear camera on mobile devices
        const back = mapped.find((c) => /back|rear|environment/i.test(c.label));
        setSelectedCamId((prev) => prev || back?.id || mapped[0].id);
      })
      .catch(() => {
        // Permission may not be granted yet until user clicks Start Camera
      });

    return () => {
      alive = false;
      void stopScanner();
    };
  }, [open, stopScanner]);

  const startCamera = async (overrideCameraId?: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setCamError('');
    setStarting(true);

    try {
      await stopScanner();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera API is unavailable in this browser or requires HTTPS.');
      }

      const mountEl = document.getElementById(regionId);
      if (!mountEl) {
        throw new Error('Scanner viewport is not ready. Please close and reopen the modal.');
      }

      const qr = new Html5Qrcode(regionId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      });
      scannerRef.current = qr;

      const cameraConfig: string | MediaTrackConstraints =
        overrideCameraId || selectedCamId || { facingMode: 'environment' };

      await qr.start(
        cameraConfig,
        {
          fps: 10,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const size = Math.max(160, Math.min(250, Math.floor(minEdge * 0.72)));
            return { width: size, height: size };
          },
          aspectRatio: 1.333,
        },
        (decodedText) => {
          const clean = decodedText.trim();
          if (!clean) return;
          void stopScanner().then(() => {
            onDetected(clean);
            onClose();
          });
        },
        () => {
          // Ignore per-frame "no code detected" noise
        }
      );

      setCamActive(true);
    } catch (err) {
      await stopScanner();
      const raw = err instanceof Error ? err.message : String(err || 'Camera unavailable.');
      const friendly = /NotAllowedError|Permission/i.test(raw)
        ? 'Camera permission was denied. Allow camera access in your browser address bar, upload a photo of the barcode, or type the code below.'
        : /NotFoundError|Requested device not found/i.test(raw)
          ? 'No camera detected on this device. You can upload a barcode/QR image or enter the code manually below.'
          : `Could not start camera: ${raw}. You can upload a barcode/QR image or enter it manually below.`;
      setCamError(friendly);
    } finally {
      setStarting(false);
      busyRef.current = false;
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCamError('');
    setScanningFile(true);
    try {
      await stopScanner();
      const qr = new Html5Qrcode(fileRegionId, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
      });
      const result = await qr.scanFile(file, false);
      try {
        qr.clear();
      } catch {
        // ignore
      }
      const clean = result.trim();
      if (!clean) throw new Error('No barcode or QR code found in image.');
      onDetected(clean);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No readable barcode or QR code found in that image.';
      setCamError(`Image scan failed: ${msg}`);
    } finally {
      setScanningFile(false);
    }
  };

  const handleManual = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manual.trim();
    if (!clean) return;
    void stopScanner();
    onDetected(clean);
    setManual('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Scan Barcode / QR Code"
      subtitle="Supports QR codes & medicine barcodes (EAN-13, Code-128, UPC) via camera, image upload, or manual entry."
    >
      <div className="space-y-4">
        {/*
          CRITICAL REACT FIX:
          #medistock-qr-region-* MUST remain a completely empty sibling owned solely by html5-qrcode.
          All React buttons/overlays sit outside it so html5-qrcode never deletes React-managed DOM nodes.
        */}
        <div
          className="relative rounded-2xl overflow-hidden min-h-[240px] border border-dashed flex items-center justify-center"
          style={{ borderColor: 'var(--input-border)', background: 'var(--input-bg)' }}
        >
          <div id={regionId} className="w-full min-h-[240px]" />
          <div id={fileRegionId} className="hidden" aria-hidden="true" />

          {!camActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <Camera className="w-6 h-6" />
              </div>
              <div className="text-xs max-w-xs" style={{ color: 'var(--text-muted)' }}>
                Start your camera or upload a photo of a batch QR sticker / medicine barcode.
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={starting || scanningFile}
                  onClick={() => void startCamera()}
                  className="liquid-btn-primary px-4 py-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                  {starting ? 'Starting camera...' : 'Start Camera'}
                </button>
                <button
                  type="button"
                  disabled={starting || scanningFile}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-full text-xs font-semibold liquid-input inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {scanningFile ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageUp className="w-4 h-4" />}
                  {scanningFile ? 'Reading image...' : 'Scan Image'}
                </button>
              </div>
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />

        {/* Active camera controls */}
        {(camActive || cameras.length > 1) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {cameras.length > 1 && (
              <select
                value={selectedCamId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedCamId(id);
                  if (camActive) void startCamera(id);
                }}
                className="liquid-input rounded-full px-3 py-1.5 text-xs font-medium flex-1 min-w-[160px]"
              >
                {cameras.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            )}
            {camActive && (
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => void startCamera(selectedCamId || undefined)}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold liquid-input inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Restart
                </button>
                <button
                  type="button"
                  onClick={() => void stopScanner()}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
                  style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
                >
                  <CameraOff className="w-3.5 h-3.5" />
                  Stop
                </button>
              </div>
            )}
          </div>
        )}

        {camError && (
          <div
            className="text-xs rounded-2xl px-3.5 py-2.5 leading-relaxed"
            style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}
          >
            {camError}
          </div>
        )}

        <form onSubmit={handleManual} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="Or type barcode / batch # (e.g. MS-0012-01)"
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
