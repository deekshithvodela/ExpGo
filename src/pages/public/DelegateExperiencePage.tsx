import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Award, Calendar, Flame, Map as MapIcon, Shield, Trophy } from 'lucide-react';
import {
  claimHotspotClue,
  claimStampByCode,
  fetchActiveMapData,
  getPublicDelegateExperience,
  getPublicLeaderboard,
} from '../../services/platformApi';
import { getSupabaseClient, isSandboxMode, isSupabaseConfigured } from '../../services/supabaseClient';
import type {
  EventCatalogItem,
  LeaderboardEntry,
  MapCategory,
  MapLocation,
  PublicExperienceResponse,
  StampItem,
} from '../../types/domain';
import { KmcCampusMap } from '../../components/KmcCampusMap';
import { formatDurationMs } from '../../utils/qr';

export function DelegateExperiencePage() {
  const { token = '' } = useParams();
  const [mapOpen, setMapOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [experience, setExperience] = useState<PublicExperienceResponse | null>(null);
  const [allStamps, setAllStamps] = useState<StampItem[]>([]);
  const [eventsCatalog, setEventsCatalog] = useState<EventCatalogItem[]>([]);
  const [mapCategories, setMapCategories] = useState<MapCategory[]>([]);
  const [mapLocations, setMapLocations] = useState<MapLocation[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardCat, setLeaderboardCat] = useState<string>('overall');
  const [clueInputs, setClueInputs] = useState<Record<string, string>>({});
  const [clueFeedback, setClueFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [stampCodeInput, setStampCodeInput] = useState('');
  const [stampCodeFeedback, setStampCodeFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadData = useCallback(async (silent = false) => {
    if (!isSupabaseConfigured && !isSandboxMode) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [exp, mapData, board] = await Promise.all([
        getPublicDelegateExperience(token),
        fetchActiveMapData(),
        getPublicLeaderboard(leaderboardCat, 50),
      ]);
      setExperience(exp);
      setMapCategories(mapData.categories);
      setMapLocations(mapData.locations);
      setLeaderboard(board ?? []);

      const supabase = getSupabaseClient();
      const hasEmbeddedCatalog =
        exp.status === 'ACTIVE' && Array.isArray(exp.events_catalog) && exp.events_catalog.length > 0;

      const [{ data: stampCatalog, error: stErr }, evtRes] = await Promise.all([
        supabase
          .from('stamps')
          .select('id, slug, title, description, icon_key, image_url, rarity')
          .eq('is_active', true),
        hasEmbeddedCatalog
          ? Promise.resolve({ data: exp.events_catalog, error: null })
          : supabase
              .from('events')
              .select('*')
              .eq('is_active', true)
              .order('sort_order', { ascending: true }),
      ]);
      if (stErr) throw new Error(stErr.message);
      if (evtRes.error) throw new Error(evtRes.error.message);
      setAllStamps((stampCatalog ?? []) as StampItem[]);
      setEventsCatalog((evtRes.data ?? []) as EventCatalogItem[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load KRITI experience');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [token, leaderboardCat]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleClueClaim = async (activityId: string, e: React.FormEvent) => {
    e.preventDefault();
    setClueFeedback(null);
    const code = clueInputs[activityId] ?? '';
    if (!code.trim()) return;
    try {
      const res = await claimHotspotClue(token, activityId, code);
      if (res.ok) {
        setClueFeedback({ ok: true, text: `Unlocked! +${res.points_awarded ?? 0} XP awarded.` });
        setClueInputs((prev) => ({ ...prev, [activityId]: '' }));
        await loadData(true);
      } else {
        setClueFeedback({ ok: false, text: res.message || 'Unable to claim clue.' });
      }
    } catch (err) {
      setClueFeedback({ ok: false, text: err instanceof Error ? err.message : 'Clue check failed' });
    }
  };

  const handleStampCodeClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setStampCodeFeedback(null);
    if (!stampCodeInput.trim()) return;
    try {
      const res = await claimStampByCode(token, stampCodeInput);
      if (res.ok) {
        setStampCodeFeedback({ ok: true, text: `Unlocked stamp "${res.stamp_title}"!` });
        setStampCodeInput('');
        await loadData(true);
      } else {
        setStampCodeFeedback({ ok: false, text: res.message || 'Invalid or rotated stamp code.' });
      }
    } catch (err) {
      setStampCodeFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Stamp code verification failed',
      });
    }
  };

  if (!isSupabaseConfigured && !isSandboxMode) {
    return (
      <div className="mobile-shell">
        <div className="card-elevated">
          <h2 style={{ marginTop: 0 }}>KRITI Delegate Card</h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            Configure Supabase environment variables to load this delegate pass.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="plasma-shell" data-testid="delegate-experience-page">
      <header className="plasma-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
          <span className="badge badge-crimson">KRITI</span>
          <strong style={{ fontSize: '0.88rem' }}>Kakatiya Medical College • Delegate Card</strong>
        </div>
        {experience?.status === 'ACTIVE' && (
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '0.26rem 0.65rem', fontSize: '0.76rem' }}
            onClick={() => setMapOpen((v) => !v)}
            data-testid="topbar-toggle-map-btn"
          >
            {mapOpen ? <ArrowLeft size={13} /> : <MapIcon size={13} />}
            {mapOpen ? 'Back to Card' : 'Open Map'}
          </button>
        )}
      </header>

      <main className="mobile-shell" style={{ flex: 1, width: '100%' }}>
        {loading && (
          <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
            Loading Delegate Card...
          </div>
        )}

        {error && <div className="alert-banner alert-error">{error}</div>}

        {!loading && experience && experience.status !== 'ACTIVE' && (
          <div className="card-elevated" style={{ textAlign: 'center', padding: '2rem 1.25rem' }}>
            <Shield size={40} color="var(--accent-crimson)" style={{ marginBottom: '0.6rem' }} />
            <h2 style={{ margin: '0 0 0.5rem' }}>
              {experience.status === 'CARD_UNASSIGNED' && 'Unactivated KRITI Card'}
              {experience.status === 'CARD_REVOKED' && 'Card Revoked'}
              {experience.status === 'CARD_REPLACED' && 'Card Replaced'}
              {experience.status === 'CARD_NOT_FOUND' && 'Invalid QR Card'}
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: 0 }}>
              {experience.status === 'CARD_UNASSIGNED' &&
                `Card ${experience.card_serial} has not been linked yet. Visit the Hospitality Desk to assign it to your Delegate ID.`}
              {experience.status === 'CARD_REVOKED' &&
                'This physical QR card has been revoked. Please contact the Hospitality Desk.'}
              {experience.status === 'CARD_REPLACED' &&
                'This card was replaced with a newer KRITI card. Please scan your replacement card.'}
              {experience.status === 'CARD_NOT_FOUND' &&
                'This QR hash could not be verified. Please contact the Hospitality Desk.'}
            </p>
          </div>
        )}

        {!loading && experience && experience.status === 'ACTIVE' && mapOpen && (
          <div data-testid="delegate-map-view">
            <KmcCampusMap
              categories={mapCategories}
              locations={mapLocations}
              delegatePoints={experience.total_points}
              delegateLabel={experience.delegate.full_name}
              fullScreen={true}
              onCloseMap={() => setMapOpen(false)}
            />
          </div>
        )}

        {!loading && experience && experience.status === 'ACTIVE' && !mapOpen && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.9rem', minWidth: 0 }}>
            {/* Static Delegate Details + Open Map Button */}
            <div className="card-elevated">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                <div>
                  <span className="badge badge-crimson">DELEGATE PASS</span>
                  <h1 style={{ margin: '0.4rem 0 0.15rem', fontSize: '1.3rem' }}>
                    {experience.delegate.full_name}
                  </h1>
                  <div className="mono" style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                    {experience.delegate.kriti_delegate_id}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                    {experience.delegate.institution || 'Kakatiya Medical College Delegate'}
                  </div>
                </div>
                <div
                  style={{
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '4px',
                    padding: '0.45rem 0.7rem',
                    textAlign: 'center',
                    flexShrink: 0,
                  }}
                >
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>SCORE</div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {experience.total_points}
                  </div>
                </div>
              </div>

              {experience.delegate.public_bio && (
                <p style={{ margin: '0.65rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  {experience.delegate.public_bio}
                </p>
              )}

              <button
                type="button"
                className="btn btn-primary btn-xl"
                style={{ marginTop: '0.9rem' }}
                onClick={() => setMapOpen(true)}
                data-testid="open-campus-map-btn"
              >
                <MapIcon size={19} />
                Open Campus Map (Nav &amp; Overview)
              </button>
            </div>

            {/* Registered & Configured Events (Placeholder Images Supported) */}
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.7rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                  <Calendar size={16} color="var(--accent-crimson)" />
                  <span>Events &amp; Registrations</span>
                </div>
                <span className="badge badge-cream">
                  {experience.delegate.registered_events.length} Registered
                </span>
              </div>

              {eventsCatalog.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 145px), 1fr))', gap: '0.6rem' }}>
                  {eventsCatalog.map((ev) => {
                    const isReg = experience.delegate.registered_events.some((re) => {
                      const name = typeof re === 'string' ? re : re.name;
                      return name.toLowerCase() === ev.title.toLowerCase();
                    });
                    return (
                      <div
                        key={ev.id}
                        className="card"
                        style={{
                          padding: '0.6rem',
                          borderLeft: isReg ? '3px solid var(--accent-crimson)' : undefined,
                          opacity: isReg ? 1 : 0.62,
                        }}
                      >
                        <img
                          src={ev.image_url || `${import.meta.env.BASE_URL}placeholders/event-placeholder.svg`}
                          alt={ev.title}
                          style={{
                            width: '100%',
                            height: 74,
                            objectFit: 'contain',
                            background: 'var(--bg-inset)',
                            borderRadius: '3px',
                            marginBottom: '0.45rem',
                          }}
                        />
                        <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{ev.title}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          {ev.venue || ev.category}
                        </div>
                        <span
                          className={`badge ${isReg ? 'badge-emerald' : ''}`}
                          style={{ marginTop: '0.35rem', fontSize: '0.64rem' }}
                        >
                          {isReg ? 'Registered' : ev.category}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {experience.delegate.registered_events.map((ev, idx) => (
                    <span key={idx} className="badge badge-cream">
                      {typeof ev === 'string' ? ev : ev.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Stamps Collected at Game Stalls & Hotspots */}
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.7rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                  <Award size={16} color="var(--accent-crimson)" />
                  <span>Stamps Collected (Stalls &amp; Hotspots)</span>
                </div>
                <span className="badge badge-cream">
                  {experience.collected_stamps.length} / {Math.max(allStamps.length, experience.collected_stamps.length)}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 140px), 1fr))', gap: '0.6rem' }}>
                {(allStamps.length > 0 ? allStamps : experience.collected_stamps).map((stamp) => {
                  const collected = experience.collected_stamps.find((c) => c.slug === stamp.slug);
                  return (
                    <div
                      key={stamp.slug}
                      className="card"
                      style={{
                        padding: '0.6rem',
                        textAlign: 'center',
                        opacity: collected ? 1 : 0.45,
                        borderLeft: collected ? '3px solid var(--accent-crimson)' : undefined,
                      }}
                    >
                      <img
                        src={stamp.image_url || `${import.meta.env.BASE_URL}placeholders/stamp-placeholder.svg`}
                        alt={stamp.title}
                        width={64}
                        height={64}
                        style={{
                          objectFit: 'contain',
                          borderRadius: '50%',
                          marginBottom: '0.35rem',
                          filter: collected ? 'none' : 'grayscale(100%)',
                        }}
                      />
                      <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{stamp.title}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        {collected ? 'Collected' : 'Locked'} • {stamp.rarity}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ marginTop: '0.8rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: '0.4rem' }}>
                  Enter Stamp Code
                </div>
                {stampCodeFeedback && (
                  <div
                    className={`alert-banner ${stampCodeFeedback.ok ? 'alert-ok' : 'alert-error'}`}
                    style={{ marginBottom: '0.5rem' }}
                    data-testid="delegate-stamp-code-feedback"
                  >
                    {stampCodeFeedback.text}
                  </div>
                )}
                <form
                  onSubmit={handleStampCodeClaim}
                  style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}
                  data-testid="delegate-stamp-code-form"
                >
                  <input
                    className="input mono"
                    style={{ flex: '1 1 160px' }}
                    placeholder="Stamp claim code (e.g., KMC2026)"
                    value={stampCodeInput}
                    onChange={(e) => setStampCodeInput(e.target.value.toUpperCase())}
                    data-testid="delegate-stamp-code-input"
                  />
                  <button type="submit" className="btn btn-primary" data-testid="delegate-stamp-code-btn">
                    Redeem Stamp
                  </button>
                </form>
              </div>

              {experience.clue_activities.length > 0 && (
                <div style={{ marginTop: '0.85rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, fontSize: '0.86rem', marginBottom: '0.5rem' }}>
                    <Flame size={15} color="var(--accent-crimson)" /> Hotspot Clue Check-In
                  </div>
                  {clueFeedback && (
                    <div
                      className={`alert-banner ${clueFeedback.ok ? 'alert-ok' : 'alert-error'}`}
                      style={{ marginBottom: '0.55rem' }}
                      data-testid="delegate-clue-feedback"
                    >
                      {clueFeedback.text}
                    </div>
                  )}
                  <div style={{ display: 'grid', gap: '0.5rem' }}>
                    {experience.clue_activities.map((act) => (
                      <form
                        key={act.id}
                        onSubmit={(e) => handleClueClaim(act.id, e)}
                        style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}
                      >
                        <span style={{ fontSize: '0.8rem', flex: '1 1 180px' }}>
                          <strong>{act.title}</strong> (+{act.points} XP)
                        </span>
                        <input
                          className="input mono"
                          style={{ flex: '1 1 130px' }}
                          placeholder="Clue code"
                          value={clueInputs[act.id] ?? ''}
                          onChange={(e) =>
                            setClueInputs((prev) => ({ ...prev, [act.id]: e.target.value }))
                          }
                        />
                        <button type="submit" className="btn btn-primary">
                          Claim
                        </button>
                      </form>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Leaderboard of Mini-Games / KRITI Leaderboard */}
            <div className="card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                  marginBottom: '0.7rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                  <Trophy size={16} color="var(--accent-crimson)" />
                  <span>KRITI Leaderboard</span>
                </div>
                <select
                  className="select"
                  style={{ width: 'auto', maxWidth: '100%' }}
                  value={leaderboardCat}
                  onChange={(e) => setLeaderboardCat(e.target.value)}
                >
                  <option value="overall">Overall XP</option>
                  <option value="mini-games">Mini-Games</option>
                  <option value="speed-trials">Timed Trials (Fastest)</option>
                  <option value="treasure-hunt">Treasure Hunt</option>
                </select>
              </div>
              {leaderboard.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', margin: 0 }}>
                  No scores recorded in this category yet.
                </p>
              ) : (
                <div style={{ display: 'grid', gap: '0.4rem' }}>
                  {leaderboard.map((row) => {
                    const isSelf = row.kriti_delegate_id === experience.delegate.kriti_delegate_id;
                    return (
                      <div
                        key={row.kriti_delegate_id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.5rem 0.65rem',
                          borderRadius: '4px',
                          background: 'var(--bg-elevated)',
                          borderLeft: isSelf ? '3px solid var(--accent-crimson)' : '3px solid transparent',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <span className="badge badge-cream">#{row.rank}</span>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{row.full_name}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                              {row.institution} • {row.stamp_count} stamps
                            </div>
                          </div>
                        </div>
                        <strong style={{ color: 'var(--text-primary)' }}>
                          {row.best_time_ms ? `${formatDurationMs(row.best_time_ms)} • ` : ''}
                          {row.total_points} XP
                        </strong>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
