import { useCallback, useEffect, useState } from 'react';
import { Award, Trophy } from 'lucide-react';
import { getSupabaseClient } from '../../services/supabaseClient';
import { adjustDelegateScore } from '../../services/platformApi';
import { sha256Upper } from '../../utils/qr';

export function GamificationAdminTab() {
  const [stamps, setStamps] = useState<Array<{ id: string; slug: string; title: string; rarity: string }>>([]);
  const [categories, setCategories] = useState<Array<{ id: string; slug: string; label: string }>>([]);
  const [activities, setActivities] = useState<Array<{ id: string; title: string; points: number; repeatability: string; issuance_mode: string; is_active: boolean }>>([]);
  const [achievements, setAchievements] = useState<Array<{ id: string; title: string; rule_type: string; bonus_points: number }>>([]);
  const [delegates, setDelegates] = useState<Array<{ id: string; kriti_delegate_id: string; full_name: string }>>([]);

  // Forms
  const [actTitle, setActTitle] = useState('');
  const [actCatId, setActCatId] = useState('');
  const [actStampId, setActStampId] = useState('');
  const [actPoints, setActPoints] = useState(20);
  const [actScoringMode, setActScoringMode] = useState<'points' | 'time_asc' | 'time_desc'>('points');
  const [actRepeat, setActRepeat] = useState<'once' | 'once_per_day' | 'unlimited'>('once');
  const [actMode, setActMode] = useState<'staff_scan' | 'clue_code'>('staff_scan');
  const [actClueSecret, setActClueSecret] = useState('');
  const [adjDelegateId, setAdjDelegateId] = useState('');
  const [adjPoints, setAdjPoints] = useState(10);
  const [adjReason, setAdjReason] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    const supabase = getSupabaseClient();
    const [
      { data: s, error: sErr },
      { data: c, error: cErr },
      { data: a, error: aErr },
      { data: ach, error: achErr },
      { data: dels, error: dErr },
    ] = await Promise.all([
      supabase.from('stamps').select('id, slug, title, rarity').order('title'),
      supabase.from('leaderboard_categories').select('id, slug, label').order('sort_order'),
      supabase.from('gamification_activities').select('id, title, points, repeatability, issuance_mode, is_active').order('title'),
      supabase.from('achievements').select('id, title, rule_type, bonus_points').order('title'),
      supabase.from('delegates').select('id, kriti_delegate_id, full_name').order('full_name').limit(200),
    ]);
    const firstErr = sErr || cErr || aErr || achErr || dErr;
    if (firstErr) {
      setMsg({ kind: 'error', text: firstErr.message });
      return;
    }
    setStamps((s ?? []) as typeof stamps);
    const cats = (c ?? []) as typeof categories;
    setCategories(cats);
    setActivities((a ?? []) as typeof activities);
    setAchievements((ach ?? []) as typeof achievements);
    const dList = (dels ?? []) as typeof delegates;
    setDelegates(dList);
    if (!actCatId && cats[0]) setActCatId(cats[0].id);
    if (!adjDelegateId && dList[0]) setAdjDelegateId(dList[0].id);
  }, [actCatId, adjDelegateId]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actTitle.trim() || !actCatId) return;
    setMsg(null);
    try {
      const clueHash = actMode === 'clue_code' && actClueSecret.trim() ? await sha256Upper(actClueSecret) : null;
      const { error } = await getSupabaseClient().from('gamification_activities').insert({
        title: actTitle.trim(),
        leaderboard_category_id: actCatId,
        stamp_id: actStampId || null,
        points: actPoints,
        scoring_mode: actScoringMode,
        repeatability: actRepeat,
        issuance_mode: actMode,
        clue_secret_hash: clueHash,
      });
      if (error) throw new Error(error.message);
      setActTitle(''); setActClueSecret('');
      setMsg({ kind: 'ok', text: 'Gamification activity created.' });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to create activity' });
    }
  };

  const handleAdjustScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjDelegateId || !actCatId || !adjReason.trim()) return;
    setMsg(null);
    try {
      await adjustDelegateScore(adjDelegateId, actCatId, adjPoints, adjReason);
      setAdjReason('');
      setMsg({ kind: 'ok', text: 'Audited score adjustment recorded.' });
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Score adjustment failed' });
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }} data-testid="admin-gamification-tab">
      {msg && (
        <div className={`alert-banner ${msg.kind === 'ok' ? 'alert-ok' : 'alert-error'}`}>
          {msg.text}
        </div>
      )}

      <div className="alert-banner" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
        <Award size={15} color="var(--accent-crimson)" />
        <span>Manage stamp slots, custom artwork, and claim codes in <strong>Events &amp; Stamps</strong>, then link them to timed stalls or clues below.</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1rem' }}>

        <form onSubmit={handleCreateActivity} className="card" style={{ display: 'grid', gap: '0.5rem', alignContent: 'start' }}>
          <strong>Create Gamification Activity</strong>
          <input className="input" placeholder="Activity Title" value={actTitle} onChange={(e) => setActTitle(e.target.value)} />
          <select className="select" value={actCatId} onChange={(e) => setActCatId(e.target.value)}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <select className="select" value={actStampId} onChange={(e) => setActStampId(e.target.value)}>
            <option value="">No stamp linked</option>
            {stamps.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <input className="input" type="number" min={0} value={actPoints} onChange={(e) => setActPoints(Number(e.target.value))} placeholder="Points" />
            <select className="select" value={actScoringMode} onChange={(e) => setActScoringMode(e.target.value as typeof actScoringMode)}>
              <option value="points">Points Mode</option>
              <option value="time_asc">Timed (Fastest Wins)</option>
              <option value="time_desc">Timed (Longest Wins)</option>
            </select>
          </div>
          <select className="select" value={actRepeat} onChange={(e) => setActRepeat(e.target.value as typeof actRepeat)}>
            <option value="once">Once</option>
            <option value="once_per_day">Once/Day</option>
            <option value="unlimited">Unlimited</option>
          </select>
          <select className="select" value={actMode} onChange={(e) => setActMode(e.target.value as typeof actMode)}>
            <option value="staff_scan">Staff QR Scan</option>
            <option value="clue_code">Hotspot Clue Code</option>
          </select>
          {actMode === 'clue_code' && (
            <input className="input mono" placeholder="Secret clue passcode" value={actClueSecret} onChange={(e) => setActClueSecret(e.target.value)} />
          )}
          <button type="submit" className="btn btn-emerald">Create Activity</button>
        </form>

        <form onSubmit={handleAdjustScore} className="card" style={{ display: 'grid', gap: '0.5rem', alignContent: 'start' }}>
          <strong><Trophy size={15} /> Audited Score Adjustment</strong>
          <select className="select" value={adjDelegateId} onChange={(e) => setAdjDelegateId(e.target.value)}>
            {delegates.map((d) => <option key={d.id} value={d.id}>{d.full_name} ({d.kriti_delegate_id})</option>)}
          </select>
          <input className="input" type="number" value={adjPoints} onChange={(e) => setAdjPoints(Number(e.target.value))} />
          <input className="input" placeholder="Audit reason (required)" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} required />
          <button type="submit" className="btn btn-primary">Record Score Adjustment</button>
        </form>
      </div>

      <div className="card table-wrap">
        <strong>Configured Activities ({activities.length}) • Achievements ({achievements.length})</strong>
        <table className="data-table" style={{ marginTop: '0.5rem' }}>
          <thead>
            <tr>
              <th>Title</th>
              <th>Points</th>
              <th>Repeatability</th>
              <th>Mode</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {activities.map((a) => (
              <tr key={a.id}>
                <td><strong>{a.title}</strong></td>
                <td>{a.points}</td>
                <td>{a.repeatability}</td>
                <td>{a.issuance_mode}</td>
                <td>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: '0.2rem 0.5rem', fontSize: '0.74rem' }}
                    onClick={async () => {
                      const { error } = await getSupabaseClient()
                        .from('gamification_activities')
                        .update({ is_active: !a.is_active })
                        .eq('id', a.id);
                      if (error) {
                        setMsg({ kind: 'error', text: error.message });
                        return;
                      }
                      loadData();
                    }}
                  >
                    {a.is_active ? 'Active' : 'Inactive'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

