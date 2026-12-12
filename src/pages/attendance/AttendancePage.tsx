import { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';
import { StaffShell } from '../../components/StaffShell';
import { QrScannerPanel } from '../../components/QrScannerPanel';
import { recordDayAttendance } from '../../services/platformApi';
import { getSupabaseClient } from '../../services/supabaseClient';
import { formatIstDate, formatIstTimestamp } from '../../utils/qr';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

interface EventDayOption {
  id: string;
  event_date: string;
  label: string;
  is_active: boolean;
}

export function AttendancePage() {
  const online = useOnlineStatus();
  const [days, setDays] = useState<EventDayOption[]>([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    getSupabaseClient()
      .from('event_days')
      .select('*')
      .eq('is_active', true)
      .order('event_date')
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setResult({ ok: false, text: error.message });
          return;
        }
        const list = (data ?? []) as EventDayOption[];
        setDays(list);
        if (list.length > 0) setSelectedDate(list[0].event_date);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleScan = async (token: string) => {
    if (!selectedDate) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await recordDayAttendance(token, selectedDate);
      if (res.ok) {
        setResult({
          ok: true,
          text: `Checked In: ${res.delegate_name} (${res.kriti_delegate_id}) • ${res.day_label} at ${formatIstTimestamp(res.recorded_at)}`,
        });
      } else {
        setResult({ ok: false, text: res.message || res.code });
      }
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : 'Attendance failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <StaffShell title="Day-Wise Attendance Check-In">
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: '0.9rem' }} data-testid="attendance-page">
        <div className="card-elevated">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.45rem', fontWeight: 700 }}>
            <Calendar size={17} color="var(--accent-crimson)" />
            <span>Select Festival Day (No Venue Restriction)</span>
          </div>
          <p style={{ margin: '0 0 0.65rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Day-wise check-in works across any campus desk without venue locks.
          </p>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            {days.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`btn ${selectedDate === d.event_date ? 'btn-primary' : ''}`}
                style={{ flex: '1 1 150px' }}
                onClick={() => setSelectedDate(d.event_date)}
                data-testid={`attendance-day-${d.event_date}`}
              >
                {d.label} ({formatIstDate(d.event_date)})
              </button>
            ))}
          </div>
        </div>

        <QrScannerPanel
          label="Scan Delegate QR for Day Attendance"
          onScanToken={handleScan}
          disabled={!online || !selectedDate || busy}
        />

        {result && (
          <div className={`alert-banner ${result.ok ? 'alert-ok' : 'alert-error'}`} data-testid="attendance-result-banner">
            {result.text}
          </div>
        )}
      </div>
    </StaffShell>
  );
}
