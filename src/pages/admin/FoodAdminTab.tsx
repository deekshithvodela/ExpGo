import { useCallback, useEffect, useState } from 'react';
import { Download, Plus, RotateCcw } from 'lucide-react';
import { getSupabaseClient } from '../../services/supabaseClient';
import { correctFoodRedemption } from '../../services/platformApi';
import { downloadCsv, formatIstTimestamp, slugify } from '../../utils/qr';

interface EventDayRow { id: string; event_date: string; label: string; is_active: boolean; }
interface MealRow { id: string; slug: string; label: string; sort_order: number; is_active: boolean; }
interface CounterRow { id: string; name: string; location_label: string; is_active: boolean; }
interface RedemptionRow {
  id: string;
  event_date: string;
  status: string;
  counter_name: string;
  redeemed_at: string;
  redeemed_by_display_name: string;
  void_reason: string | null;
  delegate?: { kriti_delegate_id: string; full_name: string } | null;
  meal?: { label: string } | null;
}

export function FoodAdminTab() {
  const [days, setDays] = useState<EventDayRow[]>([]);
  const [meals, setMeals] = useState<MealRow[]>([]);
  const [counters, setCounters] = useState<CounterRow[]>([]);
  const [redemptions, setRedemptions] = useState<RedemptionRow[]>([]);
  const [newDayDate, setNewDayDate] = useState('');
  const [newDayLabel, setNewDayLabel] = useState('');
  const [newMealLabel, setNewMealLabel] = useState('');
  const [newCounterName, setNewCounterName] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    const supabase = getSupabaseClient();
    const [
      { data: d, error: dErr },
      { data: m, error: mErr },
      { data: c, error: cErr },
      { data: r, error: rErr },
    ] = await Promise.all([
      supabase.from('event_days').select('*').order('event_date'),
      supabase.from('meal_categories').select('*').order('sort_order'),
      supabase.from('food_counters').select('*').order('name'),
      supabase
        .from('food_redemptions')
        .select('id, event_date, status, counter_name, redeemed_at, redeemed_by_display_name, void_reason, delegate:delegates(kriti_delegate_id, full_name), meal:meal_categories(label)')
        .order('redeemed_at', { ascending: false })
        .limit(100),
    ]);
    const firstErr = dErr || mErr || cErr || rErr;
    if (firstErr) {
      setMsg({ kind: 'error', text: firstErr.message });
      return;
    }
    setDays((d ?? []) as EventDayRow[]);
    setMeals((m ?? []) as MealRow[]);
    setCounters((c ?? []) as CounterRow[]);
    setRedemptions((r ?? []) as unknown as RedemptionRow[]);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const addEventDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDayDate || !newDayLabel.trim()) return;
    setMsg(null);
    const { error } = await getSupabaseClient()
      .from('event_days')
      .insert({ event_date: newDayDate, label: newDayLabel.trim(), is_active: true });
    if (error) {
      setMsg({ kind: 'error', text: error.message });
      return;
    }
    setNewDayDate(''); setNewDayLabel('');
    setMsg({ kind: 'ok', text: 'Added festival event day.' });
    await loadData();
  };

  const addMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMealLabel.trim()) return;
    setMsg(null);
    const slug = slugify(newMealLabel, 'meal');
    const { error } = await getSupabaseClient()
      .from('meal_categories')
      .insert({ slug, label: newMealLabel.trim(), sort_order: meals.length + 1 });
    if (error) {
      setMsg({ kind: 'error', text: error.message });
      return;
    }
    setNewMealLabel('');
    setMsg({ kind: 'ok', text: 'Added meal category.' });
    await loadData();
  };

  const addCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCounterName.trim()) return;
    setMsg(null);
    const { error } = await getSupabaseClient()
      .from('food_counters')
      .insert({ name: newCounterName.trim() });
    if (error) {
      setMsg({ kind: 'error', text: error.message });
      return;
    }
    setNewCounterName('');
    setMsg({ kind: 'ok', text: 'Added serving counter.' });
    await loadData();
  };

  const handleVoid = async (id: string) => {
    const reason = window.prompt('Enter audit reason for correcting/voiding this redemption:');
    if (!reason || !reason.trim()) return;
    setMsg(null);
    try {
      const res = await correctFoodRedemption(id, reason.trim());
      if (!res.ok) {
        setMsg({ kind: 'error', text: res.message || 'Failed to void redemption.' });
        return;
      }
      setMsg({ kind: 'ok', text: 'Redemption voided and audited.' });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof Error ? err.message : 'Void correction failed' });
    }
  };

  const handleExport = () => {
    downloadCsv(
      'kriti-food-redemptions.csv',
      ['Event Date', 'Meal', 'Delegate ID', 'Delegate Name', 'Counter', 'Status', 'Timestamp (IST)', 'Redeemed By Display Name', 'Void Reason'],
      redemptions.map((r) => [
        r.event_date,
        r.meal?.label ?? '',
        r.delegate?.kriti_delegate_id ?? '',
        r.delegate?.full_name ?? '',
        r.counter_name,
        r.status,
        formatIstTimestamp(r.redeemed_at),
        r.redeemed_by_display_name,
        r.void_reason ?? '',
      ])
    );
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }} data-testid="admin-food-tab">
      {msg && (
        <div className={`alert-banner ${msg.kind === 'ok' ? 'alert-ok' : 'alert-error'}`}>
          {msg.text}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '1rem' }}>
        <div className="card">
          <strong>Event Days</strong>
          <form onSubmit={addEventDay} style={{ display: 'grid', gap: '0.45rem', margin: '0.6rem 0' }}>
            <input className="input" type="date" value={newDayDate} onChange={(e) => setNewDayDate(e.target.value)} />
            <input className="input" placeholder="Day Label" value={newDayLabel} onChange={(e) => setNewDayLabel(e.target.value)} />
            <button type="submit" className="btn btn-primary"><Plus size={14} /> Add Event Day</button>
          </form>
          {days.map((d) => (
            <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.35rem 0', fontSize: '0.84rem' }}>
              <span>{d.event_date} — {d.label}</span>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0.2rem 0.5rem', fontSize: '0.72rem' }}
                onClick={async () => {
                  const { error } = await getSupabaseClient().from('event_days').update({ is_active: !d.is_active }).eq('id', d.id);
                  if (error) {
                    setMsg({ kind: 'error', text: error.message });
                    return;
                  }
                  loadData();
                }}
              >
                {d.is_active ? 'Active' : 'Inactive'}
              </button>
            </div>
          ))}
        </div>

        <div className="card">
          <strong>Meal Categories</strong>
          <form onSubmit={addMeal} style={{ display: 'flex', gap: '0.45rem', margin: '0.6rem 0' }}>
            <input className="input" placeholder="e.g., Dinner" value={newMealLabel} onChange={(e) => setNewMealLabel(e.target.value)} />
            <button type="submit" className="btn btn-primary"><Plus size={14} /></button>
          </form>
          {meals.map((m) => (
            <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.35rem 0', fontSize: '0.84rem' }}>
              <span>{m.label}</span>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0.2rem 0.5rem', fontSize: '0.72rem' }}
                onClick={async () => {
                  const { error } = await getSupabaseClient().from('meal_categories').update({ is_active: !m.is_active }).eq('id', m.id);
                  if (error) {
                    setMsg({ kind: 'error', text: error.message });
                    return;
                  }
                  loadData();
                }}
              >
                {m.is_active ? 'Active' : 'Inactive'}
              </button>
            </div>
          ))}
        </div>

        <div className="card">
          <strong>Serving Counters</strong>
          <form onSubmit={addCounter} style={{ display: 'flex', gap: '0.45rem', margin: '0.6rem 0' }}>
            <input className="input" placeholder="Counter Name" value={newCounterName} onChange={(e) => setNewCounterName(e.target.value)} />
            <button type="submit" className="btn btn-primary"><Plus size={14} /></button>
          </form>
          {counters.map((c) => (
            <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.35rem 0', fontSize: '0.84rem' }}>
              <span>{c.name}</span>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0.2rem 0.5rem', fontSize: '0.72rem' }}
                onClick={async () => {
                  const { error } = await getSupabaseClient().from('food_counters').update({ is_active: !c.is_active }).eq('id', c.id);
                  if (error) {
                    setMsg({ kind: 'error', text: error.message });
                    return;
                  }
                  loadData();
                }}
              >
                {c.is_active ? 'Active' : 'Inactive'}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="card table-wrap">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
          <strong>Food Redemption Monitor ({redemptions.length})</strong>
          <button type="button" className="btn btn-ghost" onClick={handleExport}>
            <Download size={15} /> Export CSV
          </button>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Meal</th>
              <th>Delegate</th>
              <th>Counter</th>
              <th>Timestamp (IST)</th>
              <th>Staff Account</th>
              <th>Status</th>
              <th>Correction</th>
            </tr>
          </thead>
          <tbody>
            {redemptions.map((r) => (
              <tr key={r.id}>
                <td>{r.event_date}</td>
                <td>{r.meal?.label}</td>
                <td>{r.delegate ? `${r.delegate.full_name} (${r.delegate.kriti_delegate_id})` : '—'}</td>
                <td>{r.counter_name}</td>
                <td>{formatIstTimestamp(r.redeemed_at)}</td>
                <td>{r.redeemed_by_display_name}</td>
                <td><span className={`badge ${r.status === 'redeemed' ? 'badge-emerald' : 'badge-crimson'}`}>{r.status}</span></td>
                <td>
                  {r.status === 'redeemed' ? (
                    <button type="button" className="btn btn-ghost" style={{ padding: '0.2rem 0.5rem', fontSize: '0.74rem' }} onClick={() => handleVoid(r.id)}>
                      <RotateCcw size={12} /> Void
                    </button>
                  ) : (
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{r.void_reason}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

