import React from 'react';
import { LogOut, RotateCcw, ShieldAlert, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { isSandboxMode } from '../services/supabaseClient';
import { resetSandboxState } from '../services/sandboxStore';

export function StaffShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { staff, signOut } = useAuth();
  const online = useOnlineStatus();

  return (
    <div className="plasma-shell">
      <header className="plasma-topbar no-print">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0, flex: 1, overflow: 'hidden' }}>
          <span className="badge badge-crimson" style={{ flexShrink: 0 }}>KRITI</span>
          <strong style={{ fontSize: '0.88rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {title}
          </strong>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
          <span
            className={`badge ${online ? 'badge-emerald' : 'badge-crimson'}`}
            data-testid="network-status-badge"
          >
            {online ? <Wifi size={12} /> : <WifiOff size={12} />}
            <span className="plasma-hide-mobile">{online ? 'Online' : 'Offline'}</span>
          </span>

          {staff && (
            <span className="badge badge-cream plasma-hide-mobile" data-testid="staff-identity-badge">
              {staff.display_name}
            </span>
          )}

          {isSandboxMode && (
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '0.24rem 0.45rem', fontSize: '0.72rem' }}
              onClick={() => {
                resetSandboxState();
                window.location.reload();
              }}
              title="Reset local sandbox data"
            >
              <RotateCcw size={12} /> <span className="plasma-hide-mobile">Reset</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: '0.24rem 0.5rem', fontSize: '0.74rem' }}
            onClick={() => signOut()}
            data-testid="staff-signout-btn"
          >
            <LogOut size={13} />
            <span className="plasma-hide-mobile">Sign out</span>
          </button>
        </div>
      </header>

      {!online && (
        <div className="plasma-workspace no-print" style={{ paddingBottom: 0 }}>
          <div className="alert-banner alert-error" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldAlert size={17} />
            <span>
              <strong>Offline detected:</strong> Live server confirmation is required. Food redemption and card mutations are blocked until connectivity returns.
            </span>
          </div>
        </div>
      )}

      <main className="plasma-workspace">{children}</main>

      <footer className="plasma-statusbar no-print">
        <span>Kakatiya Medical College • KRITI Platform</span>
        <span>{isSandboxMode ? 'Local Sandbox Store' : 'Live Supabase Backend'}</span>
      </footer>
    </div>
  );
}
