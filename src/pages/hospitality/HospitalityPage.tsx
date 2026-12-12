import { useCallback, useEffect, useState } from 'react';
import { Hash, RefreshCw, Search, ShieldOff, UserCheck } from 'lucide-react';
import { StaffShell } from '../../components/StaffShell';
import { QrScannerPanel } from '../../components/QrScannerPanel';
import {
  assignQrCard,
  lookupQrForStaff,
  replaceQrCard,
  revokeQrCard,
  searchUnassignedQrCards,
} from '../../services/platformApi';
import { getSupabaseClient } from '../../services/supabaseClient';
import type { DelegateRecord, StaffQrLookupResult } from '../../types/domain';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { sanitizePostgrestSearchTerm } from '../../utils/qr';

interface UnassignedCardItem {
  id: string;
  card_serial: string;
  token: string;
  batch_code: string;
  created_at: string;
}

export function HospitalityPage() {
  const online = useOnlineStatus();
  const [scannedToken, setScannedToken] = useState<string>('');
  const [cardLookup, setCardLookup] = useState<StaffQrLookupResult | null>(null);
  const [hashQuery, setHashQuery] = useState('');
  const [unassignedCards, setUnassignedCards] = useState<UnassignedCardItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<DelegateRecord[]>([]);
  const [selectedDelegate, setSelectedDelegate] = useState<DelegateRecord | null>(null);
  const [replaceReason, setReplaceReason] = useState('Lost or damaged card');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error' | 'warn'; text: string } | null>(null);

  const loadUnassigned = useCallback(async (q = '') => {
    try {
      const list = await searchUnassignedQrCards(q, 25);
      setUnassignedCards(list ?? []);
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to load unassigned cards',
      });
    }
  }, []);

  useEffect(() => {
    loadUnassigned('');
  }, [loadUnassigned]);

  const handleScanToken = useCallback(async (token: string, preserveFeedback = false) => {
    setScannedToken(token);
    if (!preserveFeedback) setFeedback(null);
    setBusy(true);
    try {
      const res = await lookupQrForStaff(token);
      setCardLookup(res);
      if (!res.found) {
        setFeedback({ kind: 'error', text: 'QR token was not found in inventory.' });
      }
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Lookup failed' });
    } finally {
      setBusy(false);
    }
  }, []);

  const handleSearchDelegates = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = sanitizePostgrestSearchTerm(searchQuery);
    if (!q) return;
    setBusy(true);
    setFeedback(null);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('delegates')
        .select('*')
        .or(`kriti_delegate_id.ilike.%${q}%,full_name.ilike.%${q}%`)
        .order('full_name')
        .limit(20);
      if (error) throw new Error(error.message);
      setSearchResults((data ?? []) as DelegateRecord[]);
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Search failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async () => {
    if (!scannedToken || !selectedDelegate) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await assignQrCard(scannedToken, selectedDelegate.id);
      if (res.ok) {
        setFeedback({
          kind: 'ok',
          text: `Assigned card ${res.card_serial} to ${selectedDelegate.full_name} (${selectedDelegate.kriti_delegate_id}).`,
        });
        await handleScanToken(scannedToken, true);
        await loadUnassigned(hashQuery);
      } else {
        setFeedback({ kind: 'warn', text: res.message || res.code });
      }
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Assignment failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleReplace = async () => {
    if (!scannedToken || !selectedDelegate) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await replaceQrCard(selectedDelegate.id, scannedToken, replaceReason);
      if (res.ok) {
        setFeedback({
          kind: 'ok',
          text: `Replaced previous card (${res.old_card_serial ?? 'none'}) with ${res.new_card_serial} for ${selectedDelegate.full_name}. Operational history preserved.`,
        });
        await handleScanToken(scannedToken, true);
        await loadUnassigned(hashQuery);
      } else {
        setFeedback({ kind: 'error', text: res.message || res.code });
      }
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Replacement failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (!scannedToken) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await revokeQrCard(scannedToken, replaceReason || 'Revoked at Hospitality Desk');
      if (res.ok) {
        setFeedback({ kind: 'warn', text: `Card ${res.card_serial} revoked.` });
        await handleScanToken(scannedToken, true);
        await loadUnassigned(hashQuery);
      } else {
        setFeedback({ kind: 'error', text: res.message || res.code });
      }
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Revocation failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <StaffShell title="Hospitality & QR Card Desk">
      <div style={{ display: 'grid', gap: '1rem' }} data-testid="hospitality-page">
        {feedback && (
          <div className={`alert-banner alert-${feedback.kind === 'ok' ? 'ok' : feedback.kind === 'warn' ? 'warn' : 'error'}`}>
            {feedback.text}
          </div>
        )}

        <div className="plasma-split">
          {/* Column 1: QR Scanner + Unassigned Hash Search */}
          <div style={{ display: 'grid', gap: '0.75rem', alignContent: 'start', minWidth: 0 }}>
            <QrScannerPanel
              label="1. Scan QR Card or Enter Hash"
              onScanToken={handleScanToken}
              disabled={busy || !online}
            />

            <div className="card" style={{ display: 'grid', gap: '0.55rem' }} data-testid="unassigned-hash-search-panel">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                <Hash size={16} color="var(--accent-crimson)" />
                <span>Search Unassigned Hashes ({unassignedCards.length})</span>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadUnassigned(hashQuery);
                }}
                style={{ display: 'flex', gap: '0.45rem' }}
              >
                <input
                  className="input mono"
                  placeholder="Search serial, batch, or hash..."
                  value={hashQuery}
                  onChange={(e) => setHashQuery(e.target.value)}
                  data-testid="unassigned-hash-search-input"
                />
                <button type="submit" className="btn btn-primary" data-testid="unassigned-hash-search-btn">
                  Find
                </button>
              </form>
              <div style={{ display: 'grid', gap: '0.35rem', maxHeight: 200, overflowY: 'auto' }}>
                {unassignedCards.map((c) => {
                  const selected = scannedToken === c.token;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className="card"
                      style={{
                        padding: '0.45rem 0.65rem',
                        textAlign: 'left',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        borderLeft: selected ? '3px solid var(--accent-crimson)' : undefined,
                      }}
                      onClick={() => handleScanToken(c.token)}
                      data-testid={`pick-unassigned-${c.token}`}
                    >
                      <span className="mono" style={{ fontSize: '0.78rem' }}>{c.token}</span>
                      <span className="badge badge-cream">{c.card_serial}</span>
                    </button>
                  );
                })}
                {unassignedCards.length === 0 && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    No unassigned hashes match your search. Generate batches in Admin &rarr; QR &amp; Hash Config.
                  </div>
                )}
              </div>
            </div>

            {cardLookup && cardLookup.found && (
              <div className="card-elevated" data-testid="hospitality-card-status">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span className="mono" style={{ fontWeight: 700 }}>{cardLookup.card_serial}</span>
                  <span
                    className={`badge ${
                      cardLookup.card_status === 'unassigned'
                        ? 'badge-cream'
                        : cardLookup.card_status === 'active'
                        ? 'badge-emerald'
                        : 'badge-crimson'
                    }`}
                  >
                    {cardLookup.card_status?.toUpperCase()}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Hash: <span className="mono">{scannedToken}</span> • Batch: {cardLookup.batch_code}
                </div>
                {cardLookup.delegate && (
                  <div className="card" style={{ marginTop: '0.65rem', padding: '0.7rem' }}>
                    <div style={{ fontWeight: 700 }}>{cardLookup.delegate.full_name}</div>
                    <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {cardLookup.delegate.kriti_delegate_id}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {cardLookup.delegate.institution}
                    </div>
                  </div>
                )}
                {(cardLookup.card_status === 'active' || cardLookup.card_status === 'unassigned') && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ marginTop: '0.75rem', width: '100%' }}
                    disabled={busy || !online}
                    onClick={handleRevoke}
                    data-testid="revoke-card-btn"
                  >
                    <ShieldOff size={16} />
                    Revoke This Card
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Column 2: Search Imported Delegate + Confirm Assignment */}
          <div style={{ display: 'grid', gap: '0.75rem', alignContent: 'start', minWidth: 0 }}>
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, marginBottom: '0.7rem' }}>
                <Search size={18} color="var(--accent-crimson)" />
                <span>2. Find Imported Delegate</span>
              </div>
              <form onSubmit={handleSearchDelegates} style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  className="input"
                  placeholder="Search KRITI Delegate ID or Name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  data-testid="delegate-search-input"
                />
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  Search
                </button>
              </form>

              <div style={{ display: 'grid', gap: '0.45rem', marginTop: '0.75rem' }}>
                {searchResults.map((d) => {
                  const selected = selectedDelegate?.id === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      className="card"
                      style={{
                        textAlign: 'left',
                        cursor: 'pointer',
                        padding: '0.65rem',
                        borderLeft: selected ? '3px solid var(--accent-crimson)' : undefined,
                      }}
                      onClick={() => setSelectedDelegate(d)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>{d.full_name}</strong>
                        <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {d.kriti_delegate_id}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {d.institution} • Reg: {d.registration_status} • Pay: {d.payment_status}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedDelegate && (
              <div className="card-elevated" data-testid="hospitality-confirm-panel">
                <div style={{ fontWeight: 700, marginBottom: '0.4rem' }}>
                  3. Confirm Assignment for {selectedDelegate.full_name}
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
                  ID: <span className="mono">{selectedDelegate.kriti_delegate_id}</span> • Status:{' '}
                  {selectedDelegate.registration_status} / {selectedDelegate.payment_status}
                </div>

                <div style={{ marginBottom: '0.75rem' }}>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                    Replacement / Revocation Reason
                  </label>
                  <input
                    className="input"
                    value={replaceReason}
                    onChange={(e) => setReplaceReason(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-emerald"
                    style={{ flex: 1 }}
                    disabled={
                      busy ||
                      !online ||
                      !cardLookup?.found ||
                      cardLookup.card_status !== 'unassigned'
                    }
                    onClick={handleAssign}
                    data-testid="confirm-assign-btn"
                  >
                    <UserCheck size={16} />
                    Assign Hash to Delegate
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    disabled={
                      busy ||
                      !online ||
                      !cardLookup?.found ||
                      cardLookup.card_status !== 'unassigned'
                    }
                    onClick={handleReplace}
                    data-testid="replace-card-btn"
                  >
                    <RefreshCw size={16} />
                    Replace Existing Card
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </StaffShell>
  );
}
