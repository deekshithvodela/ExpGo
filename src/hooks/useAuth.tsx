import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSandboxMode, isSupabaseConfigured } from '../services/supabaseClient';
import {
  getSandboxCurrentStaffUserId,
  getSandboxSignedInEmail,
  loadSandboxState,
  setSandboxCurrentStaffUserId,
  setSandboxSignedInEmail,
} from '../services/sandboxStore';
import type { AppRole, StaffAccount } from '../types/domain';

export type AuthStatus = 'unauthenticated' | 'unauthorized_email' | 'revoked' | 'authorized';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  staff: StaffAccount | null;
  signedInEmail: string | null;
  authStatus: AuthStatus;
  loading: boolean;
  error: string | null;
  signInWithGoogle: (redirectPath: string) => Promise<void>;
  simulateSandboxOAuth: (email: string) => void;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshStaffProfile: () => Promise<void>;
  hasAnyRole: (roles: AppRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [staff, setStaff] = useState<StaffAccount | null>(null);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('unauthenticated');
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured || isSandboxMode);
  const [error, setError] = useState<string | null>(null);

  const loadSandboxStaff = useCallback(() => {
    const uid = getSandboxCurrentStaffUserId();
    const email = getSandboxSignedInEmail();
    if (!uid && !email) {
      setSession(null);
      setStaff(null);
      setSignedInEmail(null);
      setAuthStatus('unauthenticated');
      setLoading(false);
      return;
    }

    const state = loadSandboxState();
    const match = uid
      ? state.staff_accounts.find((s) => s.user_id === uid)
      : state.staff_accounts.find((s) => s.email.toLowerCase() === (email ?? '').toLowerCase());

    const activeEmail = email ?? match?.email ?? 'unknown@gmail.com';
    setSignedInEmail(activeEmail);
    setSession({ user: { id: match?.user_id ?? 'sandbox-unauth', email: activeEmail } } as unknown as Session);

    if (!match) {
      setStaff(null);
      setAuthStatus('unauthorized_email');
    } else if (!match.is_active) {
      setStaff(null);
      setAuthStatus('revoked');
    } else {
      setStaff(match as StaffAccount);
      setAuthStatus('authorized');
    }
    setLoading(false);
  }, []);

  const loadStaffProfile = useCallback(
    async (activeSession: Session | null) => {
      if (isSandboxMode) {
        loadSandboxStaff();
        return;
      }
      if (!activeSession || !isSupabaseConfigured) {
        setStaff(null);
        setSignedInEmail(null);
        setAuthStatus('unauthenticated');
        setLoading(false);
        return;
      }
      setSignedInEmail(activeSession.user.email ?? null);
      try {
        const supabase = getSupabaseClient();
        const { data: bindRes, error: bindErr } = await supabase.rpc('bind_oauth_staff_account');
        if (bindErr) {
          setError(bindErr.message);
          setStaff(null);
          setAuthStatus('unauthorized_email');
        } else if (bindRes?.status === 'AUTHORIZED' && bindRes.staff) {
          setStaff(bindRes.staff as StaffAccount);
          setAuthStatus('authorized');
          setError(null);
        } else if (bindRes?.status === 'REVOKED') {
          setStaff(null);
          setAuthStatus('revoked');
        } else {
          setStaff(null);
          setAuthStatus('unauthorized_email');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to verify account');
        setStaff(null);
        setAuthStatus('unauthorized_email');
      } finally {
        setLoading(false);
      }
    },
    [loadSandboxStaff]
  );

  useEffect(() => {
    if (isSandboxMode) {
      loadSandboxStaff();
      return;
    }
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    const supabase = getSupabaseClient();
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      loadStaffProfile(data.session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      loadStaffProfile(nextSession);
    });

    return () => subscription.unsubscribe();
  }, [loadSandboxStaff, loadStaffProfile]);

  const signInWithGoogle = async (redirectPath: string) => {
    setError(null);
    if (isSandboxMode) {
      throw new Error('Use simulateSandboxOAuth in sandbox mode');
    }
    const supabase = getSupabaseClient();
        const baseTrimmed = import.meta.env.BASE_URL.replace(/\/$/, '');
        const cleanRedirect = redirectPath.startsWith('/') ? redirectPath : `/${redirectPath}`;
        const { error: oauthErr } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: `${window.location.origin}${baseTrimmed}${cleanRedirect}`,
            queryParams: { prompt: 'select_account' },
          },
        });
    if (oauthErr) throw new Error(oauthErr.message);
  };

  const simulateSandboxOAuth = (email: string) => {
    if (!isSandboxMode) return;
    const clean = email.trim().toLowerCase();
    const state = loadSandboxState();
    const found = state.staff_accounts.find((s) => s.email.toLowerCase() === clean);
    setSandboxSignedInEmail(clean);
    setSandboxCurrentStaffUserId(found ? found.user_id : null);
    loadSandboxStaff();
  };

  const signIn = async (email: string, password: string) => {
    setError(null);
    if (isSandboxMode) {
      simulateSandboxOAuth(email);
      return;
    }
    const supabase = getSupabaseClient();
    const { data, error: signInErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (signInErr) throw new Error(signInErr.message);
    await loadStaffProfile(data.session);
  };

  const signOut = async () => {
    if (isSandboxMode) {
      setSandboxCurrentStaffUserId(null);
      setSandboxSignedInEmail(null);
      setSession(null);
      setStaff(null);
      setSignedInEmail(null);
      setAuthStatus('unauthenticated');
      return;
    }
    if (isSupabaseConfigured) {
      const supabase = getSupabaseClient();
      await supabase.auth.signOut();
    }
    setSession(null);
    setStaff(null);
    setSignedInEmail(null);
    setAuthStatus('unauthenticated');
  };

  const hasAnyRole = useCallback(
    (roles: AppRole[]) => {
      if (!staff || !staff.is_active) return false;
      if (staff.role === 'admin') return true;
      return roles.includes(staff.role);
    },
    [staff]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        staff,
        signedInEmail,
        authStatus,
        loading,
        error,
        signInWithGoogle,
        simulateSandboxOAuth,
        signIn,
        signOut,
        refreshStaffProfile: () => loadStaffProfile(session),
        hasAnyRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useOptionalAuth() {
  return useContext(AuthContext);
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
