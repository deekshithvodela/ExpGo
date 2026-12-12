import { useCallback, useEffect, useState } from 'react';
import { Shield, UserPlus } from 'lucide-react';
import { getSupabaseClient } from '../../services/supabaseClient';
import { invokeAdminStaffOp } from '../../services/platformApi';
import type { AppRole, StaffAccount } from '../../types/domain';
import { formatIstTimestamp } from '../../utils/qr';

interface AuditLogRow {
  id: string;
  actor_display_name: string;
  action_type: string;
  entity_type: string;
  entity_id: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

export function StaffAuditAdminTab() {
  const [staffList, setStaffList] = useState<StaffAccount[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<Exclude<AppRole, 'delegate'>>('catering_staff');
  const [canAwardGamification, setCanAwardGamification] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    const supabase = getSupabaseClient();
    const [{ data: s, error: sErr }, { data: a, error: aErr }] = await Promise.all([
      supabase.from('staff_accounts').select('*').order('created_at', { ascending: false }),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
    ]);
    if (sErr || aErr) {
      setMsg({ kind: 'error', text: sErr?.message || aErr?.message || 'Failed to load staff records.' });
      return;
    }
    setStaffList((s ?? []) as StaffAccount[]);
    setLogs((a ?? []) as AuditLogRow[]);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.trim().length > 0 && password.length < 6) {
      setMsg({
        kind: 'error',
        text: 'Backup password must be at least 6 characters (or leave empty for Google OAuth only).',
      });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await invokeAdminStaffOp({
        action: 'create_staff',
        email,
        password,
        display_name: displayName,
        role,
        permissions: { can_award_gamification: canAwardGamification },
      });
      setEmail(''); setPassword(''); setDisplayName('');
      setMsg({ kind: 'ok', text: 'Staff account provisioned (Google OAuth + backup password ready).' });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Provisioning failed' });
    } finally {
      setBusy(false);
    }
  };

  const toggleStaffActive = async (s: StaffAccount) => {
    setBusy(true);
    setMsg(null);
    try {
      await invokeAdminStaffOp({
        action: 'update_staff',
        staff_id: s.id,
        is_active: !s.is_active,
      });
      setMsg({ kind: 'ok', text: `${s.display_name} access ${s.is_active ? 'revoked' : 'restored'}.` });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }} data-testid="admin-staff-tab">
      {msg && (
        <div className={`alert-banner ${msg.kind === 'ok' ? 'alert-ok' : 'alert-error'}`}>
          {msg.text}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '1rem' }}>
        <form onSubmit={handleCreateStaff} className="card" style={{ display: 'grid', gap: '0.55rem' }}>
          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <UserPlus size={16} /> Provision Staff Account
          </div>
          <input className="input" type="email" placeholder="Authorised Google / Staff Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input className="input" type="password" minLength={6} placeholder="Backup Password (optional, min 6 chars)" value={password} onChange={(e) => setPassword(e.target.value)} />
          <input className="input" placeholder="Public Display Name (shown on catering screens)" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
          <select className="select" value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
            <option value="catering_staff">Catering Staff (Food Coupon)</option>
            <option value="hospitality_staff">Hospitality Staff (QR Assign)</option>
            <option value="attendance_staff">Attendance Staff (Day Check-In)</option>
            <option value="gamification_staff">Gamification Staff (Scores &amp; Times)</option>
            <option value="admin">Administrator</option>
          </select>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem' }}>
            <input type="checkbox" checked={canAwardGamification} onChange={(e) => setCanAwardGamification(e.target.checked)} />
            Allow Gamification Stall Awarding
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy}>Create Staff Account</button>
        </form>

        <div className="card table-wrap">
          <div style={{ fontWeight: 700, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Shield size={16} /> Active &amp; Revoked Staff ({staffList.length})
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Display Name</th>
                <th>Role</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {staffList.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.display_name}</strong></td>
                  <td>{s.role}</td>
                  <td><span className={`badge ${s.is_active ? 'badge-emerald' : 'badge-crimson'}`}>{s.is_active ? 'Active' : 'Revoked'}</span></td>
                  <td>
                    <button type="button" className="btn btn-ghost" style={{ padding: '0.2rem 0.5rem', fontSize: '0.74rem' }} disabled={busy} onClick={() => toggleStaffActive(s)}>
                      {s.is_active ? 'Revoke' : 'Restore'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card table-wrap">
        <strong>Audit Logs (Latest 100)</strong>
        <table className="data-table" style={{ marginTop: '0.5rem' }}>
          <thead>
            <tr>
              <th>Time (IST)</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Entity</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td>{formatIstTimestamp(l.created_at)}</td>
                <td>{l.actor_display_name}</td>
                <td className="mono">{l.action_type}</td>
                <td>{l.entity_type}</td>
                <td className="mono" style={{ fontSize: '0.74rem' }}>{JSON.stringify(l.payload)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

