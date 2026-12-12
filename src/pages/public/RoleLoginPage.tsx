import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { isSandboxMode, isSupabaseConfigured } from '../../services/supabaseClient';
import type { AppRole } from '../../types/domain';

export type PortalScope = 'hospitality' | 'food' | 'attendance' | 'gamification' | 'admin';

const PORTAL_META: Record<
  PortalScope,
  {
    title: string;
    subtitle: string;
    loginPath: string;
    dest: string;
    allowedRoles: AppRole[];
    sandboxEmail: string;
  }
> = {
  hospitality: {
    title: 'Hospitality Desk Login',
    subtitle: 'Search unassigned QR hashes, scan physical cards, and assign them to delegates.',
    loginPath: '/hospitality/login',
    dest: '/hospitality',
    allowedRoles: ['hospitality_staff', 'admin'],
    sandboxEmail: 'hospitality@kritimc.com',
  },
  food: {
    title: 'Food Coupon Portal Login',
    subtitle: 'Scan delegate QR cards for Lunch & Snacks coupon redemption.',
    loginPath: '/food/login',
    dest: '/food',
    allowedRoles: ['catering_staff', 'admin'],
    sandboxEmail: 'catering@kritimc.com',
  },
  attendance: {
    title: 'Day-Wise Attendance Login',
    subtitle: 'Scan delegate QR cards for day-wise check-in across the festival.',
    loginPath: '/attendance/login',
    dest: '/attendance',
    allowedRoles: ['attendance_staff', 'admin'],
    sandboxEmail: 'attendance@kritimc.com',
  },
  gamification: {
    title: 'Gamification & Stalls Login',
    subtitle: 'Record event scores, stopwatch times, and unlock stamps for leaderboards.',
    loginPath: '/gamification/login',
    dest: '/gamification',
    allowedRoles: ['gamification_staff', 'admin', 'hospitality_staff'],
    sandboxEmail: 'gamification@kritimc.com',
  },
  admin: {
    title: 'KRITI Administration Login',
    subtitle: 'Separate administrative control centre authentication.',
    loginPath: '/admin/login',
    dest: '/admin',
    allowedRoles: ['admin'],
    sandboxEmail: 'admin@kritimc.com',
  },
};

