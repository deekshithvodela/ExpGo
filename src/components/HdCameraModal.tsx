import { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';

interface HdCameraModalProps {
  onCapture: (blob: Blob, filename: string) => void;
  onClose: () => void;
}

export function HdCameraModal({ onCapture, onClose }: HdCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [resolutionLabel, setResolutionLabel] = useState<string>('Initializing HD Camera...');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const stopStream = () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };

    async function startCamera() {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setError('Live WebRTC camera unavailable here. Use the Native Mobile Camera or File Upload button.');
        return;
      }
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1920, min: 1280 },
              height: { ideal: 1080, min: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const vid = videoRef.current;
        if (vid) {
          vid.srcObject = stream;
          await vid.play().catch(() => undefined);
          const settings = stream.getVideoTracks()[0]?.getSettings();
          if (settings?.width && settings?.height) {
            setResolutionLabel(`${settings.width}×${settings.height} HD`);
          } else {
            setResolutionLabel('HD Stream Ready');
          }
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Camera permission denied or unavailable.');
        }
      }
    }

    startCamera();
    return () => {
      active = false;
      stopStream();
    };
  }, []);

  const handleSnap = () => {
    const vid = videoRef.current;
    if (!vid || vid.videoWidth === 0 || vid.videoHeight === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const fname = `kmc_hd_${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`;
        streamRef.current?.getTracks().forEach((t) => t.stop());
        onCapture(blob, fname);
      },
      'image/jpeg',
      0.94
    );
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 120,
        background: 'rgba(12, 12, 11, 0.9)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0.85rem',
      }}
      data-testid="hd-camera-modal"
    >
      <div className="card-elevated" style={{ maxWidth: 640, width: '100%', display: 'grid', gap: '0.75rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Camera size={17} color="var(--accent-crimson)" /> Direct HD Camera Capture
          </strong>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="badge badge-cream">{resolutionLabel}</span>
            <button type="button" className="btn btn-ghost" style={{ padding: '0.2rem 0.45rem' }} onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </div>

        {error ? (
          <div className="alert-banner alert-warn">{error}</div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: '100%',
              maxHeight: '56dvh',
              background: '#0d0d0c',
              borderRadius: '4px',
              border: '1px solid var(--border-subtle)',
              objectFit: 'cover',
            }}
          />
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={Boolean(error)}
            onClick={handleSnap}
            data-testid="hd-camera-snap-btn"
          >
            <Camera size={15} /> Capture HD Photo
          </button>
        </div>
      </div>
    </div>
  );
}

