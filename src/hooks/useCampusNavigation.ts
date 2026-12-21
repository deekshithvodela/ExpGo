import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MapLocation } from '../types/domain';
import {
  ALL_INDOOR_DESTINATIONS,
  type IndoorBuildingId,
  type IndoorFloorId,
  type IndoorRoomPoi,
} from '../data/kmcIndoorVenues';
import {
  KMC_NAVIGABLE_CAMPUS_POLYGON,
  KMC_VISUAL_CAMPUS_POLYGON,
} from '../data/kmcCampusGeoJson';
import {
  bearingDegrees,
  computeSafeInAppCampusRoute,
  isNavigableCampusOrigin,
  isPointInsidePolygon,
  type InAppRouteResult,
} from '../utils/campusRouter';
import { computeHybridIndoorRouteOptions, type HybridIndoorRouteResult } from '../utils/indoorRouter';

export type MapViewMode = 'pokemon_nav' | 'zoomed_overview';
export type GpsQuality = 'good' | 'weak' | 'unknown';
export type GpsPermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported';
export type CompassPermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported';
export type GpsErrorCode = 'PERMISSION_DENIED' | 'POSITION_UNAVAILABLE' | 'TIMEOUT' | 'UNSUPPORTED' | null;

export const MAX_VALID_CAMPUS_GPS_ACCURACY_M = 150;

export interface RawGpsSample {
  lat: number;
  lng: number;
  acc?: number;
  quality?: GpsQuality;
  updatedAt?: number;
}

export const KMC_CAMPUS_BOUNDS = {
  minLat: 17.9943,
  maxLat: 18.0055,
  minLng: 79.5855,
  maxLng: 79.5973,
} as const;

export function isInsideKmcCampus(lat: number, lng: number): boolean {
  return isPointInsidePolygon(lng, lat, KMC_NAVIGABLE_CAMPUS_POLYGON);
}

export function isInsideVisualKmcCampus(lat: number, lng: number): boolean {
  return isPointInsidePolygon(lng, lat, KMC_VISUAL_CAMPUS_POLYGON);
}

export interface DelegatePosition {
  lat: number;
  lng: number;
  source:
    | 'gps_on_campus'
    | 'gps_adjacent_outside'
    | 'gps_off_campus_preview'
    | 'gps_coarse_approximate'
    | 'manual_anchor'
    | 'campus_gate_fallback'
    | 'simulated_walk';
  accuracyMeters?: number;
}

export interface ManualAnchorPos {
  lat: number;
  lng: number;
  label: string;
}

