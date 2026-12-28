import { describe, expect, it } from 'vitest';
import {
  classifyGpsPosition,
  extractCompassHeading,
  filterGpsSample,
  isInsideKmcCampus,
  isInsideVisualKmcCampus,
  projectLatLngToPercent,
  smoothHeadingDegrees,
  unprojectPercentToLatLng,
} from '../../src/hooks/useCampusNavigation';
import {
  bearingDegrees,
  computeInAppCampusRoute,
  computeSafeInAppCampusRoute,
  isNavigableCampusOrigin,
  nearestCampusNodeDistanceMeters,
  projectPointToNearestRoadSegment,
} from '../../src/utils/campusRouter';
import { KMC_CLICKABLE_BUILDING_TAGS } from '../../src/data/kmcCampusGeoJson';

describe('Outdoor KMC Campus Router', () => {
  it('routes Main Gate -> Skill Center via Central Park Loop and avoids blocked West Campus Ave', () => {
    const route = computeInAppCampusRoute(
      { lat: 17.99876, lng: 79.58955 },
      { lat: 18.00222, lng: 79.59143 },
      'KMC Skill Center'
    );
    expect(route.path.length).toBeGreaterThanOrEqual(4);
    expect(route.totalMeters).toBeGreaterThan(350);
    expect(route.walkMinutes).toBeGreaterThanOrEqual(4);
    expect(route.steps[0].instruction).toMatch(/Head|Walk/);
    // Must detour through Central Park Loop rather than cutting straight up blocked West Campus Ave
    expect(
      route.path.some((p) => p.lng > 79.5901 && p.lat >= 17.9997 && p.lat <= 18.0012)
    ).toBe(true);
  });

  it('computes compass bearing and round-trips overview coordinates 1:1', () => {
    expect(bearingDegrees({ lat: 18.0, lng: 79.59 }, { lat: 18.002, lng: 79.59 })).toBeCloseTo(0, 0);
    expect(bearingDegrees({ lat: 18.0, lng: 79.59 }, { lat: 18.0, lng: 79.592 })).toBeCloseTo(90, 0);

    const bounds = {
      minLat: 17.9966,
      maxLat: 18.0046,
      minLng: 79.587,
      maxLng: 79.5946,
      latSpan: 0.008,
      lngSpan: 0.0076,
    };
    for (const pt of [
      { xRatio: 0.02, yRatio: 0.03 },
      { xRatio: 0.5, yRatio: 0.5 },
      { xRatio: 0.98, yRatio: 0.96 },
    ]) {
      const geo = unprojectPercentToLatLng(pt.xRatio, pt.yRatio, bounds);
      const back = projectLatLngToPercent(geo.lat, geo.lng, bounds);
      expect(back.xPct).toBeCloseTo(pt.xRatio * 100, 6);
      expect(back.yPct).toBeCloseTo(pt.yRatio * 100, 6);
    }
  });

  it('enforces campus geofence and blocks routing from outside adjacent neighborhoods', () => {
    for (const [lat, lng] of [
      [18.00095, 79.59088],
      [17.99742, 79.58867],
      [18.00368, 79.59065],
      [17.99884, 79.58923],
      [17.99910, 79.58895],
    ]) {
      expect(isInsideKmcCampus(lat, lng)).toBe(true);
    }
    expect(isInsideVisualKmcCampus(17.99595, 79.59215)).toBe(true);
    expect(isNavigableCampusOrigin({ lat: 17.99742, lng: 79.58867 })).toBe(true);

    const gateRoute = computeSafeInAppCampusRoute(
      { lat: 17.99742, lng: 79.58867 },
      { lat: 18.00222, lng: 79.59143 },
      'KMC Skill Center'
    );
    expect(gateRoute).not.toBeNull();
    expect(gateRoute!.path.length).toBeGreaterThanOrEqual(4);

    for (const outside of [
      { lat: 17.99785, lng: 79.5871 }, // SW outside (KIA Showroom)
      { lat: 17.9981, lng: 79.5884 },  // BSNL / SW non-KMC block
      { lat: 18.0014, lng: 79.59375 }, // East 80ft houses
      { lat: 17.99595, lng: 79.59215 }, // SE MGMSS tract (no campus route yet)
      { lat: 17.385, lng: 78.4867 },   // Distant off-campus city
    ]) {
      expect(isInsideKmcCampus(outside.lat, outside.lng)).toBe(false);
      expect(
        computeSafeInAppCampusRoute(outside, { lat: 18.00122, lng: 79.59106 }, 'Main Building')
      ).toBeNull();
    }
  });

  it('routes from Main Gate apex to exact red-X building entrances with concise steps', () => {
    const gateApex = { lat: 17.9975703, lng: 79.5887762 };
    const findTag = (name: string) =>
      KMC_CLICKABLE_BUILDING_TAGS.find((b) => b.name === name)!;

    // All 16/16 navigable building tags sit within 2m of a connected road node (MGMSS stays non-navigable)
    for (const b of KMC_CLICKABLE_BUILDING_TAGS) {
      if (b.name.includes('MGMSS')) {
        expect(isInsideKmcCampus(b.latitude, b.longitude)).toBe(false);
        continue;
      }
      expect(
        nearestCampusNodeDistanceMeters({ lat: b.latitude, lng: b.longitude })
      ).toBeLessThanOrEqual(2);
    }

    // KMC Cricket Ground stays straight along Boys Hostel Perimeter Road (no oval track detour)
    const cricketTag = findTag('KMC Cricket Ground');
    expect(cricketTag.latitude).toBeCloseTo(18.002721, 5);
    expect(cricketTag.longitude).toBeCloseTo(79.591042, 5);
    const cricket = computeSafeInAppCampusRoute(
      gateApex,
      { lat: cricketTag.latitude, lng: cricketTag.longitude },
      'KMC Cricket Ground'
    )!;
    expect(cricket.totalMeters).toBeLessThan(835);
    expect(cricket.path.some((p) => Math.abs(p.lat - 18.003432) < 0.00005)).toBe(false);

    // Boys & Rayudu Hostel stops at west entrance (n8186042819), no north overshoot or grass cut
    const boysTag = findTag('Boys & Rayudu Hostel');
    expect(boysTag.latitude).toBeCloseTo(18.001901, 5);
    expect(boysTag.longitude).toBeCloseTo(79.592445, 5);
    const boys = computeSafeInAppCampusRoute(
      gateApex,
      { lat: boysTag.latitude, lng: boysTag.longitude },
      'Boys & Rayudu Hostel'
    )!;
    expect(boys.totalMeters).toBeLessThan(760);
    expect(boys.path.some((p) => p.lat > 18.0022)).toBe(false);

    const nri = computeSafeInAppCampusRoute(
      gateApex,
      { lat: findTag('NRI Alumni Auditorium').latitude, lng: findTag('NRI Alumni Auditorium').longitude },
      'NRI Alumni Auditorium'
    )!;
    expect(nri.totalMeters).toBeLessThan(340);
    expect(nri.steps.length).toBeLessThanOrEqual(3);
    expect(nri.steps[0].instruction).not.toMatch(/Main Gate Plaza/i);

    const main = computeSafeInAppCampusRoute(
      gateApex,
      { lat: findTag('Main Building').latitude, lng: findTag('Main Building').longitude },
      'Main Building'
    )!;
    expect(main.steps.length).toBeLessThanOrEqual(3);

    const pmssy = computeSafeInAppCampusRoute(
      gateApex,
      {
        lat: findTag('KMC Super Speciality Hospital (PMSSY)').latitude,
        lng: findTag('KMC Super Speciality Hospital (PMSSY)').longitude,
      },
      'PMSSY'
    )!;
    expect(pmssy.steps.length).toBeLessThanOrEqual(3);

    // Skill Center uses its south entrance (kmc_north_nw_mid) via outdoor perimeter roads only
    const skillTag = findTag('Skill Center');
    expect(skillTag.latitude).toBeCloseTo(18.00205, 5);
    expect(skillTag.longitude).toBeCloseTo(79.591418, 5);
    const skill = computeSafeInAppCampusRoute(
      gateApex,
      { lat: skillTag.latitude, lng: skillTag.longitude },
      'Skill Center'
    )!;
    expect(skill.steps.length).toBeLessThanOrEqual(7);
    expect(skill.totalMeters).toBeGreaterThan(800);
  });
});

