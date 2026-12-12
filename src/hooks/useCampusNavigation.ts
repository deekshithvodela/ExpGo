import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MapLocation } from '../types/domain';
import { computeInAppCampusRoute } from '../utils/campusRouter';

export type MapViewMode = 'pokemon_nav' | 'zoomed_overview';
export type GpsQuality = 'good' | 'weak' | 'unknown';

export interface RawGpsSample {
  lat: number;
  lng: number;
  acc?: number;
  quality?: GpsQuality;
  updatedAt?: number;
}

export const KMC_CAMPUS_BOUNDS = {
  minLat: 17.9958,
  maxLat: 18.0052,
  minLng: 79.5862,
  maxLng: 79.5954,
} as const;

export function isInsideKmcCampus(lat: number, lng: number): boolean {
  return (
    lat >= KMC_CAMPUS_BOUNDS.minLat &&
    lat <= KMC_CAMPUS_BOUNDS.maxLat &&
    lng >= KMC_CAMPUS_BOUNDS.minLng &&
    lng <= KMC_CAMPUS_BOUNDS.maxLng
  );
}

export interface DelegatePosition {
  lat: number;
  lng: number;
  source: 'gps_on_campus' | 'gps_off_campus_preview' | 'campus_gate_fallback' | 'simulated_walk';
  accuracyMeters?: number;
}

/**
 * Smooth stationary GPS jitter while ensuring mobile movement is never frozen permanently:
 * - Suppress only brief (<8s) single noisy multi-path spikes when holding a tight ('good' <=25m) lock
 *   or extreme coarse spikes (>120m accuracy jumping >50m within 15s).
 * - Always accept samples that improve accuracy, use standard mobile GNSS (<=65m), or arrive >=8s later.
 */
export function filterGpsSample(
  prev: RawGpsSample | null,
  next: { lat: number; lng: number; acc?: number; updatedAt?: number }
): RawGpsSample {
  const isWeak = typeof next.acc === 'number' && next.acc > 25;
  const quality: GpsQuality = isWeak ? 'weak' : typeof next.acc === 'number' ? 'good' : 'unknown';
  const updatedAt = next.updatedAt ?? Date.now();

  if (!prev) {
    return { lat: next.lat, lng: next.lng, acc: next.acc, quality, updatedAt };
  }

  const jumpMeters = haversineMeters(prev, next);
  const elapsedMs = Math.max(0, updatedAt - (prev.updatedAt ?? updatedAt));
  const accuracyImproved =
    typeof next.acc === 'number' && typeof prev.acc === 'number' && next.acc <= prev.acc;
  const prevStrong = prev.quality === 'good';

  const transientWeakSpike =
    isWeak && prevStrong && jumpMeters > 25 && elapsedMs < 8000 && !accuracyImproved;
  const severeTowerSpike =
    typeof next.acc === 'number' &&
    next.acc > 120 &&
    prevStrong &&
    jumpMeters > 50 &&
    elapsedMs < 15000;
  const excessiveCoarseJump =
    typeof next.acc === 'number' &&
    next.acc > 65 &&
    prevStrong &&
    jumpMeters > 35 &&
    elapsedMs < 12000;

  if (transientWeakSpike || severeTowerSpike || excessiveCoarseJump) {
    return {
      lat: prev.lat,
      lng: prev.lng,
      acc: next.acc,
      quality: 'weak',
      updatedAt: prev.updatedAt ?? updatedAt,
    };
  }

  if (!isWeak && jumpMeters < 3) {
    return { lat: prev.lat, lng: prev.lng, acc: next.acc, quality, updatedAt };
  }

  return { lat: next.lat, lng: next.lng, acc: next.acc, quality, updatedAt };
}

export function projectLatLngToPercent(
  lat: number,
  lng: number,
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number; latSpan: number; lngSpan: number }
) {
  return {
    xPct: ((lng - bounds.minLng) / bounds.lngSpan) * 100,
    yPct: ((bounds.maxLat - lat) / bounds.latSpan) * 100,
  };
}

