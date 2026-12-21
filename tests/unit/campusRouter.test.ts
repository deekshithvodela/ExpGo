import { describe, expect, it } from 'vitest';
import {
  KMC_BUILDING_LABELS_GEOJSON,
  KMC_CAMPUS_BUILDINGS_GEOJSON,
  KMC_CAMPUS_ROADS_GEOJSON,
  KMC_CAMPUS_SIGNAGE_GEOJSON,
  KMC_CAMPUS_TREES_META,
  KMC_CAMPUS_TREE_CANOPIES_LOWER_GEOJSON,
  KMC_CAMPUS_TREE_CANOPIES_UPPER_GEOJSON,
  KMC_CAMPUS_TREE_TRUNKS_GEOJSON,
  KMC_CAMPUS_TURF_GEOJSON,
  KMC_NAVIGABLE_CAMPUS_POLYGON,
  KMC_ROAD_EDGES,
  KMC_ROAD_NODES,
  KMC_VISUAL_CAMPUS_POLYGON,
} from '../../src/data/kmcCampusGeoJson';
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
} from '../../src/utils/campusRouter';
import {
  FLOOR_ELEVATION_CONFIG,
  INDOOR_BUILDINGS,
  MAIN_BLDG_DESTINATIONS,
  MAIN_BLDG_NAV_EDGES,
  MAIN_BLDG_NAV_NODES,
  MAIN_BLDG_ROOM_POIS,
  SKILL_CENTER_DESTINATIONS,
  SKILL_CENTER_NAV_NODES,
  SKILL_CENTER_OUTLINE_RING,
  SKILL_CENTER_ROOM_POIS,
  SKILL_CENTER_STAIR_FLIGHTS,
  SPORTS_AUDITORIUM_DESTINATIONS,
  SPORTS_AUDITORIUM_NAV_EDGES,
  SPORTS_AUDITORIUM_NAV_NODES,
  SPORTS_AUDITORIUM_OUTER_RING,
  SPORTS_AUDITORIUM_ROOM_POIS,
  buildVerticalRouteExtrusions,
  isPointInsideSportsAuditorium,
  isPointNearMainBldg,
} from '../../src/data/kmcIndoorVenues';
import {
  MAIN_BLDG_COURTYARD_HOLES,
  MAIN_BLDG_GROUND_BLUEPRINT,
} from '../../src/data/kmcMainBldgIndoor';
import { computeHybridIndoorRoute, computeHybridIndoorRouteOptions } from '../../src/utils/indoorRouter';

