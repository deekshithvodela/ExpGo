import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Award, Calendar, Flame, Map as MapIcon, Shield, Trophy } from 'lucide-react';
import {
  claimHotspotClue,
  claimStampByCode,
  fetchActiveMapData,
  getPublicDelegateExperience,
  getPublicLeaderboard,
  setPublicDelegateAvatarStyle,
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
import {
  SubwayCoinShelf,
  pickCoinEmblem,
  type CoinMetalTier,
  type SubwayCoinItem,
} from '../../components/SubwayCoinShelf';
import { parseDelegateCardFields, resolveDelegateCardVariant } from '../../utils/delegateCard';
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
  const [activeTab, setActiveTab] = useState<'events' | 'stamps' | 'leaderboard'>('events');
  const [clueInputs, setClueInputs] = useState<Record<string, string>>({});
  const [clueFeedback, setClueFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [stampCodeInput, setStampCodeInput] = useState('');
  const [stampCodeFeedback, setStampCodeFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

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

  const handleSelectAvatarStyle = async (choice: 'male' | 'female') => {
    setAvatarError(null);
    setAvatarSaving(true);
    try {
      const res = await setPublicDelegateAvatarStyle(token, choice);
      if (res.ok) {
        setExperience((prev) =>
          prev && prev.status === 'ACTIVE'
            ? {
                ...prev,
                delegate: { ...prev.delegate, avatar_style: res.avatar_style ?? choice },
              }
            : prev
        );
        setAvatarPickerOpen(false);
      } else {
        setAvatarError(res.message || 'Unable to save character choice');
      }
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Failed to save character choice');
    } finally {
      setAvatarSaving(false);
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
          <span className="badge badge-crimson" style={{ flexShrink: 0 }}>KRITI</span>
          <strong
            style={{
              fontSize: '0.86rem',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            Delegate Pass
          </strong>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
          {experience?.status === 'ACTIVE' &&
            (experience.delegate.avatar_style === 'male' ||
              experience.delegate.avatar_style === 'female') && (
              <button
                type="button"
                className="topbar-avatar-toggle"
                disabled={avatarSaving}
                onClick={() => {
                  const next = experience.delegate.avatar_style === 'female' ? 'male' : 'female';
                  void handleSelectAvatarStyle(next);
                }}
                title={`Switch character (Currently ${
                  experience.delegate.avatar_style === 'female' ? 'Female' : 'Male'
                })`}
                aria-label={`Switch character look (currently ${
                  experience.delegate.avatar_style === 'female' ? 'Female' : 'Male'
                })`}
                data-testid="avatar-switch-btn"
              >
                <span className={experience.delegate.avatar_style === 'male' ? 'active' : undefined}>
                  ♂
                </span>
                <span className={experience.delegate.avatar_style === 'female' ? 'active' : undefined}>
                  ♀
                </span>
              </button>
            )}
          {experience?.status === 'ACTIVE' && mapOpen && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '0.26rem 0.65rem', fontSize: '0.76rem', flexShrink: 0 }}
              onClick={() => setMapOpen(false)}
              data-testid="topbar-toggle-map-btn"
            >
              <ArrowLeft size={13} />
              Back to Card
            </button>
          )}
        </div>
      </header>

      <main className="mobile-shell delegate-card-shell" style={{ flex: 1, width: '100%' }}>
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
              avatarVariant={resolveDelegateCardVariant(experience.delegate)}
              fullScreen={true}
              onCloseMap={() => setMapOpen(false)}
            />
          </div>
        )}

        {!loading && experience && experience.status === 'ACTIVE' && !mapOpen && (() => {
          const cardVariant = resolveDelegateCardVariant(experience.delegate);
          const cardMeta = parseDelegateCardFields(experience.delegate);
          const needsAvatarChoice =
            experience.delegate.avatar_style !== 'male' &&
            experience.delegate.avatar_style !== 'female';
          const showAvatarModal = needsAvatarChoice || avatarPickerOpen;

          const registeredNames = new Set(
            experience.delegate.registered_events.map((re) =>
              (typeof re === 'string' ? re : re.name).trim().toLowerCase()
            )
          );

          const eventCoinItems: SubwayCoinItem[] =
            eventsCatalog.length > 0
              ? eventsCatalog.map((ev, idx) => {
                  const isReg = registeredNames.has(ev.title.trim().toLowerCase());
                  const metal: CoinMetalTier = isReg ? (idx % 2 === 0 ? 'crimson' : 'gold') : 'locked';
                  return {
                    id: ev.id,
                    title: ev.title,
                    subtitle: ev.venue || ev.category,
                    unlocked: isReg,
                    metal,
                    emblem: pickCoinEmblem(ev.title, ev.category, false),
                    imageUrl: ev.image_url,
                    detailMeta: isReg ? `Registered • ${ev.category}` : `Open Event • ${ev.category}`,
                    detailDescription: ev.description || (ev.venue ? `Venue: ${ev.venue}` : undefined),
                  };
                })
              : experience.delegate.registered_events.map((re, idx) => {
                  const name = typeof re === 'string' ? re : re.name;
                  const cat = typeof re === 'string' ? 'Registered' : re.category || 'Registered';
                  return {
                    id: `reg-ev-${idx}`,
                    title: name,
                    subtitle: cat,
                    unlocked: true,
                    metal: idx % 2 === 0 ? 'crimson' : 'gold',
                    emblem: pickCoinEmblem(name, cat, false),
                    detailMeta: `Registered • ${cat}`,
                  };
                });

          const rarityToMetal = (rarity: string): CoinMetalTier => {
            switch (rarity.toLowerCase()) {
              case 'legendary':
                return 'crimson';
              case 'epic':
                return 'gold';
              case 'rare':
                return 'silver';
              default:
                return 'bronze';
            }
          };

          const stampSource = allStamps.length > 0 ? allStamps : experience.collected_stamps;
          const stampCoinItems: SubwayCoinItem[] = stampSource.map((stamp) => {
            const collected = experience.collected_stamps.find((c) => c.slug === stamp.slug);
            return {
              id: stamp.slug,
              title: stamp.title,
              subtitle: collected ? stamp.rarity.toUpperCase() : `Locked • ${stamp.rarity}`,
              unlocked: Boolean(collected),
              metal: collected ? rarityToMetal(stamp.rarity) : 'locked',
              emblem: pickCoinEmblem(stamp.title, stamp.icon_key, true),
              imageUrl: stamp.image_url,
              detailMeta: collected
                ? `Collected Stamp • ${stamp.rarity}`
                : `Locked Stamp • ${stamp.rarity}`,
              detailDescription: stamp.description,
            };
          });

          return (
          <div className="delegate-pass-layout">
            {/* Pixel Collector Delegate ID Pass */}
            <div className="collector-pass-wrap" data-testid="collector-pass-card">
              <div className="collector-pass-frame">
                <div className="collector-pass-inner">
                  <div className="collector-header-bar">
                    <div className="collector-brand-word">
                      kriti<span className="collector-brand-dot">.</span>
                    </div>
                    <div className="collector-header-dots" aria-hidden="true">
                      <span className="collector-dot-dark" />
                      <span className="collector-dot-dark" />
                      <span className="collector-dot-light" />
                    </div>
                  </div>

                  <div className="collector-art-box">
                    <img
                      src={`${import.meta.env.BASE_URL}cards/hero-${cardVariant}.webp`}
                      alt={`KRITI 2027 ${cardVariant === 'female' ? 'Female' : 'Male'} Delegate Card Artwork`}
                      className="collector-art-img"
                    />
                  </div>

                  <div className="collector-id-section">
                    <div className="collector-name-row">
                      <h1 className="collector-delegate-name">{experience.delegate.full_name}</h1>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <span className="collector-delegate-id">
                          {experience.delegate.kriti_delegate_id}
                        </span>
                        <span className="collector-art-score-pill" data-testid="collector-score-pill">
                          {experience.total_points} XP
                        </span>
                      </div>
                    </div>

                    <div className="collector-meta-grid">
                      <div>
                        <div className="collector-meta-label">COLLEGE</div>
                        <div className="collector-meta-val">{cardMeta.college}</div>
                      </div>
                      <div>
                        <div className="collector-meta-label">COURSE</div>
                        <div className="collector-meta-val">{cardMeta.course}</div>
                      </div>
                      <div>
                        <div className="collector-meta-label">CITY</div>
                        <div className="collector-meta-val">{cardMeta.city}</div>
                      </div>
                      <div>
                        <div className="collector-meta-label">CATEGORY</div>
                        <div className="collector-meta-val collector-meta-val-crimson">
                          {cardMeta.category}
                        </div>
                      </div>
                    </div>

                    <div className="collector-class-footer">
                      <span>&#10022;</span>
                      <span>DELEGATE CLASS</span>
                      <strong>ACTIVE</strong>
                    </div>
                  </div>
                </div>
                <span className="collector-bottom-gem" aria-hidden="true" />
              </div>

              {showAvatarModal && (
                <div
                  className="avatar-onboarding-backdrop"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Choose Delegate Character"
                  data-testid="avatar-onboarding-modal"
                >
                  <div className="avatar-onboarding-modal">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                      <div>
                        <span className="badge badge-crimson" style={{ fontSize: '0.64rem' }}>
                          DELEGATE LOOK
                        </span>
                        <h2 style={{ margin: '0.4rem 0 0.15rem', fontSize: '1.05rem', color: '#f7f1e3' }}>
                          Choose Your Character
                        </h2>
                        <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                          Used for your KRITI Collector Pass and your 3D campus navigator.
                        </p>
                      </div>
                      {!needsAvatarChoice && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: '0.2rem 0.45rem', fontSize: '0.72rem' }}
                          onClick={() => setAvatarPickerOpen(false)}
                          data-testid="avatar-modal-cancel-btn"
                        >
                          Cancel
                        </button>
                      )}
                    </div>

                    {avatarError && (
                      <div className="alert-banner alert-error" style={{ fontSize: '0.76rem' }}>
                        {avatarError}
                      </div>
                    )}

                    <div className="avatar-choice-grid">
                      <button
                        type="button"
                        disabled={avatarSaving}
                        className={`avatar-choice-card ${
                          experience.delegate.avatar_style === 'male' ? 'active' : ''
                        }`}
                        onClick={() => handleSelectAvatarStyle('male')}
                        data-testid="avatar-choice-male"
                      >
                        <img
                          src={`${import.meta.env.BASE_URL}cards/hero-male.webp`}
                          alt="Male Lab-Coat Collector"
                          className="avatar-choice-thumb"
                        />
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>Male</div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            Lab Coat &amp; Trousers
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        disabled={avatarSaving}
                        className={`avatar-choice-card ${
                          experience.delegate.avatar_style === 'female' ? 'active' : ''
                        }`}
                        onClick={() => handleSelectAvatarStyle('female')}
                        data-testid="avatar-choice-female"
                      >
                        <img
                          src={`${import.meta.env.BASE_URL}cards/hero-female.webp`}
                          alt="Female Lab-Coat Collector"
                          className="avatar-choice-thumb"
                        />
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>Female</div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            Lab Coat &amp; Skirt
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', padding: '0.78rem 1rem', fontSize: '0.92rem', marginTop: '1.1rem' }}
                onClick={() => setMapOpen(true)}
                data-testid="open-campus-map-btn"
              >
                <MapIcon size={18} />
                Open Campus Map (Nav &amp; Overview)
              </button>
            </div>

            {/* Segmented Cabinet: Events | Stamps & Claim | Leaderboard */}
            <div className="delegate-cabinet-col">
              <div className="delegate-seg-tabs" role="tablist" aria-label="Delegate Sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'events'}
                  className={`delegate-seg-tab ${activeTab === 'events' ? 'active' : ''}`}
                  onClick={() => setActiveTab('events')}
                  data-testid="delegate-tab-events"
                >
                  <Calendar size={14} />
                  <span>Events</span>
                  <span className="delegate-seg-count">
                    {experience.delegate.registered_events.length}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'stamps'}
                  className={`delegate-seg-tab ${activeTab === 'stamps' ? 'active' : ''}`}
                  onClick={() => setActiveTab('stamps')}
                  data-testid="delegate-tab-stamps"
                >
                  <Award size={14} />
                  <span>Stamps</span>
                  <span className="delegate-seg-count">
                    {experience.collected_stamps.length}/{Math.max(allStamps.length, experience.collected_stamps.length)}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'leaderboard'}
                  className={`delegate-seg-tab ${activeTab === 'leaderboard' ? 'active' : ''}`}
                  onClick={() => setActiveTab('leaderboard')}
                  data-testid="delegate-tab-leaderboard"
                >
                  <Trophy size={14} />
                  <span>Ranks</span>
                </button>
              </div>

              {activeTab === 'events' && (
                <div className="card" style={{ padding: '1rem' }} data-testid="delegate-panel-events">
                  <div className="cabinet-section-head">
                    <div className="cabinet-section-title">
                      <Calendar size={15} color="var(--accent-crimson)" />
                      <span>Events &amp; Registrations</span>
                    </div>
                    <span className="badge badge-cream" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                      {experience.delegate.registered_events.length} Registered
                    </span>
                  </div>

                  <SubwayCoinShelf
                    items={eventCoinItems}
                    emptyMessage="No events configured yet."
                    testIdPrefix="event-coin"
                  />
                </div>
              )}

              {activeTab === 'stamps' && (
                <div className="card" style={{ padding: '1rem' }} data-testid="delegate-panel-stamps">
                  <div className="cabinet-section-head">
                    <div className="cabinet-section-title">
                      <Award size={15} color="var(--accent-crimson)" />
                      <span>Stamps &amp; Collectibles</span>
                    </div>
                    <span className="badge badge-cream" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                      {experience.collected_stamps.length} / {Math.max(allStamps.length, experience.collected_stamps.length)}
                    </span>
                  </div>

                  <SubwayCoinShelf
                    items={stampCoinItems}
                    emptyMessage="No stamps configured yet."
                    testIdPrefix="stamp-coin"
                  />

                  <div style={{ marginTop: '1rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.85rem' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: '0.45rem' }}>
                      Enter Stamp Code
                    </div>
                    {stampCodeFeedback && (
                      <div
                        className={`alert-banner ${stampCodeFeedback.ok ? 'alert-ok' : 'alert-error'}`}
                        style={{ marginBottom: '0.55rem' }}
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
                    <div style={{ marginTop: '0.95rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.85rem' }}>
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
              )}

              {activeTab === 'leaderboard' && (
                <div className="card" style={{ padding: '1rem' }} data-testid="delegate-panel-leaderboard">
                  <div
                    className="cabinet-section-head"
                    style={{ flexWrap: 'wrap' }}
                  >
                    <div className="cabinet-section-title">
                      <Trophy size={15} color="var(--accent-crimson)" />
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
                    <div style={{ display: 'grid', gap: '0.45rem' }}>
                      {leaderboard.map((row) => {
                        const isSelf = row.kriti_delegate_id === experience.delegate.kriti_delegate_id;
                        return (
                          <div
                            key={row.kriti_delegate_id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '0.55rem 0.7rem',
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
              )}
            </div>
          </div>
          );
        })()}
      </main>
    </div>
  );
}