export function RoleLoginPage({ scope }: { scope: PortalScope }) {
  const meta = PORTAL_META[scope];
  const navigate = useNavigate();
  const {
    signIn,
    signInWithGoogle,
    simulateSandboxOAuth,
    signOut,
    staff,
    session,
    signedInEmail,
    authStatus,
    hasAnyRole,
  } = useAuth();
  const [showBackupForm, setShowBackupForm] = useState(false);
  const [showSandboxEdgeTests, setShowSandboxEdgeTests] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAuthorizedForPortal =
    Boolean(session && staff && staff.is_active && hasAnyRole(meta.allowedRoles));

  useEffect(() => {
    if (isAuthorizedForPortal) {
      navigate(meta.dest, { replace: true });
    }
  }, [isAuthorizedForPortal, meta.dest, navigate]);

  const isUnauthorizedEmailOrRole =
    Boolean(session) &&
    !isAuthorizedForPortal &&
    (authStatus === 'unauthorized_email' || authStatus === 'revoked' || Boolean(staff));

  const handleGoogleClick = async () => {
    setError(null);
    if (isSandboxMode) {
      simulateSandboxOAuth(meta.sandboxEmail);
      return;
    }
    try {
      await signInWithGoogle(meta.loginPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google OAuth sign-in failed');
    }
  };

  const handleBackupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="plasma-shell" data-testid={`login-page-${scope}`}>
      <header className="plasma-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span className="badge badge-crimson">KRITI</span>
          <strong style={{ fontSize: '0.9rem' }}>{meta.title}</strong>
        </div>
        {isSandboxMode && <span className="badge badge-amber">Sandbox</span>}
      </header>

      <main className="mobile-shell" style={{ paddingTop: '2.8rem', flex: 1, width: '100%' }}>
        {isUnauthorizedEmailOrRole ? (
          /* Dedicated "Not Authorised Email — Use Another Account" Screen */
          <div className="card-elevated" data-testid="unauthorized-email-screen">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.5rem' }}>
              <ShieldAlert size={22} color="var(--accent-crimson)" />
              <h1 style={{ margin: 0, fontSize: '1.15rem' }}>Email Not Authorised</h1>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', margin: '0 0 0.75rem' }}>
              Signed in as <strong className="mono">{signedInEmail ?? 'unknown'}</strong>, which{' '}
              {authStatus === 'revoked'
                ? 'has been revoked from staff access.'
                : staff
                ? `holds the "${staff.role}" role and is not authorised for ${meta.title}.`
                : 'is not registered on the KRITI authorised staff list.'}
            </p>
            <div className="alert-banner alert-warn" style={{ marginBottom: '0.9rem' }}>
              Please sign out and choose another Google account authorised by your KRITI Administrator.
            </div>
            <button
              type="button"
              className="btn btn-primary btn-xl"
              onClick={() => signOut()}
              data-testid="use-another-account-btn"
            >
              <LogOut size={16} />
              Sign Out &amp; Use Another Account
            </button>
          </div>
        ) : (
          <div className="card-elevated" style={{ display: 'grid', gap: '0.85rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                <Lock size={18} color="var(--accent-crimson)" />
                <h1 style={{ margin: 0, fontSize: '1.15rem' }}>{meta.title}</h1>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', margin: 0 }}>
                {meta.subtitle}
              </p>
            </div>

            {error && <div className="alert-banner alert-error">{error}</div>}

            {/* Primary Google OAuth / 1-Tap Dummy Entry */}
            <button
              type="button"
              className="btn btn-primary btn-xl"
              disabled={!isSupabaseConfigured && !isSandboxMode}
              onClick={handleGoogleClick}
              data-testid="google-oauth-btn"
            >
              {isSandboxMode
                ? `Enter ${meta.title.replace(' Login', '')} (Dummy Demo)`
                : 'Continue with Google'}
            </button>

            {isSandboxMode ? (
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.65rem' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: '100%', justifyContent: 'space-between', fontSize: '0.78rem' }}
                  onClick={() => setShowSandboxEdgeTests((v) => !v)}
                  data-testid="toggle-sandbox-auth-tests"
                >
                  <span>Test Auth Edge Cases (Unauthorised / Backup)</span>
                  {showSandboxEdgeTests ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                </button>
                {showSandboxEdgeTests && (
                  <div style={{ display: 'grid', gap: '0.55rem', marginTop: '0.6rem' }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ fontSize: '0.78rem' }}
                      onClick={() => simulateSandboxOAuth('outsider@gmail.com')}
                      data-testid="test-unauthorized-oauth-btn"
                    >
                      Simulate Unauthorised Gmail (outsider@gmail.com)
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ fontSize: '0.78rem' }}
                      onClick={() => setShowBackupForm((v) => !v)}
                      data-testid="toggle-backup-login-btn"
                    >
                      {showBackupForm ? 'Hide' : 'Show'} Backup Email &amp; Password Form
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* Collapsible Backup Username / Password Login (Production Only by Default) */
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.65rem' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: '100%', justifyContent: 'space-between', fontSize: '0.8rem' }}
                  onClick={() => setShowBackupForm((v) => !v)}
                  data-testid="toggle-backup-login-btn"
                >
                  <span>Backup Email &amp; Password Login</span>
                  {showBackupForm ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                </button>
              </div>
            )}

            {showBackupForm && (
              <form onSubmit={handleBackupSubmit} style={{ display: 'grid', gap: '0.65rem', marginTop: '0.35rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                      Backup Email
                    </label>
                    <input
                      className="input"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={meta.sandboxEmail}
                      data-testid="login-email-input"
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                      Password
                    </label>
                    <input
                      className="input"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      data-testid="login-password-input"
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn"
                    disabled={submitting || (!isSupabaseConfigured && !isSandboxMode)}
                    data-testid="login-submit-btn"
                  >
                    {submitting ? 'Authenticating...' : 'Sign In with Password'}
                  </button>
                </form>
              )}

            <div
              style={{
                borderTop: '1px solid var(--border-subtle)',
                paddingTop: '0.75rem',
                marginTop: '0.15rem',
                textAlign: 'center',
                fontSize: '0.76rem',
                color: 'var(--text-muted)',
              }}
              data-testid="login-license-notice"
            >
              © 2026{' '}
              <a
                href="https://www.linkedin.com/in/deekshithvodela/"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--text-primary)', textDecoration: 'underline' }}
                data-testid="login-copyright-link"
              >
                Deekshith Vodela
              </a>{' '}
              • MIT License
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
