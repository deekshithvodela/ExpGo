import { describe, expect, it } from 'vitest';
import { KMC_CAMPUS_BUILDINGS_GEOJSON } from '../../src/data/kmcCampusGeoJson';
import {
  classifyGpsPosition,
  extractCompassHeading,
  filterGpsSample,
  isInsideKmcCampus,
  projectLatLngToPercent,
  smoothHeadingDegrees,
  unprojectPercentToLatLng,
} from '../../src/hooks/useCampusNavigation';
import { bearingDegrees, computeInAppCampusRoute } from '../../src/utils/campusRouter';

describe('In-App KMC Campus Router', () => {
  it('computes real OSM walking path from KMC Gate Avenue to Kakatiya Auditorium', () => {
    const route = computeInAppCampusRoute(
      { lat: 17.99876, lng: 79.58955 },
      { lat: 18.00222, lng: 79.59153 },
      'Kakatiya Auditorium'
    );
    expect(route.path.length).toBeGreaterThanOrEqual(4);
    expect(route.totalMeters).toBeGreaterThan(300);
    expect(route.walkMinutes).toBeGreaterThanOrEqual(4);
    expect(route.steps.length).toBeGreaterThanOrEqual(1);
    expect(route.steps[0].instruction).toMatch(/Head|Walk/);
  });

  it('computes compass bearing accurately at KMC latitude', () => {
    const north = bearingDegrees({ lat: 18.000, lng: 79.590 }, { lat: 18.002, lng: 79.590 });
    expect(north).toBeCloseTo(0, 0);
    const east = bearingDegrees({ lat: 18.000, lng: 79.590 }, { lat: 18.000, lng: 79.592 });
    expect(east).toBeCloseTo(90, 0);
  });
});