describe('GPS Noise Filter, Classification & Compass Heading', () => {
  it('suppresses jitter and brief coarse spikes while accepting genuine movement', () => {
    const stable = filterGpsSample(null, { lat: 18.00052, lng: 79.59064, acc: 7, updatedAt: 1000 });
    const jitter = filterGpsSample(stable, { lat: 18.00053, lng: 79.590645, acc: 9, updatedAt: 1500 });
    expect(jitter.lat).toBe(stable.lat);
    expect(jitter.lng).toBe(stable.lng);

    const spike = filterGpsSample(stable, { lat: 18.00095, lng: 79.5912, acc: 42, updatedAt: 2500 });
    expect(spike.quality).toBe('weak');
    expect(spike.lat).toBe(stable.lat);

    const walked = filterGpsSample(spike, { lat: 18.00145, lng: 79.59125, acc: 38, updatedAt: 11000 });
    expect(walked.lat).toBeCloseTo(18.00145, 5);
    expect(walked.lng).toBeCloseTo(79.59125, 5);
    expect(typeof walked.updatedAt).toBe('number');

    const initialCoarse = filterGpsSample(null, { lat: 17.99876, lng: 79.58955, acc: 48, updatedAt: 1000 });
    const sharperFix = filterGpsSample(initialCoarse, { lat: 18.00095, lng: 79.59088, acc: 26, updatedAt: 3000 });
    expect(sharperFix.lat).toBeCloseTo(18.00095, 5);
  });

  it('rejects ±2000m coarse fixes and classifies adjacent external & manual anchors accurately', () => {
    const lock15m = filterGpsSample(null, { lat: 18.00052, lng: 79.59064, acc: 15, updatedAt: 1000 });
    const delayedCoarse = filterGpsSample(lock15m, { lat: 17.999, lng: 79.589, acc: 2000, updatedAt: 96000 });
    expect(delayedCoarse.lat).toBeCloseTo(18.00052, 5);
    expect(delayedCoarse.acc).toBe(15);

    const anchor = { lat: 18.0008, lng: 79.5907 };
    const gate = { lat: 17.99742, lng: 79.58867 };

    expect(classifyGpsPosition({ lat: 18.0005, lng: 79.5906, acc: 2000 }, anchor, gate, false).source).toBe(
      'gps_coarse_approximate'
    );
    expect(classifyGpsPosition({ lat: 18.0005, lng: 79.5906, acc: 2000 }, anchor, gate, true).source).toBe(
      'gps_coarse_approximate'
    );
    expect(classifyGpsPosition({ lat: 17.385, lng: 78.4867, acc: 2000 }, anchor, gate, true).source).toBe(
      'gps_off_campus_preview'
    );
    expect(classifyGpsPosition({ lat: 17.9981, lng: 79.5884, acc: 10 }, anchor, gate, false).source).toBe(
      'gps_adjacent_outside'
    );

    const manual = classifyGpsPosition(null, anchor, gate, false, {
      lat: 18.00222,
      lng: 79.59153,
      label: 'Kakatiya Auditorium',
    });
    expect(manual.source).toBe('manual_anchor');
    expect(manual.lat).toBeCloseTo(18.00222, 5);
  });

  it('smooths compass wrap-around and extracts Chrome/Safari headings', () => {
    const wrapped = smoothHeadingDegrees(355, 5, 0.5);
    expect(wrapped < 2 || wrapped > 358).toBe(true);
    expect(extractCompassHeading({ alpha: 270, absolute: true }, 0)).toBe(90);
    expect(extractCompassHeading({ alpha: 270, absolute: true }, 90)).toBe(180);
    expect(extractCompassHeading({ alpha: 270, absolute: false }, 0)).toBeNull();
    expect(extractCompassHeading({ webkitCompassHeading: 135 }, 0)).toBe(135);
  });

  it('tilt-compensates upright phone compass readings without gimbal spikes', () => {
    // Upright facing East (beta = 85°, gamma = 0°) matches flat 90°
    const uprightEast = extractCompassHeading({ alpha: 270, beta: 85, gamma: 0, absolute: true }, 0);
    expect(uprightEast).not.toBeNull();
    expect(uprightEast!).toBeCloseTo(90, 1);

    // Upright exactly vertical (beta = 90°) facing North with slight sideways roll stays smooth
    const uprightNorth = extractCompassHeading({ alpha: 0, beta: 90, gamma: 0, absolute: true }, 0);
    const uprightRolled = extractCompassHeading({ alpha: 0, beta: 90, gamma: 15, absolute: true }, 0);
    expect(uprightNorth!).toBeCloseTo(0, 1);
    expect(uprightRolled!).toBeCloseTo(345, 1);

    // Missing beta/gamma falls back cleanly to flat 360 - alpha + screenAngle
    expect(extractCompassHeading({ alpha: 180, beta: null, gamma: null, absolute: true }, 0)).toBe(180);
  });

  it('snaps near-road GPS points onto the closest campus road segment', () => {
    const offRoadGate = { lat: 17.99742, lng: 79.58870 };
    const snap = projectPointToNearestRoadSegment(offRoadGate, 20);
    expect(snap.snapped).toBe(true);
    expect(snap.distanceMeters).toBeLessThan(15);
    expect(Number.isFinite(snap.roadBearingDeg)).toBe(true);

    const farOutside = projectPointToNearestRoadSegment({ lat: 17.95, lng: 79.55 }, 14);
    expect(farOutside.snapped).toBe(false);
  });
});
