import { useEffect, useRef, useState } from 'react';
import { Award, Play, RotateCcw, Square, Timer } from 'lucide-react';
import { StaffShell } from '../../components/StaffShell';
import { QrScannerPanel } from '../../components/QrScannerPanel';
import { awardGamificationActivity } from '../../services/platformApi';
import { getSupabaseClient } from '../../services/supabaseClient';
import { formatDurationMs } from '../../utils/qr';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

interface GamificationActivityOption {
  id: string;
  title: string;
  points: number;
  scoring_mode: 'points' | 'time_asc' | 'time_desc';
  repeatability: string;
  activity_type: string;
}

export function GamificationDeskPage() {
  const online = useOnlineStatus();
  const [activities, setActivities] = useState<GamificationActivityOption[]>([]);
  const [selectedActivityId, setSelectedActivityId] = useState('');
  const [pointsOverride, setPointsOverride] = useState<string>('');
  const [secondsInput, setSecondsInput] = useState<string>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  // Built-in Stopwatch for timed events
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startRef = useRef<number>(0);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - startRef.current);
    }, 50);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    let active = true;
    getSupabaseClient()
      .from('gamification_activities')
      .select('id, title, points, scoring_mode, repeatability, activity_type')
      .eq('is_active', true)
      .eq('issuance_mode', 'staff_scan')
      .order('title')
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setResult({ ok: false, text: error.message });
          return;
        }
        const list = (data ?? []) as GamificationActivityOption[];
        setActivities(list);
        if (list.length > 0) {
          setSelectedActivityId(list[0].id);
          setPointsOverride(String(list[0].points));
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedAct = activities.find((a) => a.id === selectedActivityId) ?? null;
  const isTimed = selectedAct?.scoring_mode === 'time_asc' || selectedAct?.scoring_mode === 'time_desc';

  const handleSelectActivity = (id: string) => {
    setSelectedActivityId(id);
    const found = activities.find((a) => a.id === id);
    if (found) setPointsOverride(String(found.points));
  };

  const handleScan = async (token: string) => {
    if (!selectedActivityId || !selectedAct) return;
    setResult(null);

    let durationMs: number | null = null;
    if (isTimed) {
      if (secondsInput.trim() !== '') {
        const sec = Number(secondsInput);
        if (!Number.isFinite(sec) || sec <= 0) {
          setResult({ ok: false, text: 'Enter a valid positive duration in seconds (e.g., 42.35).' });
          return;
        }
        durationMs = Math.round(sec * 1000);
      } else {
        if (elapsedMs <= 0) {
          setResult({ ok: false, text: 'Record a stopwatch time or enter seconds before scanning.' });
          return;
        }
        durationMs = elapsedMs;
      }
    }

    setBusy(true);
    try {
      const parsedPts = pointsOverride.trim() !== '' ? Number(pointsOverride) : selectedAct.points;
      const safePts = Number.isFinite(parsedPts) && parsedPts >= 0 ? parsedPts : selectedAct.points;

      const res = await awardGamificationActivity(
        token,
        selectedActivityId,
        note,
        safePts,
        durationMs
      );
      if (res.ok) {
        const timePart = res.duration_ms ? ` • Time: ${formatDurationMs(res.duration_ms)}` : '';
        const unlocked =
          res.unlocked_achievements && res.unlocked_achievements.length > 0
            ? ` • Unlocked: ${res.unlocked_achievements.join(', ')}`
            : '';
        setResult({
          ok: true,
          text: `Recorded for ${res.delegate_name} (${res.kriti_delegate_id}): +${res.points_awarded} XP${timePart}${unlocked}`,
        });
      } else {
        setResult({ ok: false, text: res.message || res.code });
      }
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : 'Award failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <StaffShell title="Gamification & Event Scoring Desk">
      <div className="plasma-split" data-testid="gamification-desk-page">
        <div style={{ display: 'grid', gap: '0.8rem', minWidth: 0 }}>
          <div className="card" style={{ display: 'grid', gap: '0.65rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
              <Award size={17} color="var(--accent-crimson)" />
              <span>1. Select Event &amp; Record Score / Time</span>
            </div>

            <select
              className="select"
              value={selectedActivityId}
              onChange={(e) => handleSelectActivity(e.target.value)}
              data-testid="gamification-activity-select"
            >
              {activities.length === 0 && <option value="">No staff-scan activities configured</option>}
              {activities.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({a.scoring_mode === 'points' ? `${a.points} XP` : `Timed • ${a.scoring_mode}`})
                </option>
              ))}
            </select>

            <div style={{ display: 'grid', gridTemplateColumns: isTimed ? '1fr 1fr' : '1fr', gap: '0.5rem' }}>
              <label style={{ fontSize: '0.78rem' }}>
                Points to Award
                <input
                  className="input mono"
                  type="number"
                  min={0}
                  value={pointsOverride}
                  onChange={(e) => setPointsOverride(e.target.value)}
                  data-testid="gamification-points-input"
                />
              </label>

              {isTimed && (
                <label style={{ fontSize: '0.78rem' }}>
                  Time Record (seconds)
                  <input
                    className="input mono"
                    type="number"
                    step="0.01"
                    min={0.01}
                    placeholder="e.g., 42.35"
                    value={secondsInput}
                    onChange={(e) => setSecondsInput(e.target.value)}
                    data-testid="gamification-seconds-input"
                  />
                </label>
              )}
            </div>

            {isTimed && (
              <div className="card" style={{ background: 'var(--bg-inset)', display: 'grid', gap: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Timer size={14} /> Built-in Event Stopwatch
                  </span>
                  <strong className="mono" style={{ fontSize: '1.25rem' }}>{formatDurationMs(elapsedMs)}</strong>
                </div>
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <button
                    type="button"
                    className={`btn ${running ? 'btn-primary' : 'btn-emerald'}`}
                    style={{ flex: 1 }}
                    onClick={() => {
                      if (running) {
                        setRunning(false);
                        setSecondsInput((elapsedMs / 1000).toFixed(2));
                      } else {
                        startRef.current = Date.now() - elapsedMs;
                        setRunning(true);
                      }
                    }}
                  >
                    {running ? <Square size={14} /> : <Play size={14} />}
                    {running ? 'Stop & Fill' : 'Start'}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setRunning(false);
                      setElapsedMs(0);
                      setSecondsInput('');
                    }}
                  >
                    <RotateCcw size={14} />
                  </button>
                </div>
              </div>
            )}

            <input
              className="input"
              placeholder="Optional note (e.g., Winner Round 1)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gap: '0.8rem', minWidth: 0 }}>
          <QrScannerPanel
            label="2. Scan Delegate QR to Save Result"
            onScanToken={handleScan}
            disabled={!online || !selectedActivityId || busy}
          />

          {result && (
            <div className={`alert-banner ${result.ok ? 'alert-ok' : 'alert-error'}`} data-testid="gamification-result-banner">
              {result.text}
            </div>
          )}
        </div>
      </div>
    </StaffShell>
  );
}
