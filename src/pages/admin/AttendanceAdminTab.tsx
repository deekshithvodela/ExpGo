import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { getSupabaseClient } from '../../services/supabaseClient';
import { downloadCsv, formatIstTimestamp } from '../../utils/qr';

interface RecordRow {
  id: string;
  recorded_date_ist: string;
  recorded_at: string;
  recorded_by_display_name: string;
  uniqueness_rule: string;
  delegate?: { full_name: string; kriti_delegate_id: string } | null;
}

export function AttendanceAdminTab() {
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [dateFilter, setDateFilter] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('attendance_records')
      .select('id, recorded_date_ist, recorded_at, recorded_by_display_name, uniqueness_rule, delegate:delegates(full_name, kriti_delegate_id)')
      .order('recorded_at', { ascending: false })
      .limit(200);
    if (dateFilter) {
      query = query.eq('recorded_date_ist', dateFilter);
    }
    const { data, error } = await query;
    if (error) {
      setLoadError(error.message);
      return;
    }
    setLoadError(null);
    setRecords((data ?? []) as unknown as RecordRow[]);
  }, [dateFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExport = () => {
    downloadCsv(
      'kriti-day-attendance.csv',
      ['Event Date (IST)', 'Delegate ID', 'Delegate Name', 'Checked In At (IST)', 'Staff'],
      records.map((r) => [
        r.recorded_date_ist,
        r.delegate?.kriti_delegate_id ?? '',
        r.delegate?.full_name ?? '',
        formatIstTimestamp(r.recorded_at),
        r.recorded_by_display_name,
      ])
    );
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }} data-testid="admin-attendance-tab">
      {loadError && <div className="alert-banner alert-error">{loadError}</div>}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
        <div>
          <strong>Day-Wise Attendance Log (Venue-Free)</strong>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Records one check-in per delegate per active festival day across any desk.
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <input
            className="input"
            type="date"
            style={{ width: 'auto' }}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          />
          <button type="button" className="btn" onClick={handleExport}>
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      <div className="card table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Day (IST)</th>
              <th>Timestamp (IST)</th>
              <th>Delegate</th>
              <th>Recorded By</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id}>
                <td className="mono">{r.recorded_date_ist}</td>
                <td>{formatIstTimestamp(r.recorded_at)}</td>
                <td>{r.delegate ? `${r.delegate.full_name} (${r.delegate.kriti_delegate_id})` : '—'}</td>
                <td>{r.recorded_by_display_name}</td>
              </tr>
            ))}
            {records.length === 0 && (
              <tr>
                <td colSpan={4} style={{ color: 'var(--text-muted)' }}>No attendance records yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