export function normalizeDegrees(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function smoothHeadingDegrees(prev: number | null, next: number, alpha = 0.35): number {
  const target = normalizeDegrees(next);
  if (prev === null || !Number.isFinite(prev)) return target;
  const current = normalizeDegrees(prev);
  const delta = ((target - current + 540) % 360) - 180;
  return normalizeDegrees(current + delta * alpha);
}

export function extractCompassHeading(
  ev: { alpha?: number | null; absolute?: boolean; webkitCompassHeading?: number | null },
  screenAngle = 0
): number | null {
  if (
    typeof ev.webkitCompassHeading === 'number' &&
    Number.isFinite(ev.webkitCompassHeading) &&
    ev.webkitCompassHeading >= 0
  ) {
    return normalizeDegrees(ev.webkitCompassHeading);
  }
  if (ev.absolute === true && typeof ev.alpha === 'number' && Number.isFinite(ev.alpha)) {
    return normalizeDegrees(360 - ev.alpha + screenAngle);
  }
  return null;
}

export function formatCardinalHeading(deg: number): string {
  const norm = Math.round(normalizeDegrees(deg)) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(norm / 45) % 8;
  return `${norm}° ${dirs[idx]}`;
}

export function classifyGpsPosition(
  rawGps: RawGpsSample | null,
  simulatedPos: { lat: number; lng: number } | null,
  campusAnchor: { lat: number; lng: number },
  campusGateFallback: { lat: number; lng: number },
  allowCoarseFallback = false,
  manualAnchorPos: ManualAnchorPos | null = null
): DelegatePosition {
  if (simulatedPos) {
    return {
      lat: simulatedPos.lat,
      lng: simulatedPos.lng,
      source: 'simulated_walk',
    };
  }
  if (manualAnchorPos) {
    if (!isInsideKmcCampus(manualAnchorPos.lat, manualAnchorPos.lng)) {
      return {
        lat: manualAnchorPos.lat,
        lng: manualAnchorPos.lng,
        source: 'gps_adjacent_outside',
      };
    }
    return {
      lat: manualAnchorPos.lat,
      lng: manualAnchorPos.lng,
      source: 'manual_anchor',
    };
  }
  if (!rawGps) {
    return {
      lat: campusGateFallback.lat,
      lng: campusGateFallback.lng,
      source: 'campus_gate_fallback',
    };
  }

  const isCoarse =
    typeof rawGps.acc === 'number' && rawGps.acc > MAX_VALID_CAMPUS_GPS_ACCURACY_M;
  if (isCoarse) {
    const distKm = haversineMeters(rawGps, campusAnchor) / 1000;
    if (!isInsideKmcCampus(rawGps.lat, rawGps.lng) && distKm > 2.5) {
      return {
        lat: campusGateFallback.lat,
        lng: campusGateFallback.lng,
        source: 'gps_off_campus_preview',
        accuracyMeters: rawGps.acc,
      };
    }
    return {
      lat:
        allowCoarseFallback && isInsideKmcCampus(rawGps.lat, rawGps.lng)
          ? rawGps.lat
          : campusGateFallback.lat,
      lng:
        allowCoarseFallback && isInsideKmcCampus(rawGps.lat, rawGps.lng)
          ? rawGps.lng
          : campusGateFallback.lng,
      source: 'gps_coarse_approximate',
      accuracyMeters: rawGps.acc,
    };
  }

  if (!isInsideKmcCampus(rawGps.lat, rawGps.lng)) {
    const distKm = haversineMeters(rawGps, campusAnchor) / 1000;
    if (distKm <= 1.5) {
      return {
        lat: rawGps.lat,
        lng: rawGps.lng,
        source: 'gps_adjacent_outside',
        accuracyMeters: rawGps.acc,
      };
    }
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
}

/**
 * Smooth stationary GPS jitter while protecting valid GNSS locks from coarse cell-tower spikes:
 * - Never allow a coarse (>150m) cell-tower/approximate reading to replace an active GNSS fix (<=120m).
 * - Suppress only brief (<8s) noisy jumps when holding a tight ('good' <=25m) lock.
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

  const prevHasUsableGnss = typeof prev.acc !== 'number' || prev.acc <= 120;
  if (prevHasUsableGnss && typeof next.acc === 'number' && next.acc > MAX_VALID_CAMPUS_GPS_ACCURACY_M) {
    return prev;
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

function mapGeolocationErrorCode(err: GeolocationPositionError): {
  code: GpsErrorCode;
  message: string;
} {
  if (err.code === 1) {
    return {
      code: 'PERMISSION_DENIED',
      message: 'Location blocked in browser settings',
    };
  }
  if (err.code === 2) {
    return {
      code: 'POSITION_UNAVAILABLE',
      message: 'GPS hardware unavailable on this device/browser',
    };
  }
  if (err.code === 3) {
    return {
      code: 'TIMEOUT',
      message: 'GPS signal timed out',
    };
  }
  return {
    code: 'POSITION_UNAVAILABLE',
    message: err.message || 'GPS unavailable',
  };
}

export function useCampusNavigation(locations: MapLocation[]) {
  const [viewMode, setViewMode] = useState<MapViewMode>('pokemon_nav');
  const [targetId, setTargetId] = useState<string | null>(null);
  const [selectedIndoorRouteId, setSelectedIndoorRouteId] = useState<string | null>(null);
  const [activeIndoorBuildingId, setActiveIndoorBuildingId] = useState<IndoorBuildingId | null>(null);
  const [activeIndoorFloor, setActiveIndoorFloor] = useState<IndoorFloorId | null>(null);
  const [rawGps, setRawGps] = useState<RawGpsSample | null>(null);
  const rawGpsRef = useRef<RawGpsSample | null>(null);
  const [simulatedPos, setSimulatedPos] = useState<{ lat: number; lng: number } | null>(null);
  const [simulatedHeadingDeg, setSimulatedHeadingDeg] = useState<number | null>(null);
  const [manualAnchorPos, setManualAnchorPos] = useState<ManualAnchorPos | null>(null);
  const [gpsFixMethod, setGpsFixMethod] = useState<'gnss' | 'fused' | null>(null);
  const [gpsAcquiringSeconds, setGpsAcquiringSeconds] = useState<number>(0);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsErrorCode, setGpsErrorCode] = useState<GpsErrorCode>(null);
  const [gpsPermissionState, setGpsPermissionState] = useState<GpsPermissionState>(() =>
    typeof navigator !== 'undefined' && navigator.geolocation ? 'prompt' : 'unsupported'
  );
  const [allowCoarseFallback, setAllowCoarseFallback] = useState<boolean>(false);
  const [watchNonce, setWatchNonce] = useState<number>(0);

  const [compassPermissionState, setCompassPermissionState] = useState<CompassPermissionState>(() => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      return 'unsupported';
    }
    if ('ondeviceorientationabsolute' in window) {
      return 'granted';
    }
    const devOrd = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied' | 'prompt'>;
    };
    return typeof devOrd.requestPermission === 'function' ? 'prompt' : 'granted';
  });
  const [compassHeadingDeg, setCompassHeadingDeg] = useState<number | null>(null);
  const [courseHeadingDeg, setCourseHeadingDeg] = useState<number | null>(null);
  const lastCompassAtRef = useRef<number>(0);
  const prevCourseSampleRef = useRef<{ lat: number; lng: number } | null>(null);

  const campusAnchor = useMemo(() => {
    if (locations.length === 0) {
      return { lat: 18.0008, lng: 79.5907 };
    }
    const latAvg = locations.reduce((s, l) => s + l.latitude, 0) / locations.length;
    const lngAvg = locations.reduce((s, l) => s + l.longitude, 0) / locations.length;
    return { lat: latAvg, lng: lngAvg };
  }, [locations]);

  const campusGateFallback = useMemo(
    () => ({ lat: 17.99742, lng: 79.58867 }),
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

  // Inspect browser geolocation permission cleanly across Chrome, Brave, Firefox, and Safari/WebKit
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsPermissionState('unsupported');
      setGpsErrorCode('UNSUPPORTED');
      return;
    }
    let active = true;
    let statusObj: PermissionStatus | null = null;
    const syncState = () => {
      if (!active || !statusObj) return;
      const st = statusObj.state;
      if (st === 'granted' || st === 'prompt' || st === 'denied') {
        setGpsPermissionState(st);
      }
    };
    try {
      if (navigator.permissions?.query) {
        navigator.permissions
          .query({ name: 'geolocation' })
          .then((res) => {
            if (!active) return;
            statusObj = res;
            syncState();
            res.addEventListener?.('change', syncState);
          })
          .catch(() => {
            // Safari/older WebKit may reject permissions.query; runtime callback handles state
          });
      }
    } catch {
      // Ignore unsupported Permissions API
    }
    return () => {
      active = false;
      statusObj?.removeEventListener?.('change', syncState);
    };
  }, []);

  // Synchronous iOS Safari 13+ compass permission trigger (must execute directly inside user tap)
  const requestCompassPermission = useCallback(() => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') return;
    if ('ondeviceorientationabsolute' in window) {
      setCompassPermissionState('granted');
      return;
    }
    const devOrd = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied' | 'prompt'>;
    };
    if (typeof devOrd.requestPermission !== 'function') {
      setCompassPermissionState('granted');
      return;
    }
    try {
      void devOrd
        .requestPermission()
        .then((res) => {
          setCompassPermissionState(
            res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'prompt'
          );
        })
        .catch(() => {
          setCompassPermissionState('denied');
        });
    } catch {
      setCompassPermissionState('denied');
    }
  }, []);

  // Listen for live compass turns across Android Chrome/Brave (deviceorientationabsolute) & Safari/iOS (webkitCompassHeading)
  useEffect(() => {
    if (typeof window === 'undefined' || compassPermissionState !== 'granted') return;

    const handleOrientation = (rawEvent: Event) => {
      const ev = rawEvent as DeviceOrientationEvent & { webkitCompassHeading?: number };
      const screenAngle =
        typeof window.screen?.orientation?.angle === 'number'
          ? window.screen.orientation.angle
          : typeof (window as { orientation?: number }).orientation === 'number'
          ? Number((window as { orientation?: number }).orientation)
          : 0;
      const deg = extractCompassHeading(
        {
          alpha: ev.alpha,
          absolute: ev.absolute || rawEvent.type === 'deviceorientationabsolute',
          webkitCompassHeading: ev.webkitCompassHeading,
        },
        screenAngle
      );
      if (deg === null) return;
      lastCompassAtRef.current = Date.now();
      setCompassHeadingDeg((prev) => smoothHeadingDegrees(prev, deg, 0.35));
    };

    window.addEventListener('deviceorientationabsolute', handleOrientation);
    window.addEventListener('deviceorientation', handleOrientation);
    return () => {
      window.removeEventListener('deviceorientationabsolute', handleOrientation);
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [compassPermissionState]);

  const recordGeolocationSample = useCallback(
    (pos: GeolocationPosition, streamMethod: 'gnss' | 'fused' = 'gnss') => {
      setGpsPermissionState('granted');
      setGpsError(null);
      setGpsErrorCode(null);
      setGpsAcquiringSeconds(0);

      const nextSample = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        acc: pos.coords.accuracy,
        updatedAt: Date.now(),
      };

      // Derive walking course heading when valid hardware speed heading or displacement >= 3m exists
      if (
        typeof pos.coords.heading === 'number' &&
        Number.isFinite(pos.coords.heading) &&
        pos.coords.heading >= 0 &&
        (typeof pos.coords.speed !== 'number' || pos.coords.speed > 0.35)
      ) {
        setCourseHeadingDeg((prev) => smoothHeadingDegrees(prev, pos.coords.heading!, 0.45));
      } else if (
        typeof nextSample.acc !== 'number' ||
        nextSample.acc <= MAX_VALID_CAMPUS_GPS_ACCURACY_M
      ) {
        const prevPt = prevCourseSampleRef.current;
        if (prevPt && haversineMeters(prevPt, nextSample) >= 3) {
          const segBearing = bearingDegrees(prevPt, nextSample);
          setCourseHeadingDeg((prev) => smoothHeadingDegrees(prev, segBearing, 0.45));
          prevCourseSampleRef.current = { lat: nextSample.lat, lng: nextSample.lng };
        } else if (!prevPt) {
          prevCourseSampleRef.current = { lat: nextSample.lat, lng: nextSample.lng };
        }
      }

      const filtered = filterGpsSample(rawGpsRef.current, nextSample);
      const changed =
        !rawGpsRef.current ||
        filtered.lat !== rawGpsRef.current.lat ||
        filtered.lng !== rawGpsRef.current.lng ||
        filtered.acc !== rawGpsRef.current.acc;
      rawGpsRef.current = filtered;
      setRawGps(filtered);

      if (streamMethod === 'gnss' && typeof nextSample.acc === 'number' && nextSample.acc <= 65) {
        setGpsFixMethod('gnss');
      } else if (changed) {
        setGpsFixMethod((prevMethod) => (prevMethod === 'gnss' ? 'gnss' : streamMethod));
      }
    },
    []
  );

  const refreshGps = useCallback(() => {
    setSimulatedPos(null);
    setSimulatedHeadingDeg(null);
    setManualAnchorPos(null);
    setGpsAcquiringSeconds(0);
    setGpsError(null);
    setGpsErrorCode(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsPermissionState('unsupported');
      setGpsErrorCode('UNSUPPORTED');
      setGpsError('Geolocation unavailable in this browser');
      return;
    }
    setWatchNonce((n) => n + 1);
    // Warm Fused / Wi-Fi seed responds quickly even indoors while fresh GNSS acquires in parallel
    navigator.geolocation.getCurrentPosition(
      (pos) => recordGeolocationSample(pos, 'fused'),
      () => {
        // Primary GNSS call handles error reporting if both streams fail
      },
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 60000 }
    );
    navigator.geolocation.getCurrentPosition(
      (pos) => recordGeolocationSample(pos, 'gnss'),
      (err) => {
        const mapped = mapGeolocationErrorCode(err);
        if (mapped.code === 'PERMISSION_DENIED') {
          setGpsPermissionState('denied');
        }
        if (mapped.code === 'PERMISSION_DENIED' || !rawGpsRef.current) {
          setGpsErrorCode(mapped.code);
          setGpsError(mapped.message);
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }, [recordGeolocationSample]);

  // "No thanks" opt-in to at least least-accurate/network fallback so map stays usable when Precise GPS is blocked
  const enableCoarseFallback = useCallback(() => {
    setAllowCoarseFallback(true);
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => recordGeolocationSample(pos, 'fused'),
      () => {
        // Gate preview fallback remains active cleanly
      },
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 120000 }
    );
  }, [recordGeolocationSample]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    let cancelled = false;

    const handleStreamError = (err: GeolocationPositionError, isPrimaryGnss: boolean) => {
      if (cancelled) return;
      const mapped = mapGeolocationErrorCode(err);
      if (mapped.code === 'PERMISSION_DENIED') {
        setGpsPermissionState('denied');
        setGpsErrorCode(mapped.code);
        setGpsError(mapped.message);
        return;
      }
      // Keep UI free of spurious timeout banners once Fused / GNSS has locked; hardware watch continues listening
      if (isPrimaryGnss && !rawGpsRef.current) {
        setGpsErrorCode(mapped.code);
        setGpsError(mapped.message);
      }
    };

    // 1. Instant warm OS location seed (<100ms when Google Play Services / CoreLocation has recent cache)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!cancelled) recordGeolocationSample(pos, 'fused');
      },
      () => {
        // Continuous watchers below remain active
      },
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 300000 }
    );

    // 2. Balanced Wi-Fi/Cell Fused watcher ensures indoors/roof coverage doesn't stall forever on cold GNSS
    const fusedWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (!cancelled) recordGeolocationSample(pos, 'fused');
      },
      (err) => handleStreamError(err, false),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 15000 }
    );

    // 3. Continuous high-accuracy GNSS watcher (never torn down on transient timeouts so satellites stay warm)
    const gnssWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (!cancelled) recordGeolocationSample(pos, 'gnss');
      },
      (err) => handleStreamError(err, true),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    );

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(fusedWatchId);
      navigator.geolocation.clearWatch(gnssWatchId);
    };
  }, [watchNonce, recordGeolocationSample]);

  // Track elapsed acquisition time only while still waiting for an initial fix on screen
  useEffect(() => {
    if (
      rawGps ||
      manualAnchorPos ||
      simulatedPos ||
      gpsPermissionState === 'denied' ||
      gpsPermissionState === 'unsupported'
    ) {
      return;
    }
    const timer = setInterval(() => {
      setGpsAcquiringSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [rawGps, manualAnchorPos, simulatedPos, gpsPermissionState]);

  const setManualCampusAnchor = useCallback((anchor: ManualAnchorPos | null) => {
    setSimulatedPos(null);
    setSimulatedHeadingDeg(null);
    setManualAnchorPos(anchor);
  }, []);

  const delegatePosition: DelegatePosition = useMemo(
    () =>
      classifyGpsPosition(
        rawGps,
        simulatedPos,
        campusAnchor,
        campusGateFallback,
        allowCoarseFallback,
        manualAnchorPos
      ),
    [rawGps, simulatedPos, campusAnchor, campusGateFallback, allowCoarseFallback, manualAnchorPos]
  );

  const offCampusDistanceKm = useMemo(() => {
    if (!rawGps || isInsideKmcCampus(rawGps.lat, rawGps.lng)) return null;
    return Number((haversineMeters(rawGps, campusAnchor) / 1000).toFixed(1));
  }, [rawGps, campusAnchor]);

  const activeIndoorRoom: IndoorRoomPoi | null = useMemo(
    () => ALL_INDOOR_DESTINATIONS.find((r) => r.id === targetId) ?? null,
    [targetId]
  );

  const selectTargetId = useCallback((nextId: string | null, preferredRouteId: string | null = null) => {
    setTargetId(nextId);
    setSelectedIndoorRouteId(preferredRouteId);
    if (!nextId) return;
    const room = ALL_INDOOR_DESTINATIONS.find((r) => r.id === nextId);
    if (room) {
      setActiveIndoorBuildingId(room.buildingId);
      setActiveIndoorFloor(room.floor);
    }
  }, []);

  const activeTarget = useMemo(() => {
    const outdoor = locations.find((l) => l.id === targetId) ?? null;
    if (outdoor) return outdoor;
    if (!activeIndoorRoom) return null;
    return {
      id: activeIndoorRoom.id,
      category_id:
        activeIndoorRoom.buildingId === 'kmc-main-bldg'
          ? 'indoor-main-bldg'
          : activeIndoorRoom.buildingId === 'kmc-sports-auditorium'
          ? 'indoor-sports-auditorium'
          : 'indoor-skill-center',
      name: activeIndoorRoom.name,
      subtitle: activeIndoorRoom.signageCue,
      description: activeIndoorRoom.signageCue,
      schedule_info: activeIndoorRoom.floor === 0 ? 'Ground Floor' : `${activeIndoorRoom.floor}F`,
      latitude: activeIndoorRoom.lat,
      longitude: activeIndoorRoom.lng,
      custom_icon_url: null,
      is_hotspot: false,
      hotspot_badge_text: '',
      is_verified_coordinate: true,
      is_active: true,
    } satisfies MapLocation;
  }, [locations, targetId, activeIndoorRoom]);

  const hybridIndoorRouteOptions: HybridIndoorRouteResult[] = useMemo(() => {
    if (!activeIndoorRoom) return [];
    if (
      delegatePosition.source === 'gps_adjacent_outside' ||
      (!isNavigableCampusOrigin(delegatePosition) && delegatePosition.source !== 'simulated_walk')
    ) {
      return [];
    }
    // Start ground-level indoors (0) so previewing upper floors [2F/1F] keeps route steps anchored at Entrance -> Lift/Stairs
    return computeHybridIndoorRouteOptions(delegatePosition, activeIndoorRoom, 0);
  }, [activeIndoorRoom, delegatePosition]);

  const hybridIndoorRoute: HybridIndoorRouteResult | null = useMemo(() => {
    if (hybridIndoorRouteOptions.length === 0) return null;
    if (selectedIndoorRouteId) {
      const chosen = hybridIndoorRouteOptions.find((r) => r.optionId === selectedIndoorRouteId);
      if (chosen) return chosen;
    }
    return hybridIndoorRouteOptions[0];
  }, [hybridIndoorRouteOptions, selectedIndoorRouteId]);

  const inAppRoute: InAppRouteResult | null = useMemo(() => {
    if (!activeTarget) return null;
    if (delegatePosition.source === 'gps_adjacent_outside') return null;
    if (hybridIndoorRoute) {
      return {
        path: hybridIndoorRoute.outdoorPath,
        totalMeters: hybridIndoorRoute.totalMeters,
        walkMinutes: hybridIndoorRoute.walkMinutes,
        bearingDeg: hybridIndoorRoute.bearingDeg,
        steps: hybridIndoorRoute.steps,
      };
    }
    if (activeIndoorRoom && hybridIndoorRouteOptions.length === 0) {
      return null;
    }
    return computeSafeInAppCampusRoute(
      delegatePosition,
      { lat: activeTarget.latitude, lng: activeTarget.longitude },
      activeTarget.name
    );
  }, [activeTarget, activeIndoorRoom, hybridIndoorRoute, hybridIndoorRouteOptions.length, delegatePosition]);

  const navigationBlockedReason = useMemo(() => {
    if (!activeTarget || inAppRoute) return null;
    if (delegatePosition.source === 'gps_adjacent_outside' || !isNavigableCampusOrigin(delegatePosition)) {
      return 'Outside navigable KMC campus — no walking route into campus from here';
    }
    return 'Destination is outside KMC navigable walkways — no direct campus route';
  }, [activeTarget, inAppRoute, delegatePosition]);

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
    const indoorActivePath =
      hybridIndoorRoute && activeIndoorFloor !== null
        ? hybridIndoorRoute.floorPaths[activeIndoorFloor][0] ?? []
        : [];
    const path =
      inAppRoute && inAppRoute.path.length >= 2
        ? inAppRoute.path
        : indoorActivePath.length >= 2
        ? indoorActivePath
        : null;
    if (!path || path.length < 2) return;
    const nextNode = path[1];
    const curr = path[0];
    setSimulatedHeadingDeg(Math.round(bearingDegrees(curr, nextNode)));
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
  }, [inAppRoute, hybridIndoorRoute, activeIndoorFloor]);

  const projectToOverview = useCallback(
    (lat: number, lng: number) => projectLatLngToPercent(lat, lng, bounds),
    [bounds]
  );

  const unprojectFromOverview = useCallback(
    (xRatio: number, yRatio: number) => unprojectPercentToLatLng(xRatio, yRatio, bounds),
    [bounds]
  );

  const userHeadingDeg = useMemo(() => {
    if (simulatedPos && simulatedHeadingDeg !== null) {
      return Math.round(normalizeDegrees(simulatedHeadingDeg));
    }
    if (compassHeadingDeg !== null) {
      return Math.round(normalizeDegrees(compassHeadingDeg));
    }
    if (courseHeadingDeg !== null) {
      return Math.round(normalizeDegrees(courseHeadingDeg));
    }
    return null;
  }, [simulatedPos, simulatedHeadingDeg, compassHeadingDeg, courseHeadingDeg]);

  const gpsQuality: GpsQuality = simulatedPos ? 'good' : rawGps?.quality ?? 'unknown';
  const isArrived = Boolean(activeTarget && navMetrics && navMetrics.meters <= 15);

  return {
    viewMode,
    setViewMode,
    activeTarget,
    activeIndoorRoom,
    activeIndoorBuildingId,
    setActiveIndoorBuildingId,
    activeIndoorFloor,
    setActiveIndoorFloor,
    hybridIndoorRouteOptions,
    hybridIndoorRoute,
    setSelectedIndoorRouteId,
    setTargetId: selectTargetId,
    rawGps,
    delegatePosition,
    gpsFixMethod,
    gpsAcquiringSeconds,
    manualAnchorPos,
    setManualCampusAnchor,
    gpsError,
    gpsErrorCode,
    gpsPermissionState,
    compassPermissionState,
    allowCoarseFallback,
    enableCoarseFallback,
    requestCompassPermission,
    userHeadingDeg,
    gpsQuality,
    offCampusDistanceKm,
    isArrived,
    refreshGps,
    inAppRoute,
    navigationBlockedReason,
    navMetrics,
    stepWalkAlongRoute,
    campusAnchor,
    bounds,
    projectToOverview,
    unprojectFromOverview,
  };
}
