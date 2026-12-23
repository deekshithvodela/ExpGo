import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search, Upload } from 'lucide-react';
import { getSupabaseClient } from '../../services/supabaseClient';
import { triggerDelegateSync } from '../../services/platformApi';
import type { DelegateRecord } from '../../types/domain';
import { formatIstTimestamp, sanitizePostgrestSearchTerm } from '../../utils/qr';

interface SyncRunRow {
  id: string;
  initiated_by_display_name: string;
  source_mode: string;
  status: string;
  imported_count: number;
  updated_count: number;
  unchanged_count: number;
  failed_count: number;
  reconciliation_count: number;
  error_summary: string | null;
  started_at: string;
}

export function DelegatesTab() {
  const [delegates, setDelegates] = useState<DelegateRecord[]>([]);
  const [syncRuns, setSyncRuns] = useState<SyncRunRow[]>([]);
  const [search, setSearch] = useState('');
  const [reconFilter, setReconFilter] = useState<string>('all');
  const [selected, setSelected] = useState<DelegateRecord | null>(null);
  const [historySummary, setHistorySummary] = useState<{
    qrCount: number;
    foodCount: number;
    attCount: number;
    points: number;
  } | null>(null);
  const [manualJson, setManualJson] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    const supabase = getSupabaseClient();
    let query = supabase.from('delegates').select('*').order('full_name').limit(200);
    if (reconFilter !== 'all') {
      query = query.eq('reconciliation_status', reconFilter);
    }
    const cleanSearch = sanitizePostgrestSearchTerm(search);
    if (cleanSearch) {
      query = query.or(
        `kriti_delegate_id.ilike.%${cleanSearch}%,full_name.ilike.%${cleanSearch}%,institution.ilike.%${cleanSearch}%`
      );
    }
    const [{ data: dels, error: delErr }, { data: runs, error: runErr }] = await Promise.all([
      query,
      supabase.from('sync_runs').select('*').order('started_at', { ascending: false }).limit(10),
    ]);
    if (delErr || runErr) {
      setMsg({ kind: 'error', text: delErr?.message || runErr?.message || 'Failed to load delegates.' });
      return;
    }
    setDelegates((dels ?? []) as DelegateRecord[]);
    setSyncRuns((runs ?? []) as SyncRunRow[]);
  }, [reconFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const inspectDelegate = async (d: DelegateRecord) => {
    setSelected(d);
    const supabase = getSupabaseClient();
    const [
      { count: qrCount, error: qrErr },
      { count: foodCount, error: foodErr },
      { count: attCount, error: attErr },
      { data: txs, error: txErr },
    ] = await Promise.all([
      supabase.from('qr_cards').select('id', { count: 'exact', head: true }).eq('delegate_id', d.id),
      supabase.from('food_redemptions').select('id', { count: 'exact', head: true }).eq('delegate_id', d.id),
      supabase.from('attendance_records').select('id', { count: 'exact', head: true }).eq('delegate_id', d.id),
      supabase.from('score_transactions').select('points').eq('delegate_id', d.id),
    ]);
    const firstErr = qrErr || foodErr || attErr || txErr;
    if (firstErr) {
      setMsg({ kind: 'error', text: firstErr.message });
    }
    const points = (txs ?? []).reduce((sum, r) => sum + Number(r.points ?? 0), 0);
    setHistorySummary({
      qrCount: qrCount ?? 0,
      foodCount: foodCount ?? 0,
      attCount: attCount ?? 0,
      points,
    });
  };

  const handleSaveAppFields = async () => {
    if (!selected) return;
    setBusy(true);
    setMsg(null);
    const { error } = await getSupabaseClient()
      .from('delegates')
      .update({
        public_bio: selected.public_bio,
        admin_notes: selected.admin_notes,
        avatar_style: selected.avatar_style || 'classic',
        is_food_eligible: selected.is_food_eligible,
      })
      .eq('id', selected.id);
    setBusy(false);
    if (error) setMsg({ kind: 'error', text: error.message });
    else {
      setMsg({ kind: 'ok', text: `Updated app profile for ${selected.kriti_delegate_id}.` });
      loadData();
    }
  };

  const handleRemoteSync = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await triggerDelegateSync({});
      setMsg({
        kind: 'ok',
        text: `Sync completed: ${res.imported} imported, ${res.updated} updated, ${res.unchanged} unchanged, ${res.failed} failed, ${res.reconciliation} reconciliation.`,
      });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Sync failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleManualImport = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const parsed = JSON.parse(manualJson);
      const records = Array.isArray(parsed) ? parsed : parsed.records;
      const res = await triggerDelegateSync({ mode: 'manual_import', records, partial: true });
      setMsg({
        kind: 'ok',
        text: `Controlled import: ${res.imported} imported, ${res.updated} updated, ${res.unchanged} unchanged, ${res.failed} failed.`,
      });
      setManualJson('');
      await loadData();
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Invalid JSON import' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }} data-testid="admin-delegates-tab">
      {msg && <div className={`alert-banner ${msg.kind === 'ok' ? 'alert-ok' : 'alert-error'}`}>{msg.text}</div>}

      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flex: '1 1 200px', minWidth: 0, flexWrap: 'wrap' }}>
          <input
            className="input"
            placeholder="Search ID, name, institution..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select className="select" style={{ width: 'auto' }} value={reconFilter} onChange={(e) => setReconFilter(e.target.value)}>
            <option value="all">All Statuses</option>
            <option value="ok">Synced OK</option>
            <option value="missing_in_source">Needs Reconciliation</option>
            <option value="conflict">Conflict</option>
          </select>
          <button type="button" className="btn btn-ghost" onClick={loadData}>
            <Search size={15} />
          </button>
        </div>

        <button type="button" className="btn btn-primary" disabled={busy} onClick={handleRemoteSync} data-testid="admin-sync-now-btn">
          <RefreshCw size={15} />
          Sync From Registration DB
        </button>
      </div>

      <div className={selected ? 'plasma-split' : undefined} style={selected ? undefined : { display: 'grid', gridTemplateColumns: '1fr', gap: '1rem' }}>
        <div className="card table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>KRITI ID</th>
                <th>Name</th>
                <th>Institution</th>
                <th>Reg / Pay</th>
                <th>Food</th>
                <th>Reconciliation</th>
              </tr>
            </thead>
            <tbody>
              {delegates.map((d) => (
                <tr key={d.id} style={{ cursor: 'pointer' }} onClick={() => inspectDelegate(d)}>
                  <td className="mono">{d.kriti_delegate_id}</td>
                  <td><strong>{d.full_name}</strong></td>
                  <td>{d.institution}</td>
                  <td>{d.registration_status} / {d.payment_status}</td>
                  <td>{d.is_food_eligible ? 'Eligible' : 'No'}</td>
                  <td>
                    <span className={`badge ${d.reconciliation_status === 'ok' ? 'badge-emerald' : 'badge-crimson'}`}>
                      {d.reconciliation_status}
                    </span>
                  </td>
                </tr>
              ))}
              {delegates.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--text-muted)' }}>No imported delegates yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {selected && (
          <div className="card-elevated" style={{ display: 'grid', gap: '0.7rem', alignContent: 'start' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong>{selected.full_name}</strong>
              <span className="mono">{selected.kriti_delegate_id}</span>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Internal UUID: <span className="mono">{selected.id}</span>
              <br />
              External PK: <span className="mono">{selected.external_record_id}</span>
            </div>
            {historySummary && (
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <span className="badge badge-cream">QR Cards: {historySummary.qrCount}</span>
                <span className="badge badge-amber">Meals: {historySummary.foodCount}</span>
                <span className="badge badge-emerald">Attendance: {historySummary.attCount}</span>
                <span className="badge badge-crimson">XP: {historySummary.points}</span>
              </div>
            )}
            <label style={{ fontSize: '0.8rem' }}>
              Card Artwork Variant
              <select
                className="select"
                value={selected.avatar_style || 'classic'}
                onChange={(e) => setSelected({ ...selected, avatar_style: e.target.value })}
              >
                <option value="classic">Auto (Name / Gender Cues)</option>
                <option value="female">Female Collector Card</option>
                <option value="male">Male Collector Card</option>
              </select>
            </label>
            <label style={{ fontSize: '0.8rem' }}>
              Public Bio
              <input
                className="input"
                value={selected.public_bio}
                onChange={(e) => setSelected({ ...selected, public_bio: e.target.value })}
              />
            </label>
            <label style={{ fontSize: '0.8rem' }}>
              Admin Notes
              <textarea
                className="textarea"
                rows={2}
                value={selected.admin_notes}
                onChange={(e) => setSelected({ ...selected, admin_notes: e.target.value })}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
              <input
                type="checkbox"
                checked={selected.is_food_eligible}
                onChange={(e) => setSelected({ ...selected, is_food_eligible: e.target.checked })}
              />
              Base Food Eligible
            </label>
            <button type="button" className="btn btn-emerald" disabled={busy} onClick={handleSaveAppFields}>
              Save App-Specific Info
            </button>
          </div>
        )}
      </div>

      {/* Controlled Export Fallback & Sync History */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '1rem' }}>
        <div className="card" style={{ display: 'grid', gap: '0.5rem' }}>
          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Upload size={16} /> Controlled JSON Import (Fallback Mode)
          </div>
          <textarea
            className="textarea mono"
            rows={4}
            placeholder='[{"external_record_id":"101","kriti_delegate_id":"KRITI-0101","full_name":"Dr. Example","institution":"KMC Warangal","registration_status":"confirmed","payment_status":"paid"}]'
            value={manualJson}
            onChange={(e) => setManualJson(e.target.value)}
          />
          <button type="button" className="btn btn-primary" disabled={busy || !manualJson.trim()} onClick={handleManualImport}>
            Run Controlled Import Sync
          </button>
        </div>

        <div className="card table-wrap">
          <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>Recent Sync Runs</div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Time (IST)</th>
                <th>Mode</th>
                <th>Status</th>
                <th>Counts</th>
              </tr>
            </thead>
            <tbody>
              {syncRuns.map((r) => (
                <tr key={r.id}>
                  <td>{formatIstTimestamp(r.started_at)}</td>
                  <td>{r.source_mode}</td>
                  <td>{r.status}</td>
                  <td>+{r.imported_count} / ~{r.updated_count} / ={r.unchanged_count} / !{r.failed_count} / ?{r.reconciliation_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