export function unprojectPercentToLatLng(
  xRatio: number,
  yRatio: number,
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number; latSpan: number; lngSpan: number }
) {
  return {
    lat: bounds.maxLat - yRatio * bounds.latSpan,
    lng: bounds.minLng + xRatio * bounds.lngSpan,
  };
}

export function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function estimateWalkMinutes(meters: number): number {
  return Math.max(1, Math.round(meters / 75));
}

export function useCampusNavigation(locations: MapLocation[]) {
  const [viewMode, setViewMode] = useState<MapViewMode>('pokemon_nav');
  const [targetId, setTargetId] = useState<string | null>(null);
  const [rawGps, setRawGps] = useState<RawGpsSample | null>(null);
  const [simulatedPos, setSimulatedPos] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const campusAnchor = useMemo(() => {
    if (locations.length === 0) {
      return { lat: 18.0008, lng: 79.5907 };
    }
    const latAvg = locations.reduce((s, l) => s + l.latitude, 0) / locations.length;
    const lngAvg = locations.reduce((s, l) => s + l.longitude, 0) / locations.length;
    return { lat: latAvg, lng: lngAvg };
  }, [locations]);

  const campusGateFallback = useMemo(
    () => ({ lat: 17.99876, lng: 79.58955 }),
    []
  );

  const bounds = useMemo(() => {
    const lats = locations.map((l) => l.latitude);
    const lngs = locations.map((l) => l.longitude);
    const minLat = Math.min(...lats, campusGateFallback.lat, KMC_CAMPUS_BOUNDS.minLat) - 0.0002;
    const maxLat = Math.max(...lats, KMC_CAMPUS_BOUNDS.maxLat) + 0.0002;
    const minLng = Math.min(...lngs, KMC_CAMPUS_BOUNDS.minLng) - 0.0002;
    const maxLng = Math.max(...lngs, KMC_CAMPUS_BOUNDS.maxLng) + 0.0002;
    return {
      minLat,
      maxLat,
      minLng,
      maxLng,
      latSpan: Math.max(0.001, maxLat - minLat),
      lngSpan: Math.max(0.001, maxLng - minLng),
    };
  }, [locations, campusGateFallback]);

  const refreshGps = useCallback(() => {
    setSimulatedPos(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Geolocation unavailable in this browser');
      return;
    }
    const applyPos = (pos: GeolocationPosition) => {
      setGpsError(null);
      setRawGps((prev) =>
        filterGpsSample(prev, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          acc: pos.coords.accuracy,
          updatedAt: Date.now(),
        })
      );
    };
    navigator.geolocation.getCurrentPosition(
      applyPos,
      (err) => {
        // Fallback to cached/network fix if fresh high-accuracy request times out
        navigator.geolocation.getCurrentPosition(
          applyPos,
          (err2) => setGpsError(err2.message || err.message),
          { enableHighAccuracy: false, timeout: 4000, maximumAge: 30000 }
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    let cancelled = false;
    let watchId: number | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let useHighAccuracy = true;

    const applyPos = (pos: GeolocationPosition) => {
      if (cancelled) return;
      useHighAccuracy = true;
      setGpsError(null);
      setRawGps((prev) =>
        filterGpsSample(prev, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          acc: pos.coords.accuracy,
          updatedAt: Date.now(),
        })
      );
    };

    const startWatcher = () => {
      if (cancelled || !navigator.geolocation) return;
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      watchId = navigator.geolocation.watchPosition(
        applyPos,
        (err) => {
          if (cancelled) return;
          setGpsError(err.message || 'GPS timeout');
          // Auto-recover from transient TIMEOUT errors instead of stalling live tracking
          if (err.code === 3 && !retryTimer) {
            useHighAccuracy = false;
            retryTimer = setTimeout(() => {
              retryTimer = null;
              startWatcher();
            }, 2500);
          }
        },
        {
          enableHighAccuracy: useHighAccuracy,
          timeout: useHighAccuracy ? 15000 : 10000,
          maximumAge: useHighAccuracy ? 2000 : 15000,
        }
      );
    };

    // Fast initial warm-up before high-accuracy GNSS finishes cold lock
    navigator.geolocation.getCurrentPosition(
      applyPos,
      () => {
        // Watcher handles ongoing fixes and error surfacing
      },
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 15000 }
    );
    startWatcher();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  const delegatePosition: DelegatePosition = useMemo(() => {
    if (simulatedPos) {
      return {
        lat: simulatedPos.lat,
        lng: simulatedPos.lng,
        source: 'simulated_walk',
      };
    }
    if (!rawGps) {
      return {
        lat: campusGateFallback.lat,
        lng: campusGateFallback.lng,
        source: 'campus_gate_fallback',
      };
    }
    if (!isInsideKmcCampus(rawGps.lat, rawGps.lng)) {
      return {
        lat: campusGateFallback.lat,
        lng: campusGateFallback.lng,
        source: 'gps_off_campus_preview',
        accuracyMeters: rawGps.acc,
      };
    }
    return {
      lat: rawGps.lat,
      lng: rawGps.lng,
      source: 'gps_on_campus',
      accuracyMeters: rawGps.acc,
    };
  }, [simulatedPos, rawGps, campusGateFallback]);

  const offCampusDistanceKm = useMemo(() => {
    if (!rawGps || isInsideKmcCampus(rawGps.lat, rawGps.lng)) return null;
    return Number((haversineMeters(rawGps, campusAnchor) / 1000).toFixed(1));
  }, [rawGps, campusAnchor]);

  const activeTarget = useMemo(
    () => locations.find((l) => l.id === targetId) ?? null,
    [locations, targetId]
  );

  const inAppRoute = useMemo(() => {
    if (!activeTarget) return null;
    return computeInAppCampusRoute(
      delegatePosition,
      { lat: activeTarget.latitude, lng: activeTarget.longitude },
      activeTarget.name
    );
  }, [activeTarget, delegatePosition]);

  const navMetrics = useMemo(() => {
    if (!activeTarget || !inAppRoute) return null;
    return {
      meters: inAppRoute.totalMeters,
      distanceLabel: formatDistance(inAppRoute.totalMeters),
      walkMinutes: inAppRoute.walkMinutes,
      bearingDeg: inAppRoute.bearingDeg,
    };
  }, [activeTarget, inAppRoute]);

  const stepWalkAlongRoute = useCallback(() => {
    if (!inAppRoute || inAppRoute.path.length < 2) return;
    const nextNode = inAppRoute.path[1];
    const curr = inAppRoute.path[0];
    const dist = haversineMeters(curr, nextNode);
    if (dist <= 28) {
      setSimulatedPos({ lat: nextNode.lat, lng: nextNode.lng });
    } else {
      const ratio = 25 / dist;
      setSimulatedPos({
        lat: curr.lat + (nextNode.lat - curr.lat) * ratio,
        lng: curr.lng + (nextNode.lng - curr.lng) * ratio,
      });
    }
  }, [inAppRoute]);

  const projectToOverview = useCallback(
    (lat: number, lng: number) => projectLatLngToPercent(lat, lng, bounds),
    [bounds]
  );

  const unprojectFromOverview = useCallback(
    (xRatio: number, yRatio: number) => unprojectPercentToLatLng(xRatio, yRatio, bounds),
    [bounds]
  );

  const gpsQuality: GpsQuality = simulatedPos ? 'good' : rawGps?.quality ?? 'unknown';
  const isArrived = Boolean(activeTarget && navMetrics && navMetrics.meters <= 15);

  return {
    viewMode,
    setViewMode,
    activeTarget,
    setTargetId,
    rawGps,
    delegatePosition,
    gpsError,
    gpsQuality,
    offCampusDistanceKm,
    isArrived,
    refreshGps,
    inAppRoute,
    navMetrics,
    stepWalkAlongRoute,
    campusAnchor,
    bounds,
    projectToOverview,
    unprojectFromOverview,
  };
}
