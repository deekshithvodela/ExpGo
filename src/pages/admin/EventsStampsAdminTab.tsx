import { useCallback, useEffect, useState } from 'react';
import { Award, Calendar, Check, Copy, KeyRound, RefreshCw, Shuffle, Trash2, Upload } from 'lucide-react';
import {
  fetchStampSecretStatuses,
  rotateStampClaimCode,
  type StampSecretStatus,
} from '../../services/platformApi';
import { getSupabaseClient } from '../../services/supabaseClient';
import type { EventCatalogItem, StampItem } from '../../types/domain';
import { slugify } from '../../utils/qr';

const ALLOWED_IMG_TYPES = new Set(['image/png', 'image/webp', 'image/jpeg']);

function generateRandomStampCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(6);
  crypto.getRandomValues(buf);
  let body = '';
  for (let i = 0; i < buf.length; i++) body += chars[buf[i] % chars.length];
  return `KMC-${body}`;
}

export function EventsStampsAdminTab() {
  const [events, setEvents] = useState<EventCatalogItem[]>([]);
  const [stamps, setStamps] = useState<StampItem[]>([]);
  const [secretByStampId, setSecretByStampId] = useState<Record<string, StampSecretStatus>>({});
  const [codeDrafts, setCodeDrafts] = useState<Record<string, string>>({});
  const [copiedStampId, setCopiedStampId] = useState<string | null>(null);
  const [targetEventCount, setTargetEventCount] = useState(4);
  const [targetStampCount, setTargetStampCount] = useState(3);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    const supabase = getSupabaseClient();
    const [{ data: e, error: evtErr }, { data: s, error: stampErr }, secrets] = await Promise.all([
      supabase.from('events').select('*').order('sort_order', { ascending: true }),
      supabase.from('stamps').select('*').order('title', { ascending: true }),
      fetchStampSecretStatuses(),
    ]);
    if (evtErr || stampErr) {
      setMsg({ kind: 'error', text: evtErr?.message || stampErr?.message || 'Failed to load catalog.' });
      return;
    }
    const evtList = (e ?? []) as EventCatalogItem[];
    const stList = (s ?? []) as StampItem[];
    setEvents(evtList);
    setStamps(stList);
    const nextMap: Record<string, StampSecretStatus> = {};
    for (const sec of secrets) {
      nextMap[sec.stamp_id] = sec;
    }
    setSecretByStampId(nextMap);
    setTargetEventCount(evtList.filter((x) => x.is_active).length || evtList.length);
    setTargetStampCount(stList.filter((x) => x.is_active !== false).length || stList.length);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const applyEventCount = async () => {
    setBusy(true);
    setMsg(null);
    const supabase = getSupabaseClient();
    try {
      const n = Math.max(0, Math.min(100, targetEventCount));
      for (let i = 0; i < events.length; i++) {
        const shouldBeActive = i < n;
        if (events[i].is_active !== shouldBeActive) {
          const { error } = await supabase.from('events').update({ is_active: shouldBeActive }).eq('id', events[i].id);
          if (error) throw new Error(error.message);
        }
      }
      if (n > events.length) {
        const toCreate = [];
        for (let i = events.length + 1; i <= n; i++) {
          toCreate.push({
            slug: `${slugify(`event-slot-${i}`, 'event')}-${Date.now().toString(36)}`,
            title: `KRITI Event ${i}`,
            description: 'Configure event description in Admin',
            category: 'Scientific',
            venue: 'KMC Campus',
            schedule_time: 'TBD',
            image_url: null,
            sort_order: i,
            is_active: true,
          });
        }
        const { error } = await supabase.from('events').insert(toCreate);
        if (error) throw new Error(error.message);
      }
      setMsg({ kind: 'ok', text: `Configured ${n} active event slots.` });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to update event slots.' });
    } finally {
      setBusy(false);
    }
  };

  const applyStampCount = async () => {
    setBusy(true);
    setMsg(null);
    const supabase = getSupabaseClient();
    try {
      const n = Math.max(0, Math.min(100, targetStampCount));
      for (let i = 0; i < stamps.length; i++) {
        const shouldBeActive = i < n;
        if ((stamps[i].is_active ?? true) !== shouldBeActive) {
          const { error } = await supabase.from('stamps').update({ is_active: shouldBeActive }).eq('id', stamps[i].id);
          if (error) throw new Error(error.message);
        }
      }
      if (n > stamps.length) {
        const toCreate = [];
        for (let i = stamps.length + 1; i <= n; i++) {
          toCreate.push({
            slug: `${slugify(`stamp-slot-${i}`, 'stamp')}-${Date.now().toString(36)}`,
            title: `KRITI Stamp ${i}`,
            description: 'Collect at game stall or hotspot',
            icon_key: 'award',
            image_url: null,
            rarity: 'common',
            is_active: true,
          });
        }
        const { error } = await supabase.from('stamps').insert(toCreate);
        if (error) throw new Error(error.message);
      }
      setMsg({ kind: 'ok', text: `Configured ${n} active stamp slots.` });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to update stamp slots.' });
    } finally {
      setBusy(false);
    }
  };

  const uploadImage = async (
    kind: 'events' | 'stamps',
    id: string,
    file: File
  ) => {
    if (!ALLOWED_IMG_TYPES.has(file.type)) {
      setMsg({ kind: 'error', text: 'Only PNG, WEBP, or JPEG images are allowed.' });
      return;
    }
    const ext = file.name.split('.').pop() || 'png';
    const path = `${kind}/${id}-${Date.now()}.${ext}`;
    const supabase = getSupabaseClient();
    const { error } = await supabase.storage
      .from('event-stamp-images')
      .upload(path, file, { contentType: file.type, upsert: true });
    if (error) {
      setMsg({ kind: 'error', text: error.message });
      return;
    }
    const { data: pub } = supabase.storage.from('event-stamp-images').getPublicUrl(path);
    const { error: updateErr } = await supabase.from(kind).update({ image_url: pub.publicUrl }).eq('id', id);
    if (updateErr) {
      setMsg({ kind: 'error', text: updateErr.message });
      return;
    }
    setMsg({ kind: 'ok', text: `Uploaded custom image for ${kind.slice(0, -1)}.` });
    await loadData();
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }} data-testid="admin-events-stamps-tab">
      {msg && <div className={`alert-banner ${msg.kind === 'ok' ? 'alert-ok' : 'alert-error'}`}>{msg.text}</div>}

      {/* Configurable Counts */}
      <div className="plasma-split">
        <div className="card" style={{ display: 'grid', gap: '0.6rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
            <Calendar size={16} color="var(--accent-crimson)" />
            <span>Configure Number of Events</span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              className="input"
              type="number"
              min={0}
              max={100}
              value={targetEventCount}
              onChange={(e) => setTargetEventCount(Number(e.target.value))}
              data-testid="config-event-count-input"
            />
            <button type="button" className="btn btn-primary" disabled={busy} onClick={applyEventCount} data-testid="apply-event-count-btn">
              Apply Count
            </button>
          </div>
        </div>

        <div className="card" style={{ display: 'grid', gap: '0.6rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
            <Award size={16} color="var(--accent-crimson)" />
            <span>Configure Number of Stamps</span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              className="input"
              type="number"
              min={0}
              max={100}
              value={targetStampCount}
              onChange={(e) => setTargetStampCount(Number(e.target.value))}
              data-testid="config-stamp-count-input"
            />
            <button type="button" className="btn btn-primary" disabled={busy} onClick={applyStampCount} data-testid="apply-stamp-count-btn">
              Apply Count
            </button>
          </div>
        </div>
      </div>

      {/* Events Editor */}
      <div className="card" style={{ display: 'grid', gap: '0.7rem' }}>
        <strong>Events Catalog ({events.filter((e) => e.is_active).length} active)</strong>
        <div style={{ display: 'grid', gap: '0.65rem' }}>
          {events.map((ev) => (
            <div
              key={ev.id}
              className="card"
              style={{
                background: 'var(--bg-inset)',
                display: 'grid',
                gridTemplateColumns: '76px 1fr',
                gap: '0.75rem',
                opacity: ev.is_active ? 1 : 0.55,
              }}
            >
              <div style={{ display: 'grid', gap: '0.35rem', alignContent: 'start' }}>
                <img
                  src={ev.image_url || `${import.meta.env.BASE_URL}placeholders/event-placeholder.svg`}
                  alt={ev.title}
                  width={72}
                  height={72}
                  style={{ objectFit: 'contain', borderRadius: 4, border: '1px solid var(--border-subtle)' }}
                />
                <label className="btn btn-ghost" style={{ padding: '0.2rem 0.4rem', fontSize: '0.68rem', cursor: 'pointer' }}>
                  <Upload size={11} /> Image
                  <input
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadImage('events', ev.id, f);
                    }}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gap: '0.45rem' }}>
                <div className="plasma-responsive-row">
                  <input
                    className="input"
                    value={ev.title}
                    onChange={(e) =>
                      setEvents((prev) => prev.map((x) => (x.id === ev.id ? { ...x, title: e.target.value } : x)))
                    }
                    placeholder="Event Title"
                  />
                  <input
                    className="input"
                    value={ev.category}
                    onChange={(e) =>
                      setEvents((prev) => prev.map((x) => (x.id === ev.id ? { ...x, category: e.target.value } : x)))
                    }
                    placeholder="Category"
                  />
                  <input
                    className="input"
                    value={ev.venue}
                    onChange={(e) =>
                      setEvents((prev) => prev.map((x) => (x.id === ev.id ? { ...x, venue: e.target.value } : x)))
                    }
                    placeholder="Venue"
                  />
                </div>
                <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                  <input
                    className="input"
                    value={ev.description}
                    onChange={(e) =>
                      setEvents((prev) => prev.map((x) => (x.id === ev.id ? { ...x, description: e.target.value } : x)))
                    }
                    placeholder="Event Description"
                  />
                  <input
                    className="input"
                    style={{ maxWidth: 160 }}
                    value={ev.schedule_time}
                    onChange={(e) =>
                      setEvents((prev) => prev.map((x) => (x.id === ev.id ? { ...x, schedule_time: e.target.value } : x)))
                    }
                    placeholder="Schedule"
                  />
                  <button
                    type="button"
                    className="btn btn-emerald"
                    onClick={async () => {
                      const { error } = await getSupabaseClient().from('events').update(ev).eq('id', ev.id);
                      if (error) {
                        setMsg({ kind: 'error', text: error.message });
                        return;
                      }
                      setMsg({ kind: 'ok', text: `Saved "${ev.title}".` });
                    }}
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Stamps Editor */}
      <div className="card" style={{ display: 'grid', gap: '0.7rem' }}>
        <strong>Stamps Catalog ({stamps.filter((s) => s.is_active !== false).length} active)</strong>
        <div style={{ display: 'grid', gap: '0.65rem' }}>
          {stamps.map((st) => (
            <div
              key={st.id ?? st.slug}
              className="card"
              style={{
                background: 'var(--bg-inset)',
                display: 'grid',
                gridTemplateColumns: '76px 1fr',
                gap: '0.75rem',
                opacity: st.is_active === false ? 0.55 : 1,
              }}
            >
              <div style={{ display: 'grid', gap: '0.35rem', alignContent: 'start' }}>
                <img
                  src={st.image_url || `${import.meta.env.BASE_URL}placeholders/stamp-placeholder.svg`}
                  alt={st.title}
                  width={72}
                  height={72}
                  style={{ objectFit: 'contain', borderRadius: '50%', border: '1px solid var(--border-subtle)' }}
                />
                <label className="btn btn-ghost" style={{ padding: '0.2rem 0.4rem', fontSize: '0.68rem', cursor: 'pointer' }}>
                  <Upload size={11} /> Image
                  <input
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f && st.id) uploadImage('stamps', st.id, f);
                    }}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gap: '0.45rem' }}>
                <div className="plasma-responsive-row">
                  <input
                    className="input"
                    value={st.title}
                    onChange={(e) =>
                      setStamps((prev) => prev.map((x) => (x.id === st.id ? { ...x, title: e.target.value } : x)))
                    }
                    placeholder="Stamp Title"
                  />
                  <select
                    className="select"
                    value={st.rarity}
                    onChange={(e) =>
                      setStamps((prev) =>
                        prev.map((x) =>
                          x.id === st.id ? { ...x, rarity: e.target.value as StampItem['rarity'] } : x
                        )
                      )
                    }
                  >
                    <option value="common">Common</option>
                    <option value="rare">Rare</option>
                    <option value="epic">Epic</option>
                    <option value="legendary">Legendary</option>
                  </select>
                </div>
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <input
                    className="input"
                    value={st.description}
                    onChange={(e) =>
                      setStamps((prev) => prev.map((x) => (x.id === st.id ? { ...x, description: e.target.value } : x)))
                    }
                    placeholder="Stamp Description"
                  />
                  <button
                    type="button"
                    className="btn btn-emerald"
                    onClick={async () => {
                      if (!st.id) return;
                      const { error } = await getSupabaseClient()
                        .from('stamps')
                        .update({ title: st.title, description: st.description, rarity: st.rarity })
                        .eq('id', st.id);
                      if (error) {
                        setMsg({ kind: 'error', text: error.message });
                        return;
                      }
                      setMsg({ kind: 'ok', text: `Saved stamp "${st.title}".` });
                    }}
                  >
                    Save
                  </button>
                </div>

                {st.id && (() => {
                  const sid = st.id;
                  const activeSecret = secretByStampId[sid];
                  const visibleCode = activeSecret?.claim_code_plain?.trim() || '';
                  const draft = codeDrafts[sid] ?? '';
                  return (
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '0.4rem',
                        alignItems: 'center',
                        padding: '0.45rem 0.55rem',
                        borderRadius: '4px',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                      }}
                      data-testid={`stamp-code-controls-${sid}`}
                    >
                      <span
                        className={`badge ${activeSecret ? 'badge-emerald' : 'badge-cream'}`}
                        style={{ fontSize: '0.68rem' }}
                        data-testid={`stamp-code-status-${sid}`}
                      >
                        <KeyRound size={11} />
                        {activeSecret
                          ? visibleCode
                            ? (
                              <>
                                Code Active:{' '}
                                <strong className="mono" style={{ fontSize: '0.74rem', letterSpacing: '0.03em' }}>
                                  {visibleCode}
                                </strong>
                              </>
                            )
                            : `Code Active (${activeSecret.code_hint} — rotate once to show)`
                          : 'No Code Set'}
                      </span>
                      {visibleCode && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: '0.26rem 0.48rem', fontSize: '0.7rem' }}
                          onClick={async () => {
                            try {
                              await navigator.clipboard?.writeText(visibleCode);
                              setCopiedStampId(sid);
                              window.setTimeout(() => {
                                setCopiedStampId((curr) => (curr === sid ? null : curr));
                              }, 1800);
                            } catch {
                              setMsg({ kind: 'ok', text: `Active code for "${st.title}": ${visibleCode}` });
                            }
                          }}
                          data-testid={`stamp-code-copy-${sid}`}
                        >
                          {copiedStampId === sid ? <Check size={12} color="var(--accent-emerald)" /> : <Copy size={12} />}
                          {copiedStampId === sid ? 'Copied' : 'Copy'}
                        </button>
                      )}
                      <input
                        className="input mono"
                        style={{ flex: '1 1 150px', fontSize: '0.78rem', padding: '0.35rem 0.55rem' }}
                        placeholder="Set / rotate claim code (e.g., KMC-8F3K)"
                        value={draft}
                        onChange={(e) =>
                          setCodeDrafts((prev) => ({ ...prev, [sid]: e.target.value.toUpperCase() }))
                        }
                        data-testid={`stamp-code-input-${sid}`}
                      />
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: '0.32rem 0.55rem', fontSize: '0.74rem' }}
                        onClick={() =>
                          setCodeDrafts((prev) => ({ ...prev, [sid]: generateRandomStampCode() }))
                        }
                        data-testid={`stamp-code-random-${sid}`}
                      >
                        <Shuffle size={12} /> Random
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '0.32rem 0.65rem', fontSize: '0.74rem' }}
                        disabled={busy || !draft.trim()}
                        onClick={async () => {
                          setBusy(true);
                          setMsg(null);
                          try {
                            const res = await rotateStampClaimCode(sid, draft);
                            if (res.ok) {
                              const savedCode = res.claim_code_plain || draft.trim().toUpperCase();
                              setCodeDrafts((prev) => ({ ...prev, [sid]: '' }));
                              setMsg({
                                kind: 'ok',
                                text: `Updated claim code for "${st.title}" (${savedCode}). Old leaked code invalidated.`,
                              });
                              await loadData();
                            } else {
                              setMsg({ kind: 'error', text: res.message || 'Failed to update stamp code.' });
                            }
                          } catch (err) {
                            setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Code rotation failed' });
                          } finally {
                            setBusy(false);
                          }
                        }}
                        data-testid={`stamp-code-save-${sid}`}
                      >
                        <RefreshCw size={12} /> {activeSecret ? 'Rotate Code' : 'Save Code'}
                      </button>
                      {activeSecret && (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: '0.32rem 0.55rem', fontSize: '0.74rem' }}
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            setMsg(null);
                            try {
                              const res = await rotateStampClaimCode(sid, '');
                              if (res.ok) {
                                setMsg({ kind: 'ok', text: `Revoked claim code for "${st.title}".` });
                                await loadData();
                              } else {
                                setMsg({ kind: 'error', text: res.message || 'Failed to revoke code.' });
                              }
                            } catch (err) {
                              setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Code revocation failed' });
                            } finally {
                              setBusy(false);
                            }
                          }}
                          data-testid={`stamp-code-clear-${sid}`}
                        >
                          <Trash2 size={12} /> Clear
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

