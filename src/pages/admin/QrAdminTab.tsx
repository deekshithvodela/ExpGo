import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Plus, Printer, Settings, ShieldOff } from 'lucide-react';
import { getSupabaseClient } from '../../services/supabaseClient';
import {
  bulkGenerateQrCards,
  fetchPlatformSettings,
  revokeQrCard,
  savePlatformSettings,
} from '../../services/platformApi';
import type { PlatformSettings } from '../../types/domain';
import {
  buildQrUrl,
  DEFAULT_PLATFORM_SETTINGS,
  downloadCsv,
  formatIstTimestamp,
} from '../../utils/qr';

interface QrCardRow {
  id: string;
  card_serial: string;
  token: string;
  batch_code: string;
  status: string;
  delegate_id: string | null;
  assigned_at: string | null;
  created_at: string;
}

interface QrHistoryRow {
  id: string;
  action: string;
  actor_display_name: string;
  reason: string | null;
  created_at: string;
  qr_card?: { card_serial: string } | null;
  delegate?: { kriti_delegate_id: string; full_name: string } | null;
}

export function QrAdminTab() {
  const [cards, setCards] = useState<QrCardRow[]>([]);
  const [history, setHistory] = useState<QrHistoryRow[]>([]);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [count, setCount] = useState(25);
  const [batchCode, setBatchCode] = useState('KMC26');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unassigned' | 'active' | 'revoked' | 'replaced'>('all');
  const [batchFilter, setBatchFilter] = useState<string>('');
  const [printPreviews, setPrintPreviews] = useState<Array<{ serial: string; url: string; dataUrl: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    const supabase = getSupabaseClient();
    const [{ data: cardData, error: cardErr }, { data: histData, error: histErr }, loadedSettings] = await Promise.all([
      supabase.from('qr_cards').select('*').order('created_at', { ascending: false }).limit(5000),
      supabase
        .from('qr_assignment_history')
        .select('id, action, actor_display_name, reason, created_at, qr_card:qr_cards(card_serial), delegate:delegates(kriti_delegate_id, full_name)')
        .order('created_at', { ascending: false })
        .limit(100),
      fetchPlatformSettings(),
    ]);
    if (cardErr || histErr) {
      setMsg({ kind: 'error', text: cardErr?.message || histErr?.message || 'Failed to load QR inventory.' });
      return;
    }
    setCards((cardData ?? []) as QrCardRow[]);
    setHistory((histData ?? []) as unknown as QrHistoryRow[]);
    setSettings(loadedSettings);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const saved = await savePlatformSettings(settings);
      setSettings(saved);
      setMsg({
        kind: 'ok',
        text: `Saved QR domain & hash config: ${buildQrUrl('X'.repeat(saved.qr_hash_length), saved)} (${saved.qr_hash_length} chars).`,
      });
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to save QR settings' });
    } finally {
      setBusy(false);
    }
  };

  const handleBulkGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const created = await bulkGenerateQrCards(count, batchCode, settings.qr_hash_length);
      setMsg({
        kind: 'ok',
        text: `Generated ${created.length} unassigned QR cards (${settings.qr_hash_length}-char hash) in batch ${batchCode}.`,
      });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Bulk generation failed' });
    } finally {
      setBusy(false);
    }
  };

  const filteredCards = cards.filter((c) => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    const bf = batchFilter.trim().toLowerCase();
    if (bf && !c.batch_code.toLowerCase().includes(bf)) return false;
    return true;
  });

  const handleExportCsv = () => {
    const label = batchFilter.trim() || batchCode;
    downloadCsv(
      `kriti-qr-cards-${label}.csv`,
      ['Card Serial', 'Batch', 'Status', 'Public QR URL', 'Assigned At'],
      filteredCards.map((c) => [c.card_serial, c.batch_code, c.status, buildQrUrl(c.token, settings), c.assigned_at ?? ''])
    );
  };

  const handlePreparePrintSheet = async () => {
    const unassigned = filteredCards.filter((c) => c.status === 'unassigned');
    const rendered = await Promise.all(
      unassigned.map(async (c) => {
        const url = buildQrUrl(c.token, settings);
        const dataUrl = await QRCode.toDataURL(url, { width: 180, margin: 1 });
        return { serial: c.card_serial, url, dataUrl };
      })
    );
    setPrintPreviews(rendered);
  };

  const handleRevoke = async (token: string) => {
    const reason = window.prompt('Reason for revoking card:', 'Revoked by Admin');
    if (!reason || !reason.trim()) return;
    setMsg(null);
    try {
      const res = await revokeQrCard(token, reason.trim());
      if (!res.ok) {
        setMsg({ kind: 'error', text: res.message || 'Revocation failed' });
        return;
      }
      setMsg({ kind: 'ok', text: `Revoked QR card ${res.card_serial ?? ''}.` });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Revocation failed' });
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }} data-testid="admin-qr-tab">
      {msg && <div className={`alert-banner ${msg.kind === 'ok' ? 'alert-ok' : 'alert-error'}`}>{msg.text}</div>}

      {/* Flexible Domain / Hash Configuration */}
      <form onSubmit={handleSaveSettings} className="card-elevated no-print" style={{ display: 'grid', gap: '0.65rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
          <Settings size={16} color="var(--accent-crimson)" />
          <span>Domain &amp; Hash Length Configuration</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.55rem' }}>
          <label style={{ fontSize: '0.78rem' }}>
            Base Domain (External Repo)
            <input
              className="input mono"
              value={settings.qr_base_domain}
              onChange={(e) => setSettings({ ...settings, qr_base_domain: e.target.value })}
              placeholder="https://kritikmc.com"
              data-testid="qr-base-domain-input"
            />
          </label>
          <label style={{ fontSize: '0.78rem' }}>
            Path Prefix (blank or /q)
            <input
              className="input mono"
              value={settings.qr_path_prefix}
              onChange={(e) => setSettings({ ...settings, qr_path_prefix: e.target.value })}
              placeholder="(blank for /<hash>)"
              data-testid="qr-path-prefix-input"
            />
          </label>
          <label style={{ fontSize: '0.78rem' }}>
            Hash Character Length (8–64)
            <input
              className="input mono"
              type="number"
              min={8}
              max={64}
              value={settings.qr_hash_length}
              onChange={(e) => setSettings({ ...settings, qr_hash_length: Number(e.target.value) })}
              data-testid="qr-hash-length-input"
            />
          </label>
          <label style={{ fontSize: '0.78rem' }}>
            Hash Charset
            <select
              className="select"
              value={settings.qr_hash_charset}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  qr_hash_charset: e.target.value as PlatformSettings['qr_hash_charset'],
                })
              }
            >
              <option value="alphanumeric">Alphanumeric (A-Z, a-z, 2-9)</option>
              <option value="base64url">Base64URL (-, _)</option>
              <option value="hex">Hexadecimal (0-9, a-f)</option>
            </select>
          </label>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'grid', gap: '0.2rem' }}>
            <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Preview: {buildQrUrl('X'.repeat(Math.min(16, Math.max(8, settings.qr_hash_length))), settings)} ({settings.qr_hash_length} chars)
            </span>
            <span style={{ fontSize: '0.74rem', color: settings.qr_hash_length < 12 ? '#f59e0b' : 'var(--text-muted)' }} data-testid="qr-live-readiness-note">
              {settings.qr_hash_length < 12
                ? 'Recommendation: Use >= 12 chars (alphanumeric/base64url) for large pre-event batches.'
                : 'Dynamic live lookup: newly generated hashes resolve immediately without redeploying.'}
            </span>
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy} data-testid="save-qr-settings-btn">
            Save Domain &amp; Hash Config
          </button>
        </div>
      </form>

      <form onSubmit={handleBulkGenerate} className="card no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'flex-end' }}>
        <label style={{ fontSize: '0.78rem' }}>
          Quantity (1–1000)
          <input
            className="input"
            type="number"
            min={1}
            max={1000}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          />
        </label>
        <label style={{ fontSize: '0.78rem' }}>
          Batch Code
          <input className="input" value={batchCode} onChange={(e) => setBatchCode(e.target.value)} />
        </label>
        <button type="submit" className="btn btn-emerald" disabled={busy}>
          <Plus size={15} />
          Generate ({settings.qr_hash_length}-char Hash)
        </button>
        <button type="button" className="btn btn-primary" onClick={handlePreparePrintSheet}>
          <Printer size={15} />
          Build Print Sheet
        </button>
        <button type="button" className="btn" onClick={handleExportCsv}>
          <Download size={15} />
          Export CSV
        </button>
      </form>

      {printPreviews.length > 0 && (
        <div className="card">
          <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <strong>Printable QR Card Sheet ({printPreviews.length} unassigned cards)</strong>
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <button type="button" className="btn btn-ghost" onClick={() => setPrintPreviews([])}>
                Hide Sheet
              </button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                Print Now
              </button>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '0.75rem' }}>
            {printPreviews.map((item) => (
              <div key={item.serial} style={{ border: '1px solid #32312e', borderRadius: 4, padding: '0.5rem', textAlign: 'center', background: '#fff', color: '#161616', breakInside: 'avoid' }}>
                <img src={item.dataUrl} alt={item.serial} width={140} height={140} />
                <div className="mono" style={{ fontSize: '0.74rem', fontWeight: 700 }}>{item.serial}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card table-wrap no-print">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.65rem' }}>
          <div style={{ fontWeight: 700 }}>QR Card Inventory ({filteredCards.length} of {cards.length})</div>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ maxWidth: 165, padding: '0.28rem 0.55rem', fontSize: '0.78rem' }}
              placeholder="Filter batch (e.g., KMC26)"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              data-testid="qr-batch-filter-input"
            />
            <select
              className="select"
              style={{ maxWidth: 155, padding: '0.28rem 0.55rem', fontSize: '0.78rem' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              data-testid="qr-status-filter-select"
            >
              <option value="all">All statuses</option>
              <option value="unassigned">Unassigned</option>
              <option value="active">Active</option>
              <option value="revoked">Revoked</option>
              <option value="replaced">Replaced</option>
            </select>
          </div>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Serial</th>
              <th>Batch</th>
              <th>Status</th>
              <th>QR URL</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredCards.map((c) => (
              <tr key={c.id}>
                <td className="mono">{c.card_serial}</td>
                <td>{c.batch_code}</td>
                <td><span className="badge badge-cream">{c.status}</span></td>
                <td className="mono" style={{ fontSize: '0.74rem' }}>{buildQrUrl(c.token, settings)}</td>
                <td>
                  {(c.status === 'active' || c.status === 'unassigned') && (
                    <button type="button" className="btn btn-primary" style={{ padding: '0.22rem 0.5rem', fontSize: '0.74rem' }} onClick={() => handleRevoke(c.token)}>
                      <ShieldOff size={12} /> Revoke
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card table-wrap no-print">
        <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>Assignment History</div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Time (IST)</th>
              <th>Card</th>
              <th>Action</th>
              <th>Delegate</th>
              <th>Actor</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.id}>
                <td>{formatIstTimestamp(h.created_at)}</td>
                <td className="mono">{h.qr_card?.card_serial}</td>
                <td>{h.action}</td>
                <td>{h.delegate ? `${h.delegate.full_name} (${h.delegate.kriti_delegate_id})` : '—'}</td>
                <td>{h.actor_display_name}</td>
                <td>{h.reason ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