describe('GPS Noise Filter & Drift Smoothing', () => {
  it('suppresses stationary jitter under 3 meters when signal is good', () => {
    const s1 = filterGpsSample(null, { lat: 18.00052, lng: 79.59064, acc: 8 });
    const s2 = filterGpsSample(s1, { lat: 18.00053, lng: 79.590645, acc: 9 });
    expect(s1.quality).toBe('good');
    expect(s2.quality).toBe('good');
    expect(s2.lat).toBe(s1.lat);
    expect(s2.lng).toBe(s1.lng);
  });

  it('suppresses brief (<8s) coarse spikes >25m from a tight lock without freezing real movement', () => {
    const stable = filterGpsSample(null, { lat: 18.00052, lng: 79.59064, acc: 7, updatedAt: 1000 });
    const transientSpike = filterGpsSample(stable, { lat: 18.00095, lng: 79.5912, acc: 42, updatedAt: 2500 });
    expect(transientSpike.quality).toBe('weak');
    expect(transientSpike.lat).toBe(stable.lat);
    expect(transientSpike.lng).toBe(stable.lng);

    // Genuine walk >=8s later with normal mobile 38m GNSS accuracy MUST update position instead of freezing forever
    const walkedLater = filterGpsSample(transientSpike, { lat: 18.00145, lng: 79.59125, acc: 38, updatedAt: 11000 });
    expect(walkedLater.lat).toBeCloseTo(18.00145, 5);
    expect(walkedLater.lng).toBeCloseTo(79.59125, 5);

    // Initial coarse lock must immediately yield when a sharper fix arrives anywhere on campus
    const initialCoarse = filterGpsSample(null, { lat: 17.99876, lng: 79.58955, acc: 48, updatedAt: 1000 });
    const sharperFix = filterGpsSample(initialCoarse, { lat: 18.00095, lng: 79.59088, acc: 26, updatedAt: 3000 });
    expect(sharperFix.lat).toBeCloseTo(18.00095, 5);
    expect(sharperFix.lng).toBeCloseTo(79.59088, 5);
  });

  it('accepts genuine walking displacement >= 3m with accurate GPS and stamps updatedAt', () => {
    const s1 = filterGpsSample(null, { lat: 18.00052, lng: 79.59064, acc: 6 });
    const walked = filterGpsSample(s1, { lat: 18.00062, lng: 79.59064, acc: 6 });
    expect(walked.quality).toBe('good');
    expect(walked.lat).toBeCloseTo(18.00062, 6);
    expect(typeof walked.updatedAt).toBe('number');
  });

  it('enforces strict KMC campus geofence boundaries including full southern OSM road perimeter', () => {
    expect(isInsideKmcCampus(18.00095, 79.59088)).toBe(true);
    expect(isInsideKmcCampus(17.99876, 79.58955)).toBe(true);
    expect(isInsideKmcCampus(17.9967, 79.5895)).toBe(true);
    expect(isInsideKmcCampus(17.985, 79.590)).toBe(false);
    expect(isInsideKmcCampus(17.385, 78.4867)).toBe(false);
  });

  it('includes present-day KMC Skill Center footprint and walkable route', () => {
    const skillBldg = KMC_CAMPUS_BUILDINGS_GEOJSON.features.find(
      (f) => f.properties.name === 'KMC Skill Center'
    );
    expect(skillBldg).toBeDefined();
    const route = computeInAppCampusRoute(
      { lat: 17.99876, lng: 79.58955 },
      { lat: 18.00228, lng: 79.59122 },
      'KMC Skill Center & Simulation Lab'
    );
    expect(route.totalMeters).toBeGreaterThan(350);
    expect(route.path.length).toBeGreaterThanOrEqual(4);
  });

  it('round-trips Overview coordinates 1:1 without edge clamping distortion', () => {
    const bounds = {
      minLat: 17.9966,
      maxLat: 18.0046,
      minLng: 79.587,
      maxLng: 79.5946,
      latSpan: 0.008,
      lngSpan: 0.0076,
    };
    const pts = [
      { xRatio: 0.02, yRatio: 0.03 },
      { xRatio: 0.5, yRatio: 0.5 },
      { xRatio: 0.98, yRatio: 0.96 },
    ];
    for (const pt of pts) {
      const geo = unprojectPercentToLatLng(pt.xRatio, pt.yRatio, bounds);
      const back = projectLatLngToPercent(geo.lat, geo.lng, bounds);
      expect(back.xPct).toBeCloseTo(pt.xRatio * 100, 6);
      expect(back.yPct).toBeCloseTo(pt.yRatio * 100, 6);
    }
  });

  it('rejects ±2000m coarse fixes from overriding real GNSS locks or claiming On KMC Campus', () => {
    const validLock15m = filterGpsSample(null, {
      lat: 18.00052,
      lng: 79.59064,
      acc: 15,
      updatedAt: 1000,
    });
    const delayedCoarse = filterGpsSample(validLock15m, {
      lat: 17.999,
      lng: 79.589,
      acc: 2000,
      updatedAt: (validLock15m.updatedAt ?? 1000) + 95000,
    });
    expect(delayedCoarse.lat).toBeCloseTo(18.00052, 5);
    expect(delayedCoarse.acc).toBe(15);

    const anchor = { lat: 18.0008, lng: 79.5907 };
    const gate = { lat: 17.99876, lng: 79.58955 };

    const coarseInsideKmc = classifyGpsPosition(
      { lat: 18.0005, lng: 79.5906, acc: 2000 },
      null,
      anchor,
      gate,
      false
    );
    expect(coarseInsideKmc.source).toBe('gps_coarse_approximate');

    const coarseAllowedBasic = classifyGpsPosition(
      { lat: 18.0005, lng: 79.5906, acc: 2000 },
      null,
      anchor,
      gate,
      true
    );
    expect(coarseAllowedBasic.source).toBe('gps_coarse_approximate');

    const coarseFarOffCampus = classifyGpsPosition(
      { lat: 17.385, lng: 78.4867, acc: 2000 },
      null,
      anchor,
      gate,
      true
    );
    expect(coarseFarOffCampus.source).toBe('gps_off_campus_preview');

    const manualIndoor = classifyGpsPosition(null, null, anchor, gate, false, {
      lat: 18.00222,
      lng: 79.59153,
      label: 'Kakatiya Auditorium',
    });
    expect(manualIndoor.source).toBe('manual_anchor');
    expect(manualIndoor.lat).toBeCloseTo(18.00222, 5);
  });

  it('smooths compass headings across 0/360 and extracts Chrome/Safari headings', () => {
    const wrapped = smoothHeadingDegrees(355, 5, 0.5);
    expect(wrapped < 2 || wrapped > 358).toBe(true);

    expect(extractCompassHeading({ alpha: 270, absolute: true }, 0)).toBe(90);
    expect(extractCompassHeading({ alpha: 270, absolute: true }, 90)).toBe(180);
    expect(extractCompassHeading({ alpha: 270, absolute: false }, 0)).toBeNull();
    expect(extractCompassHeading({ webkitCompassHeading: 135 }, 0)).toBe(135);
    expect(extractCompassHeading({ webkitCompassHeading: 90 }, 90)).toBe(90);
  });
});
