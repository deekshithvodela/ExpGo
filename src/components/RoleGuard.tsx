import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import type { AppRole } from '../types/domain';
import { isSandboxMode, isSupabaseConfigured } from '../services/supabaseClient';

export function RoleGuard({
  allowedRoles,
  loginPath = '/hospitality/login',
  children,
}: {
  allowedRoles: AppRole[];
  loginPath?: string;
  children: React.ReactNode;
}) {
  const { session, staff, loading, hasAnyRole } = useAuth();

  if (!isSupabaseConfigured && !isSandboxMode) {
    return (
      <div className="plasma-workspace" style={{ paddingTop: '2.5rem' }}>
        <div className="card-elevated" style={{ maxWidth: 640, margin: '0 auto' }}>
          <h2 style={{ marginTop: 0 }}>Supabase Configuration Required</h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            Configure <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in{' '}
            <code>.env</code> (see <code>.env.example</code>) to activate staff authentication.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="plasma-workspace" style={{ paddingTop: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
        Verifying session...
      </div>
    );
  }

  if (!session || !staff || !staff.is_active || !hasAnyRole(allowedRoles)) {
    return <Navigate to={loginPath} replace />;
  }

  return <>{children}</>;
}
