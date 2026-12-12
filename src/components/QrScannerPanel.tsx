import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, QrCode } from 'lucide-react';
import { extractQrToken } from '../utils/qr';

interface QrScannerPanelProps {
  label?: string;
  placeholder?: string;
  onScanToken: (token: string) => void;
  disabled?: boolean;
}

export function QrScannerPanel({
  label = 'Scan Delegate QR Card',
  placeholder = 'Paste QR URL (https://kritimc.com/q/...) or token',
  onScanToken,
  disabled = false,
}: QrScannerPanelProps) {
  const scannerId = useId().replace(/:/g, '');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const mountedRef = useRef(true);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const lastScanRef = useRef<{ token: string; ts: number }>({ token: '', ts: 0 });

  const stopCamera = async () => {
    const inst = scannerRef.current;
    if (inst) {
      try {
        if (inst.isScanning) {
          await inst.stop();
        }
        inst.clear();
      } catch {
        // Ignore cleanup errors
      }
      scannerRef.current = null;
    }
    if (mountedRef.current) setCameraActive(false);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const html5QrCode = new Html5Qrcode(scannerId);
      scannerRef.current = html5QrCode;
      if (mountedRef.current) setCameraActive(true);
      await html5QrCode.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          const token = extractQrToken(decodedText);
          const now = Date.now();
          if (
            token &&
            (token !== lastScanRef.current.token || now - lastScanRef.current.ts > 2500)
          ) {
            lastScanRef.current = { token, ts: now };
            onScanToken(token);
          }
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
      if (!mountedRef.current) {
        await stopCamera();
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setCameraActive(false);
      setCameraError(
        err instanceof Error
          ? `Camera unavailable: ${err.message}. You can still paste or use a hardware scanner below.`
          : 'Camera unavailable'
      );
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const token = extractQrToken(manualInput);
    if (!token) return;
    onScanToken(token);
    setManualInput('');
  };

  return (
    <div className="card" data-testid="qr-scanner-panel">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          marginBottom: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
          <QrCode size={18} color="var(--accent-crimson)" />
          <span>{label}</span>
        </div>
        <button
          type="button"
          className={`btn ${cameraActive ? 'btn-primary' : 'btn'}`}
          disabled={disabled}
          onClick={() => (cameraActive ? stopCamera() : startCamera())}
          data-testid="toggle-camera-btn"
        >
          {cameraActive ? <CameraOff size={16} /> : <Camera size={16} />}
          {cameraActive ? 'Stop Camera' : 'Start Camera'}
        </button>
      </div>

      <div
        id={scannerId}
        style={{
          width: '100%',
          minHeight: cameraActive ? 260 : 0,
          borderRadius: '10px',
          overflow: 'hidden',
          marginBottom: cameraActive ? '0.75rem' : 0,
          background: '#050914',
        }}
      />

      {cameraError && (
        <div className="alert-banner alert-warn" style={{ marginBottom: '0.75rem' }}>
          {cameraError}
        </div>
      )}

      <form onSubmit={handleManualSubmit} style={{ display: 'flex', gap: '0.5rem' }}>
        <input
          className="input mono"
          type="text"
          value={manualInput}
          onChange={(e) => setManualInput(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          data-testid="manual-qr-input"
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={disabled || !manualInput.trim()}
          data-testid="manual-qr-submit"
        >
          Lookup
        </button>
      </form>
    </div>
  );
}

