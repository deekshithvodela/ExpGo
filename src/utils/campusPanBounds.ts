// Zoom-scaled, rotated pan bounds matching KMC Campus Grounds (30.968° CW from North).
// Pure math module (no DOM/WebGL/MapLibre imports) for direct Vitest verification.

export const KMC_TURF_CENTER_LNG = 79.591338125;
export const KMC_TURF_CENTER_LAT = 17.999755125;
export const KMC_TURF_ROTATION_DEG = 30.968;

export const OVERVIEW_2D_MIN_ZOOM = 14.9;
export const NAV_3D_MIN_ZOOM = 16.2;
export const MAP_MAX_ZOOM = 21.0;

// Exact turf rectangle is ±455.2 m (u) × ±458.4 m (v).
// ±440 m keeps every campus building & perimeter road reachable while stopping right inside the turf edge.
export const MAX_PAN_HALF_U_M = 440;
export const MAX_PAN_HALF_V_M = 440;

const OVERVIEW_2D_MIN_HALF_M = 120;
const OVERVIEW_2D_FULL_ZOOM = 17.5;

// 3D minZoom allowances keep Main Gate apex (v=-346.9) and MGMSS (u=+305.2, v=-320.9) inside without jump.
const NAV_3D_MIN_HALF_U_M = 320;
const NAV_3D_MIN_HALF_V_M = 355;
const NAV_3D_FULL_ZOOM = 18.0;

const METERS_PER_DEG_LAT = 110680;
const METERS_PER_DEG_LNG = 111320 * Math.cos((KMC_TURF_CENTER_LAT * Math.PI) / 180);
const ROT_RAD = (KMC_TURF_ROTATION_DEG * Math.PI) / 180;
const COS_ROT = Math.cos(ROT_RAD);
const SIN_ROT = Math.sin(ROT_RAD);

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/** Project (lng, lat) into campus-local rotated meters (u right/SE, v along west edge NE). */
export function lngLatToCampusUV(lng: number, lat: number): { u: number; v: number } {
  const dx = (lng - KMC_TURF_CENTER_LNG) * METERS_PER_DEG_LNG;
  const dy = (lat - KMC_TURF_CENTER_LAT) * METERS_PER_DEG_LAT;
  return {
    u: dx * COS_ROT - dy * SIN_ROT,
    v: dx * SIN_ROT + dy * COS_ROT,
  };
}

/** Inverse-project campus-local rotated meters (u, v) back to (lng, lat). */
export function campusUVToLngLat(u: number, v: number): { lng: number; lat: number } {
  const dx = u * COS_ROT + v * SIN_ROT;
  const dy = -u * SIN_ROT + v * COS_ROT;
  return {
    lng: KMC_TURF_CENTER_LNG + dx / METERS_PER_DEG_LNG,
    lat: KMC_TURF_CENTER_LAT + dy / METERS_PER_DEG_LAT,
  };
}

/** Return allowed camera-center half-extents (m) in the rotated campus frame for the current zoom & mode. */
export function getCampusPanHalfExtents(
  zoom: number,
  is2dOverview: boolean
): { halfU: number; halfV: number } {
  const minZoom = is2dOverview ? OVERVIEW_2D_MIN_ZOOM : NAV_3D_MIN_ZOOM;
  const safeZoom = Number.isFinite(zoom) ? clamp(zoom, minZoom, MAP_MAX_ZOOM) : minZoom;

  if (is2dOverview) {
    const s = smoothstep((safeZoom - OVERVIEW_2D_MIN_ZOOM) / (OVERVIEW_2D_FULL_ZOOM - OVERVIEW_2D_MIN_ZOOM));
    const half = OVERVIEW_2D_MIN_HALF_M + (MAX_PAN_HALF_U_M - OVERVIEW_2D_MIN_HALF_M) * s;
    return { halfU: half, halfV: half };
  }

  const s = smoothstep((safeZoom - NAV_3D_MIN_ZOOM) / (NAV_3D_FULL_ZOOM - NAV_3D_MIN_ZOOM));
  return {
    halfU: NAV_3D_MIN_HALF_U_M + (MAX_PAN_HALF_U_M - NAV_3D_MIN_HALF_U_M) * s,
    halfV: NAV_3D_MIN_HALF_V_M + (MAX_PAN_HALF_V_M - NAV_3D_MIN_HALF_V_M) * s,
  };
}

/**
 * Clamp both camera center and zoom inside the rotated KMC campus envelope.
 * Returns original lng/lat unchanged when inside bounds to avoid floating-point drift.
 */
export function constrainKmcCenter(
  lng: number,
  lat: number,
  zoom: number,
  is2dOverview: boolean
): { lng: number; lat: number; zoom: number } {
  const minZoom = is2dOverview ? OVERVIEW_2D_MIN_ZOOM : NAV_3D_MIN_ZOOM;
  const clampedZoom = Number.isFinite(zoom) ? clamp(zoom, minZoom, MAP_MAX_ZOOM) : minZoom;

  if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
    return { lng: KMC_TURF_CENTER_LNG, lat: KMC_TURF_CENTER_LAT, zoom: clampedZoom };
  }

  const { halfU, halfV } = getCampusPanHalfExtents(clampedZoom, is2dOverview);
  const { u, v } = lngLatToCampusUV(lng, lat);
  const cu = clamp(u, -halfU, halfU);
  const cv = clamp(v, -halfV, halfV);

  if (cu === u && cv === v) {
    return { lng, lat, zoom: clampedZoom };
  }

  const clamped = campusUVToLngLat(cu, cv);
  return { lng: clamped.lng, lat: clamped.lat, zoom: clampedZoom };
}
