import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Award, ClipboardCheck, Compass, QrCode, Shield, Sparkles, Utensils } from 'lucide-react';
import { useOptionalAuth } from '../../hooks/useAuth';
import { extractQrToken } from '../../utils/qr';
import { isSandboxMode } from '../../services/supabaseClient';

const PORTAL_ROUTES = [
  { scope: 'hospitality', label: 'Hospitality Portal', loginPath: '/hospitality/login', dest: '/hospitality', email: 'hospitality@kritimc.com', icon: <Compass size={15} color="var(--accent-crimson)" /> },
  { scope: 'food', label: 'Food Coupon Portal', loginPath: '/food/login', dest: '/food', email: 'catering@kritimc.com', icon: <Utensils size={15} color="var(--accent-crimson)" /> },
  { scope: 'attendance', label: 'Day-Wise Attendance Portal', loginPath: '/attendance/login', dest: '/attendance', email: 'attendance@kritimc.com', icon: <ClipboardCheck size={15} color="var(--accent-crimson)" /> },
  { scope: 'gamification', label: 'Gamification Portal', loginPath: '/gamification/login', dest: '/gamification', email: 'gamification@kritimc.com', icon: <Award size={15} color="var(--accent-crimson)" /> },
  { scope: 'admin', label: 'Administration Portal', loginPath: '/admin/login', dest: '/admin', email: 'admin@kritimc.com', icon: <Shield size={15} color="var(--accent-crimson)" /> },
];

export function LandingPage() {
  const navigate = useNavigate();
  const auth = useOptionalAuth();
  const [tokenInput, setTokenInput] = useState('');

  const handleOpenPass = (e: React.FormEvent) => {
    e.preventDefault();
    const token = extractQrToken(tokenInput);
    if (!token) return;
    navigate(`/${encodeURIComponent(token)}`);
  };

  const handleQuickDummyEnter = (email: string, dest: string) => {
    auth?.simulateSandboxOAuth(email);
    navigate(dest);
  };

  return (
    <div className="plasma-shell" data-testid="landing-page">
      <header className="plasma-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span className="badge badge-crimson">KRITI</span>
          <strong style={{ fontSize: '0.9rem' }}>Kakatiya Medical College • Delegate Platform</strong>
        </div>
        {isSandboxMode && <span className="badge badge-amber">Dummy Demo</span>}
      </header>

      <main className="mobile-shell" style={{ paddingTop: '1.6rem', flex: 1, width: '100%', display: 'grid', gap: '1rem' }}>
        <div className="card-elevated">
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Delegate Card Access
          </div>
          <h1 style={{ margin: '0.25rem 0 0.45rem', fontSize: '1.3rem' }}>
            Open Delegate Pass
          </h1>
          <p style={{ margin: '0 0 0.85rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            Scan your physical KRITI QR card directly or paste a card hash below. No delegate login is required.
          </p>

          <form onSubmit={handleOpenPass} style={{ display: 'grid', gap: '0.55rem' }}>
            <input
              className="input mono"
              placeholder="Paste QR link or hash..."
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              data-testid="landing-token-input"
            />
            <button type="submit" className="btn btn-primary" data-testid="landing-open-pass-btn">
              <QrCode size={16} />
              Open Static Pass
            </button>
          </form>

          {isSandboxMode && (
            <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)' }}>
              <Link
                to="/KRITI_DEMO_ANANYA"
                className="btn"
                style={{ width: '100%' }}
                data-testid="sandbox-delegate-demo-btn"
              >
                <Sparkles size={15} color="var(--accent-crimson)" />
                Preview Sample Delegate Card (Dummy Pass)
              </Link>
            </div>
          )}
        </div>

        <div
          className="card"
          style={{ display: 'grid', gap: '0.45rem' }}
          data-testid={isSandboxMode ? 'sandbox-quick-portals' : 'portal-entry-routes'}
        >
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {isSandboxMode
              ? 'Staff Portals (1-Tap Demo or Auth Screen)'
              : 'Separate Login Portals (Google OAuth + Backup)'}
          </div>
          {PORTAL_ROUTES.map((p) => (
            <div key={p.scope} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
              <Link
                to={p.loginPath}
                className="btn btn-ghost"
                style={{ justifyContent: 'flex-start', flex: 1, minWidth: 0 }}
                data-testid={`portal-link-${p.scope}`}
              >
                {p.icon}
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {p.label}
                </span>
              </Link>
              {isSandboxMode && (
                <button
                  type="button"
                  className="btn"
                  style={{ flexShrink: 0, padding: '0.42rem 0.65rem', fontSize: '0.72rem' }}
                  onClick={() => handleQuickDummyEnter(p.email, p.dest)}
                  data-testid={`quick-demo-${p.scope}`}
                >
                  1-Tap Demo
                </button>
              )}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
