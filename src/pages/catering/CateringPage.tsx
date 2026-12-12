import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Utensils } from 'lucide-react';
import { StaffShell } from '../../components/StaffShell';
import { QrScannerPanel } from '../../components/QrScannerPanel';
import {
  checkFoodEntitlement,
  getCateringContext,
  redeemFoodEntitlement,
} from '../../services/platformApi';
import type { CateringContext, FoodCheckResult } from '../../types/domain';
import { formatIstDate, formatIstTimestamp } from '../../utils/qr';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

const MEAL_STORAGE_KEY = 'kriti_catering_selected_meal_id';
const COUNTER_STORAGE_KEY = 'kriti_catering_selected_counter_id';

export function CateringPage() {
  const location = useLocation();
  const online = useOnlineStatus();
  const [context, setContext] = useState<CateringContext | null>(null);
  const [selectedMealId, setSelectedMealId] = useState<string>(
    () => localStorage.getItem(MEAL_STORAGE_KEY) ?? ''
  );
  const [selectedCounterId, setSelectedCounterId] = useState<string>(
    () => localStorage.getItem(COUNTER_STORAGE_KEY) ?? ''
  );
  const [scannedToken, setScannedToken] = useState('');
  const [checkResult, setCheckResult] = useState<FoodCheckResult | null>(null);
  const [loadingContext, setLoadingContext] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingRequestIdRef = useRef<string | null>(null);

  const loadContext = useCallback(async () => {
    setLoadingContext(true);
    setError(null);
    try {
      const ctx = await getCateringContext();
      setContext(ctx);
      if (ctx.meals.length > 0) {
        const stored = localStorage.getItem(MEAL_STORAGE_KEY);
        const valid = ctx.meals.find((m) => m.id === stored) ?? ctx.meals[0];
        setSelectedMealId(valid.id);
        localStorage.setItem(MEAL_STORAGE_KEY, valid.id);
      }
      if (ctx.counters.length > 0) {
        const storedCounter = localStorage.getItem(COUNTER_STORAGE_KEY);
        const validCounter = ctx.counters.find((c) => c.id === storedCounter) ?? ctx.counters[0];
        setSelectedCounterId(validCounter.id);
        localStorage.setItem(COUNTER_STORAGE_KEY, validCounter.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load catering context');
    } finally {
      setLoadingContext(false);
    }
  }, []);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  const handleSelectMeal = (mealId: string) => {
    setSelectedMealId(mealId);
    localStorage.setItem(MEAL_STORAGE_KEY, mealId);
    if (scannedToken) {
      runCheck(scannedToken, mealId);
    }
  };

  const handleSelectCounter = (counterId: string) => {
    setSelectedCounterId(counterId);
    localStorage.setItem(COUNTER_STORAGE_KEY, counterId);
  };

  const runCheck = useCallback(
    async (token: string, mealIdOverride?: string) => {
      const mealId = mealIdOverride ?? selectedMealId;
      if (!mealId) return;
      if (!navigator.onLine) {
        setError('Offline: Food entitlement checks require live server connectivity.');
        return;
      }
      setScannedToken(token);
      pendingRequestIdRef.current = null;
      setVerifying(true);
      setError(null);
      try {
        const res = await checkFoodEntitlement(token, mealId);
        setCheckResult(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Entitlement check failed');
      } finally {
        setVerifying(false);
      }
    },
    [selectedMealId]
  );

  useEffect(() => {
    const state = location.state as { prefillToken?: string } | null;
    if (state?.prefillToken && selectedMealId) {
      runCheck(state.prefillToken, selectedMealId);
    }
  }, [location.state, selectedMealId, runCheck]);

  const handleRedeem = async () => {
    if (!scannedToken || !selectedMealId) return;
    if (!navigator.onLine) {
      setError('Offline food redemption is disabled. Reconnect to serve.');
      return;
    }

    const requestId = pendingRequestIdRef.current ?? crypto.randomUUID();
    pendingRequestIdRef.current = requestId;

    setRedeeming(true);
    setError(null);
    try {
      const res = await redeemFoodEntitlement(
        scannedToken,
        selectedMealId,
        selectedCounterId || null,
        requestId
      );
      setCheckResult(res);
      pendingRequestIdRef.current = null;
    } catch (err) {
      // Network uncertainty handling: immediately re-verify authoritative server state
      setError(
        `Uncertain network response (${
          err instanceof Error ? err.message : 'network error'
        }). Verifying live server status...`
      );
      try {
        const recheck = await checkFoodEntitlement(scannedToken, selectedMealId);
        setCheckResult(recheck);
      } catch {
        // Keep pendingRequestIdRef so a safe idempotent retry can reuse the exact requestId
      }
    } finally {
      setRedeeming(false);
    }
  };

  return (
    <StaffShell title="Catering & Food Redemption">
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: '0.9rem' }} data-testid="catering-page">
        {/* Server Asia/Kolkata Date & Persistent Meal Selector */}
        <div className="card-elevated">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Server Event Date (Asia/Kolkata)
              </div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem' }} data-testid="catering-ist-date">
                {loadingContext ? 'Resolving...' : formatIstDate(context?.event_date)}
              </div>
            </div>
            {context && (
              <span className={`badge ${context.active_event_day ? 'badge-emerald' : 'badge-crimson'}`}>
                {context.active_event_day ? context.active_event_day.label : 'No Active Event Day'}
              </span>
            )}
          </div>

          <div style={{ marginBottom: '0.75rem' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 6 }}>
              Persistent Meal Selection (remains active until changed)
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {context?.meals.map((meal) => (
                <button
                  key={meal.id}
                  type="button"
                  className={`btn ${selectedMealId === meal.id ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ flex: 1, minWidth: 120 }}
                  onClick={() => handleSelectMeal(meal.id)}
                  data-testid={`meal-btn-${meal.slug}`}
                >
                  <Utensils size={16} />
                  {meal.label}
                </button>
              ))}
            </div>
          </div>

          {context && context.counters.length > 0 && (
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                Serving Counter
              </label>
              <select
                className="select"
                value={selectedCounterId}
                onChange={(e) => handleSelectCounter(e.target.value)}
              >
                {context.counters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <QrScannerPanel
          label="Scan Delegate QR Card"
          onScanToken={(tok) => runCheck(tok)}
          disabled={!online || !selectedMealId || redeeming}
        />

        {error && <div className="alert-banner alert-error">{error}</div>}

        {verifying && (
          <div className="card" style={{ textAlign: 'center', padding: '1.5rem' }}>
            Checking live food entitlement...
          </div>
        )}

        {!verifying && checkResult && (
          <div className="card-elevated" data-testid="catering-result-card">
            {checkResult.status === 'NOT_REDEEMED' && (
              <div style={{ display: 'grid', gap: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="badge badge-emerald">NOT REDEEMED</span>
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                    {checkResult.meal_label} • {formatIstDate(checkResult.event_date)}
                  </span>
                </div>
                <div>
                  <h2 style={{ margin: '0 0 0.2rem', fontSize: '1.4rem' }}>{checkResult.delegate_name}</h2>
                  <div className="mono" style={{ color: 'var(--accent-sky)', fontSize: '0.95rem' }}>
                    {checkResult.kriti_delegate_id}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-emerald btn-xl"
                  disabled={!online || redeeming}
                  onClick={handleRedeem}
                  data-testid="catering-redeem-btn"
                >
                  <CheckCircle2 size={22} />
                  {redeeming ? 'REDEEMING...' : 'REDEEM PLATE'}
                </button>
              </div>
            )}

            {(checkResult.status === 'REDEEMED' || checkResult.status === 'CONFIRMED_RETRY') && (
              <div style={{ display: 'grid', gap: '0.55rem' }}>
                <span className="badge badge-emerald" style={{ width: 'fit-content' }}>
                  {checkResult.status === 'CONFIRMED_RETRY'
                    ? 'CONFIRMED (RETRY SAFE)'
                    : 'REDEEMED SUCCESSFULLY'}
                </span>
                <h2 style={{ margin: 0 }}>{checkResult.delegate_name}</h2>
                <div className="mono" style={{ color: 'var(--accent-sky)' }}>
                  {checkResult.kriti_delegate_id}
                </div>
                <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  {checkResult.meal_label} • {formatIstTimestamp(checkResult.redeemed_at)}
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Served by: <strong>{checkResult.redeemed_by_display_name}</strong> ({checkResult.counter_name})
                </div>
              </div>
            )}

            {checkResult.status === 'ALREADY_REDEEMED' && (
              <div
                style={{
                  display: 'grid',
                  gap: '0.6rem',
                  borderLeft: '4px solid var(--accent-crimson)',
                  paddingLeft: '0.85rem',
                }}
                data-testid="catering-already-redeemed"
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#fca5a5', fontWeight: 800, fontSize: '1.1rem' }}>
                  <AlertTriangle size={22} />
                  ALREADY REDEEMED
                </div>
                <div>
                  <strong style={{ fontSize: '1.15rem' }}>{checkResult.delegate_name}</strong>
                  <div className="mono" style={{ fontSize: '0.86rem', color: 'var(--accent-sky)' }}>
                    {checkResult.kriti_delegate_id}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.92rem' }}>
                  <Clock size={16} color="var(--accent-gold)" />
                  <span>{formatIstTimestamp(checkResult.redeemed_at)}</span>
                </div>
                <div style={{ fontSize: '0.92rem' }}>
                  Redeemed by account: <strong>{checkResult.redeemed_by_display_name}</strong>
                </div>
              </div>
            )}

            {!['NOT_REDEEMED', 'REDEEMED', 'CONFIRMED_RETRY', 'ALREADY_REDEEMED'].includes(checkResult.status) && (
              <div className="alert-banner alert-warn">
                <strong>{checkResult.status}:</strong>{' '}
                {checkResult.reason || 'This pass cannot redeem food right now.'}
              </div>
            )}
          </div>
        )}
      </div>
    </StaffShell>
  );
}