function isInsideRing(lng: number, lat: number, ring: ReadonlyArray<readonly [number, number]>): boolean {
  let inside = false;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    if ((y1 > lat) !== (y2 > lat) && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1 || 1e-12) + x1) {
      inside = !inside;
    }
  }
  return inside;
}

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

  it('enforces strict KMC campus navigable & visual polygons excluding external neighborhoods', () => {
    expect(isInsideKmcCampus(18.00095, 79.59088)).toBe(true);
    expect(isInsideKmcCampus(17.99742, 79.58867)).toBe(true); // Main Gate (NH-563 Inward/Outward fork)
    expect(isInsideKmcCampus(18.00368, 79.59065)).toBe(true); // KMC Cricket Ground
    expect(isInsideKmcCampus(17.99785, 79.58710)).toBe(false); // KIA Showroom (outside)
    expect(isInsideKmcCampus(17.9967, 79.5895)).toBe(false); // Outside across NH-563
    expect(isInsideKmcCampus(17.985, 79.590)).toBe(false);
    expect(isInsideKmcCampus(17.385, 78.4867)).toBe(false);
    expect(isInsideVisualKmcCampus(17.99595, 79.59215)).toBe(true); // SE New Multi-Speciality Hospital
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

  it('includes collision-checked 3D Ashoka & Neem tree canopies beside Sports Auditorium', () => {
    expect(KMC_CAMPUS_TREES_META.length).toBeGreaterThanOrEqual(8);
    expect(KMC_CAMPUS_TREE_TRUNKS_GEOJSON.features.length).toBe(KMC_CAMPUS_TREES_META.length);
    expect(KMC_CAMPUS_TREE_CANOPIES_LOWER_GEOJSON.features.length).toBe(KMC_CAMPUS_TREES_META.length);
    expect(KMC_CAMPUS_TREE_CANOPIES_UPPER_GEOJSON.features.length).toBe(KMC_CAMPUS_TREES_META.length);

    for (const feat of KMC_CAMPUS_TREE_CANOPIES_LOWER_GEOJSON.features) {
      expect(feat.geometry.coordinates[0].length).toBeGreaterThanOrEqual(10);
      expect(feat.properties.height).toBeGreaterThan(feat.properties.base);
    }
  });

  it('keeps all Skill Center indoor POIs inside the notched 8-vertex footprint and obeys wall/stair continuity', () => {
    for (const poi of SKILL_CENTER_ROOM_POIS) {
      expect(isInsideRing(poi.lng, poi.lat, SKILL_CENTER_OUTLINE_RING)).toBe(true);
    }
    expect(SKILL_CENTER_NAV_NODES.some((n) => n.id === 'sc-g-stair-br')).toBe(false);

    // Outdoor -> 2F Lecture Hall 4 MUST route via Lift -> 1F Right Corridor -> Back-Right Stairs (1F->2F), never skipping walls
    const lec4 = SKILL_CENTER_DESTINATIONS.find((d) => d.id === 'poi-2-lec4')!;
    const routeToLec4 = computeHybridIndoorRoute({ lat: 17.99876, lng: 79.58955 }, lec4, 0);
    expect(routeToLec4.outdoorPath.length).toBeGreaterThanOrEqual(3);
    expect(routeToLec4.indoorNodeIds).toContain('sc-1-stair-br');
    expect(routeToLec4.indoorNodeIds).toContain('sc-2-stair-br');
    expect(routeToLec4.indoorNodeIds).not.toContain('sc-2-stair-fr');
    expect(routeToLec4.floorPaths[1].length).toBeGreaterThanOrEqual(1);
    expect(routeToLec4.floorPaths[2].length).toBeGreaterThanOrEqual(1);

    // Skill Lab (2F) -> Lecture Hall 3 (2F) MUST exit down through 1F left corridor (never crossing 2F left partition wall)
    const lec3 = SKILL_CENTER_DESTINATIONS.find((d) => d.id === 'poi-2-lec3')!;
    const skillLabPos = SKILL_CENTER_DESTINATIONS.find((d) => d.id === 'poi-2-skilllab')!;
    const labToLec3 = computeHybridIndoorRoute(
      { lat: skillLabPos.lat, lng: skillLabPos.lng },
      lec3,
      2
    );
    expect(labToLec3.indoorNodeIds).toContain('sc-1-stair-bl');
    expect(labToLec3.indoorNodeIds).toContain('sc-2-stair-bl');
    expect(labToLec3.floorPaths[2].length).toBe(2); // Two separate segments on 2F — zero cross-wall line

    // Entrance (G) -> Skill Lab (2F) prioritizes stairs over Working Lift by default, while keeping Lift last
    const routeToLab = computeHybridIndoorRoute({ lat: 18.00211, lng: 79.59143 }, skillLabPos, 0);
    expect(routeToLab.viaShafts[0]).toMatch(/^stair-/);
    expect(routeToLab.transitions.length).toBe(1);
    expect(buildVerticalRouteExtrusions(routeToLab.transitions).length).toBeGreaterThanOrEqual(10);

    // True stacked 3D floor heights: G < 1F < 2F and stair flight definitions present
    expect(FLOOR_ELEVATION_CONFIG[0].baseM).toBe(0);
    expect(FLOOR_ELEVATION_CONFIG[1].baseM).toBeGreaterThan(FLOOR_ELEVATION_CONFIG[0].baseM);
    expect(FLOOR_ELEVATION_CONFIG[2].baseM).toBeGreaterThan(FLOOR_ELEVATION_CONFIG[1].baseM);
    expect(Object.keys(SKILL_CENTER_STAIR_FLIGHTS)).toEqual(['stair-fl', 'stair-fr', 'stair-bl', 'stair-br']);

    // Multi-route options for Skill Lab (2F) MUST offer stairs first and Working Lift strictly LAST
    const labOptions = computeHybridIndoorRouteOptions({ lat: 18.00211, lng: 79.59143 }, skillLabPos, 0);
    const labOptionIds = labOptions.map((o) => o.optionId);
    expect(labOptionIds).toContain('main-lift');
    expect(labOptionIds).toContain('stair-fr');
    expect(labOptionIds).toContain('stair-fl');
    expect(labOptionIds).not.toContain('stair-bl');
    expect(labOptions[0].viaShafts).not.toContain('main-lift');
    expect(labOptions[labOptions.length - 1].optionId).toBe('main-lift');
    expect(labOptions[0].isFastest).toBe(true);

    // Multi-route options for Lec Hall 4 (2F) from outdoor must put stairs first & Lift+Stairs BR last
    const lec4Options = computeHybridIndoorRouteOptions({ lat: 17.99876, lng: 79.58955 }, lec4, 0);
    expect(lec4Options.length).toBeGreaterThanOrEqual(3);
    expect(lec4Options[0].viaShafts).not.toContain('main-lift');
    expect(lec4Options[lec4Options.length - 1].viaShafts).toContain('main-lift');
    for (const opt of lec4Options) {
      expect(opt.viaShafts[opt.viaShafts.length - 1]).toBe('stair-br');
    }

    // Same-floor Canteen (G) returns single direct route option
    const canteen = SKILL_CENTER_DESTINATIONS.find((d) => d.id === 'poi-g-canteen')!;
    const canteenOptions = computeHybridIndoorRouteOptions({ lat: 17.99876, lng: 79.58955 }, canteen, 0);
    expect(canteenOptions.length).toBe(1);
    expect(canteenOptions[0].viaShafts).toEqual([]);
  });

  it('excludes blocked West Campus Avenue stretch and routes Main Gate -> Skill Center via Central Park Loop', () => {
    const hasBlockedEdge = KMC_ROAD_EDGES.some(
      ([a, b]) =>
        (a === 'n2076427386' && b === 'n2840154520') ||
        (a === 'n2840154520' && b === 'n2076427386')
    );
    expect(hasBlockedEdge).toBe(false);

    const routeToSkillCenter = computeInAppCampusRoute(
      { lat: 17.99876, lng: 79.58955 },
      { lat: 18.00222, lng: 79.59143 },
      'KMC Skill Center'
    );
    // Route MUST detour through Main Campus Ave / Central Park Loop (lng > 79.5900), never cutting straight up blocked West Campus Ave
    const hitsCentralPark = routeToSkillCenter.path.some((p) => p.lng > 79.5901 && p.lat >= 17.9997 && p.lat <= 18.0012);
    expect(hitsCentralPark).toBe(true);

    const skillCenterBldg = KMC_CAMPUS_BUILDINGS_GEOJSON.features.find(
      (f) => f.properties.name === 'KMC Skill Center'
    );
    expect(skillCenterBldg?.properties.color).toBe('#dcd0bc');
  });

  it('builds KMC Main Building Ground Floor Only blueprint strictly per sketch with enclosed walls & 8 courtyards', () => {
    const mainBldgCfg = INDOOR_BUILDINGS['kmc-main-bldg'];
    expect(mainBldgCfg.supportedFloors).toEqual([0]);
    expect(MAIN_BLDG_COURTYARD_HOLES.length).toBe(8);
    expect(MAIN_BLDG_GROUND_BLUEPRINT.floorSlabHoles?.length).toBe(8);
    expect(MAIN_BLDG_GROUND_BLUEPRINT.wallPolygons.length).toBeGreaterThanOrEqual(200);

    // Every POI and walkable corridor node sits strictly inside outer hull and outside all 8 courtyard cutouts
    for (const poi of MAIN_BLDG_ROOM_POIS) {
      expect(poi.floor).toBe(0);
      expect(isPointNearMainBldg(poi.lat, poi.lng)).toBe(true);
    }
    const nodeMap = new Map(MAIN_BLDG_NAV_NODES.map((n) => [n.id, n]));
    for (const edge of MAIN_BLDG_NAV_EDGES) {
      const a = nodeMap.get(edge.from)!;
      const b = nodeMap.get(edge.to)!;
      const midLat = (a.lat + b.lat) / 2;
      const midLng = (a.lng + b.lng) / 2;
      expect(isPointNearMainBldg(midLat, midLng)).toBe(true);
    }

    // Deduplicated SE wing labs, separated North Anatomy labs, & Phase 35 North Portico rooms exist
    expect(MAIN_BLDG_DESTINATIONS.some((d) => d.name === 'Dissection Hall')).toBe(true);
    expect(MAIN_BLDG_DESTINATIONS.some((d) => d.name === 'Histology Lab')).toBe(true);
    expect(MAIN_BLDG_DESTINATIONS.some((d) => d.name === 'Hematology Lab')).toBe(true);
    expect(MAIN_BLDG_DESTINATIONS.some((d) => d.name === 'Amphibian Lab')).toBe(true);
    expect(MAIN_BLDG_DESTINATIONS.some((d) => d.name === 'Biochemistry Lab')).toBe(true);
    expect(MAIN_BLDG_DESTINATIONS.some((d) => d.name === 'Biochemistry UG Laboratory')).toBe(true);
    expect(MAIN_BLDG_DESTINATIONS.some((d) => d.name === 'Student Store')).toBe(true);
    expect(MAIN_BLDG_DESTINATIONS.some((d) => d.name === 'Reading Room')).toBe(true);

    // Closed bridge corners between H8 & H4 have no direct shortcut edges
    expect(
      MAIN_BLDG_NAV_EDGES.some(
        (e) =>
          (e.from === 'mb-g-cc-h8e' && e.to === 'mb-g-cc-h4e') ||
          (e.from === 'mb-g-cc-h4e' && e.to === 'mb-g-cc-h8e')
      )
    ).toBe(false);

    // New outdoor campus footpaths exist in graph connecting Main Bldg doors to campus road loops
    expect(
      KMC_ROAD_EDGES.some(
        ([a, b]) =>
          (a === 'kmc_anat_entry_door' && b === 'kmc_anat_loop_jn') ||
          (b === 'kmc_anat_entry_door' && a === 'kmc_anat_loop_jn')
      )
    ).toBe(true);
    expect(
      KMC_ROAD_EDGES.some(
        ([a, b]) =>
          (a === 'kmc_phys_entry_door' && b === 'kmc_phys_loop_jn') ||
          (b === 'kmc_phys_entry_door' && a === 'kmc_phys_loop_jn')
      )
    ).toBe(true);
    expect(
      KMC_ROAD_EDGES.some(
        ([a, b]) =>
          (a === 'kmc_north_nw_mid' && b === 'kmc_north_ne_mid') ||
          (b === 'kmc_north_nw_mid' && a === 'kmc_north_ne_mid')
      )
    ).toBe(true);

    // All Ground Floor destinations are reachable from Main Gate and route strictly through door thresholds
    for (const dest of MAIN_BLDG_DESTINATIONS) {
      const routes = computeHybridIndoorRouteOptions({ lat: 17.99876, lng: 79.58955 }, dest, 0);
      expect(routes.length).toBeGreaterThanOrEqual(1);
      expect(routes[0].buildingId).toBe('kmc-main-bldg');
    }

    const physHall = MAIN_BLDG_DESTINATIONS.find((d) => d.id === 'poi-mb-phys-hall')!;
    const routeToPhysHall = computeHybridIndoorRoute({ lat: 17.99876, lng: 79.58955 }, physHall, 0);
    expect(routeToPhysHall.steps.some((s) => /Physiology Wing Entry/i.test(s.instruction))).toBe(true);

    const vrdl = MAIN_BLDG_DESTINATIONS.find((d) => d.id === 'poi-mb-vrdl')!;
    const vrdlFromNorth = computeHybridIndoorRoute({ lat: 18.00222, lng: 79.59143 }, vrdl, 0);
    expect(vrdlFromNorth.steps.some((s) => /Way to Skill Center/i.test(s.instruction))).toBe(true);

    // Cross-building route: Starting at Principal Office -> Skill Lab (2F) exits through West Corridor & NW Portico
    const skillLab = SKILL_CENTER_DESTINATIONS.find((d) => d.id === 'poi-2-skilllab')!;
    const principalOffice = MAIN_BLDG_DESTINATIONS.find((d) => d.id === 'poi-mb-principal')!;
    const crossRoute = computeHybridIndoorRoute(
      { lat: principalOffice.lat, lng: principalOffice.lng },
      skillLab,
      0
    );
    expect(crossRoute.steps[0].instruction).toMatch(/Way to Skill Center \(NW Exit\)/i);

    // Phase 37 / 44 Main Bldg layout checks: Student Store / Reading Room sealed against H4, dual Academic doors, no VP Office, Sweepers + Anatomy Museum reachable
    expect(MAIN_BLDG_NAV_NODES.some((n) => n.id === 'mb-g-cc-h4n')).toBe(false);
    expect(MAIN_BLDG_NAV_NODES.some((n) => n.id === 'mb-g-door-academic')).toBe(true);
    expect(MAIN_BLDG_NAV_NODES.some((n) => n.id === 'mb-g-door-academic-2')).toBe(true);
    expect(MAIN_BLDG_DESTINATIONS.some((d) => d.id === 'poi-mb-vp-office')).toBe(false);
    expect(MAIN_BLDG_DESTINATIONS.some((d) => d.id === 'poi-mb-sweepers')).toBe(true);
    expect(MAIN_BLDG_DESTINATIONS.some((d) => d.id === 'poi-mb-anat-museum')).toBe(true);
    const sweepersPoi = MAIN_BLDG_DESTINATIONS.find((d) => d.id === 'poi-mb-sweepers')!;
    const routeToSweepers = computeHybridIndoorRoute({ lat: 18.001202, lng: 79.591109 }, sweepersPoi, 0);
    expect(routeToSweepers.steps.length).toBeGreaterThanOrEqual(1);
    expect(routeToSweepers.totalMeters).toBeGreaterThan(20);
    expect(routeToSweepers.indoorNodeIds.length).toBeGreaterThanOrEqual(4);
    expect(
      MAIN_BLDG_NAV_EDGES.some(
        (e) =>
          (e.from === 'mb-g-room-academic' && e.to === 'mb-g-door-academic-2') ||
          (e.to === 'mb-g-room-academic' && e.from === 'mb-g-door-academic-2')
      )
    ).toBe(true);
    expect(
      MAIN_BLDG_NAV_EDGES.some(
        (e) =>
          (e.from === 'mb-g-cc-h4nw' && e.to === 'mb-g-door-student-store') ||
          (e.to === 'mb-g-cc-h4nw' && e.from === 'mb-g-door-student-store')
      )
    ).toBe(true);
    expect(
      MAIN_BLDG_NAV_EDGES.some(
        (e) =>
          (e.from === 'mb-g-cc-h4ne' && e.to === 'mb-g-door-reading-room') ||
          (e.to === 'mb-g-cc-h4ne' && e.from === 'mb-g-door-reading-room')
      )
    ).toBe(true);
    expect(
      MAIN_BLDG_NAV_EDGES.some(
        (e) =>
          (e.from === 'mb-g-cc-foyer-w' && e.to === 'mb-g-door-inward') ||
          (e.to === 'mb-g-cc-foyer-w' && e.from === 'mb-g-door-inward')
      )
    ).toBe(true);
  });

  it('blocks navigation from adjacent external places, keeps uniform styling, labels hospitals & prioritizes Sports Auditorium Main Entrance', () => {
    expect(KMC_NAVIGABLE_CAMPUS_POLYGON.length).toBeGreaterThanOrEqual(10);
    expect(KMC_VISUAL_CAMPUS_POLYGON.length).toBeGreaterThanOrEqual(10);
    expect(KMC_BUILDING_LABELS_GEOJSON.features.length).toBeGreaterThanOrEqual(15);

    // No Central Jail or prison wording anywhere in landmarks/labels/roads
    for (const feat of KMC_CAMPUS_BUILDINGS_GEOJSON.features) {
      expect(feat.properties.name.toLowerCase()).not.toMatch(/jail|prison/);
      expect((feat.properties as Record<string, unknown>).campusScope).toBeUndefined();
    }
    for (const lbl of KMC_BUILDING_LABELS_GEOJSON.features) {
      expect(lbl.properties.label.toLowerCase()).not.toMatch(/jail|prison|outside kmc/);
    }

    // Verified satellite & photo-survey landmarks & both super speciality hospitals are present
    for (const reqName of [
      'Sports Auditorium',
      'NRI Alumni Auditorium',
      'MRU (Multidisciplinary Research Unit)',
      'Post Office',
      'Gymkhana (G) / Student Body Room (1F)',
      'KMC Guest House',
      'District TB Control Office',
      'KMC Super Speciality Hospital (PMSSY)',
      'PMSSY Glass Atrium',
      'Government College of Nursing',
      'Union Bank',
      'Mahatma Gandhi Memorial Super Speciality Hospital (MGMSS)',
      'I ♥ KMC Signage Plinth',
    ]) {
      const feat = KMC_CAMPUS_BUILDINGS_GEOJSON.features.find((f) => f.properties.name === reqName);
      expect(feat).toBeDefined();
    }

    // Cricket Oval & Central Fountain turf layers present alongside 31-deg rectangular grounds
    expect(KMC_CAMPUS_TURF_GEOJSON.features.some((f) => f.properties.kind === 'cricket_oval')).toBe(true);
    expect(KMC_CAMPUS_TURF_GEOJSON.features.some((f) => f.properties.kind === 'fountain')).toBe(true);

    // KMC Guest House & District TB Control Office sit inside navigable KMC polygon (BSNL & KIA still outside)
    expect(isInsideKmcCampus(17.99884, 79.58923)).toBe(true);
    expect(isInsideKmcCampus(17.99910, 79.58895)).toBe(true);
    expect(isInsideKmcCampus(17.99810, 79.58840)).toBe(false);
    expect(isInsideKmcCampus(17.99785, 79.58710)).toBe(false);

    // Only one PMSSY hospital block exists in the west quad (no legacy duplicate Kakatiya/huts)
    expect(
      KMC_CAMPUS_BUILDINGS_GEOJSON.features.some((f) =>
        f.properties.name.includes('Kakatiya Multispeciality')
      )
    ).toBe(false);

    // Government College of Nursing sits accurately at east rel 6132579 (~79.5937, 17.9988) & inside KMC bounds
    const nursingFeat = KMC_CAMPUS_BUILDINGS_GEOJSON.features.find(
      (f) => f.properties.name === 'Government College of Nursing'
    )!;
    const nursingRing = nursingFeat.geometry.coordinates[0];
    const nursingLng = nursingRing.reduce((s, p) => s + p[0], 0) / nursingRing.length;
    const nursingLat = nursingRing.reduce((s, p) => s + p[1], 0) / nursingRing.length;
    expect(nursingLng).toBeCloseTo(79.5937, 3);
    expect(nursingLat).toBeCloseTo(17.9988, 3);
    expect(isInsideKmcCampus(nursingLat, nursingLng)).toBe(true);

    // Post Office relocated to real building across West Campus Ave (way 412371853 ~79.58928, 18.00158)
    const postFeat = KMC_CAMPUS_BUILDINGS_GEOJSON.features.find(
      (f) => f.properties.name === 'Post Office'
    )!;
    const postRing = postFeat.geometry.coordinates[0];
    expect(postRing.reduce((s, p) => s + p[0], 0) / postRing.length).toBeCloseTo(79.58928, 4);
    expect(postRing.reduce((s, p) => s + p[1], 0) / postRing.length).toBeCloseTo(18.00158, 4);

    // KMC Super Speciality Hospital (PMSSY) sits in the upper satellite quad (~79.5876..79.58858, lat >= 17.99985)
    const pmssyFeat = KMC_CAMPUS_BUILDINGS_GEOJSON.features.find(
      (f) => f.properties.name === 'KMC Super Speciality Hospital (PMSSY)'
    )!;
    const pmssyRing = pmssyFeat.geometry.coordinates[0];
    expect(Math.min(...pmssyRing.map((p) => p[1]))).toBeGreaterThanOrEqual(17.99985);
    expect(Math.max(...pmssyRing.map((p) => p[1]))).toBeLessThanOrEqual(18.00070);

    // Crossed-out block between District TB Office & Guest House (District TB Control Office Annex) removed
    expect(
      KMC_CAMPUS_BUILDINGS_GEOJSON.features.some(
        (f) => String(f.properties.name) === 'District TB Control Office Annex'
      )
    ).toBe(false);

    // Removed upper NW diagonal road (way 279824250) & truncated TB lane (way 876535527)
    expect(KMC_ROAD_NODES.some((n) => n.id === 'n8157999435')).toBe(false);
    expect(KMC_ROAD_NODES.some((n) => n.id === 'n2840154384')).toBe(false);
    expect(KMC_ROAD_NODES.some((n) => n.id === 'n_tb_road_end')).toBe(true);
    const tbRoad = KMC_CAMPUS_ROADS_GEOJSON.features.find(
      (f) => Number(f.properties.wayId) === 876535527
    )!;
    expect(tbRoad.geometry.coordinates.length).toBe(2);

    // Phase 43/44/45: MGMSS 24-storey main tower + clean symmetric parking spokes present; demolished jail loops, messy parking traces & Central Park Axial Walk removed
    const mgmssTower = KMC_CAMPUS_BUILDINGS_GEOJSON.features.find(
      (f) => f.properties.name === 'MGMSS 24-Storey Main Tower'
    )!;
    expect(mgmssTower).toBeDefined();
    expect(mgmssTower.properties.height).toBeGreaterThanOrEqual(75);
    for (const removedWid of [414408695, 414408696, 414408699, 876535523, 880028317, 880028319, 880028321, 9900009]) {
      expect(KMC_CAMPUS_ROADS_GEOJSON.features.some((f) => Number(f.properties.wayId) === removedWid)).toBe(false);
    }
    for (const parkingWid of [9900010, 9900011, 9900012, 9900013, 9900014, 9900015, 9900020]) {
      expect(KMC_CAMPUS_ROADS_GEOJSON.features.some((f) => Number(f.properties.wayId) === parkingWid)).toBe(true);
    }
    const iLoveKmcPlinth = KMC_CAMPUS_BUILDINGS_GEOJSON.features.find(
      (f) => f.properties.name === 'I ♥ KMC Signage Plinth'
    )!;
    expect(iLoveKmcPlinth.properties.height).toBeLessThanOrEqual(0.4);
    expect(iLoveKmcPlinth.properties.color).toBe('#1e2227');
    expect(KMC_CAMPUS_SIGNAGE_GEOJSON.features.some((f) => f.properties.name === 'Signage Letter I')).toBe(true);
    expect(KMC_CAMPUS_SIGNAGE_GEOJSON.features.some((f) => f.properties.name.includes('Heart'))).toBe(true);
    expect(KMC_CAMPUS_SIGNAGE_GEOJSON.features.some((f) => f.properties.name.includes('Letter K'))).toBe(true);
    expect(KMC_CAMPUS_SIGNAGE_GEOJSON.features.some((f) => f.properties.name.includes('Letter M'))).toBe(true);
    expect(KMC_CAMPUS_SIGNAGE_GEOJSON.features.some((f) => f.properties.name.includes('Letter C'))).toBe(true);

    // Clean KMC buildings + multi-species trees (46 structures incl. MGMSS 24F tower, zero external clutter) & tight 5-vertex 31° rectangle
    expect(KMC_CAMPUS_BUILDINGS_GEOJSON.features.length).toBe(46);
    const groundsFeat = KMC_CAMPUS_TURF_GEOJSON.features.find((f) => f.properties.kind === 'grounds');
    const turfRing = groundsFeat?.geometry.coordinates[0] ?? [];
    expect(turfRing.length).toBe(5);
    expect(Math.min(...turfRing.map((p) => p[0]))).toBeGreaterThanOrEqual(79.5852);

    // Red-X cleared zones have zero remaining structures
    const allowedSouth = new Set([
      'Union Bank',
      'Government College of Nursing',
      'KMC Guest House',
      'District TB Control Office',
    ]);
    for (const feat of KMC_CAMPUS_BUILDINGS_GEOJSON.features) {
      const ring = feat.geometry.coordinates[0];
      const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
      const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
      const nm = feat.properties.name;
      expect(isInsideVisualKmcCampus(cy, cx)).toBe(true);
      expect(cx >= 79.59312 && cy >= 18.0000).toBe(false);
      if (!allowedSouth.has(nm) && !nm.includes('MGMSS')) {
        expect(cx >= 79.58912 && cy < 17.99890).toBe(false);
      }
    }

    // Wrong red-X hospital spur removed
    expect(KMC_ROAD_NODES.some((n) => n.id.includes('multi_hosp'))).toBe(false);
    expect(
      KMC_CAMPUS_ROADS_GEOJSON.features.some(
        (f) => String(f.properties.name) === 'Multi-Speciality Hospital Approach Road'
      )
    ).toBe(false);

    // Route inside campus works (`Main Gate NH-563` -> `Skill Center`), while outside adjacent blocks have NO route into campus
    expect(isNavigableCampusOrigin({ lat: 17.99742, lng: 79.58867 })).toBe(true);
    const validGateRoute = computeSafeInAppCampusRoute(
      { lat: 17.99742, lng: 79.58867 },
      { lat: 18.00222, lng: 79.59143 },
      'KMC Skill Center'
    );
    expect(validGateRoute).not.toBeNull();
    expect(validGateRoute!.path.length).toBeGreaterThanOrEqual(4);

    for (const outsideOrigin of [
      { lat: 17.99785, lng: 79.58710 }, // KIA Showroom (SW outside)
      { lat: 17.99810, lng: 79.58840 }, // BSNL / SW non-KMC blocks
      { lat: 18.00140, lng: 79.59375 }, // East 80ft houses
      { lat: 17.99595, lng: 79.59215 }, // SE New Hospital (campus route not functional yet)
    ]) {
      expect(
        computeSafeInAppCampusRoute(outsideOrigin, { lat: 18.00122, lng: 79.59106 }, 'Main Building')
      ).toBeNull();
    }

    // Nearby external GPS / manual anchor keeps position as `gps_adjacent_outside` (no cross-boundary route)
    const adjacentOutsideGps = classifyGpsPosition(
      { lat: 17.99810, lng: 79.58840, acc: 10 },
      null,
      { lat: 18.0008, lng: 79.5907 },
      { lat: 17.99742, lng: 79.58867 },
      false
    );
    expect(adjacentOutsideGps.source).toBe('gps_adjacent_outside');

    // Sports Auditorium Ground Floor Only blueprint & Preferred Main Entrance routing
    const audCfg = INDOOR_BUILDINGS['kmc-sports-auditorium'];
    expect(audCfg.supportedFloors).toEqual([0]);
    for (const poi of SPORTS_AUDITORIUM_ROOM_POIS) {
      expect(poi.floor).toBe(0);
      expect(isPointInsideSportsAuditorium(poi.lat, poi.lng)).toBe(true);
    }
    for (const node of SPORTS_AUDITORIUM_NAV_NODES) {
      expect(isPointInsideSportsAuditorium(node.lat, node.lng)).toBe(true);
    }
    expect(SPORTS_AUDITORIUM_NAV_EDGES.length).toBeGreaterThanOrEqual(15);
    expect(SPORTS_AUDITORIUM_OUTER_RING.length).toBe(5);

    const stage = SPORTS_AUDITORIUM_DESTINATIONS.find((d) => d.id === 'poi-sa-stage')!;
    // Even starting near Skill Center (west side), Main Entrance MUST be preferred first over West Colonnade
    const stageOptions = computeHybridIndoorRouteOptions({ lat: 18.00222, lng: 79.59143 }, stage, 0);
    expect(stageOptions.length).toBeGreaterThanOrEqual(2);
    expect(stageOptions[0].optionId).toBe('main-entrance');
    expect(stageOptions[0].isFastest).toBe(true);
  });
});
