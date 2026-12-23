import { describe, expect, it } from 'vitest';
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

describe('Indoor Building Navigation & BluePrints', () => {
  it('enforces Skill Center wall/stair continuity, 3D floor stacking, and stairs-before-lift ranking', () => {
    for (const poi of SKILL_CENTER_ROOM_POIS) {
      expect(isInsideRing(poi.lng, poi.lat, SKILL_CENTER_OUTLINE_RING)).toBe(true);
    }
    expect(SKILL_CENTER_NAV_NODES.some((n) => n.id === 'sc-g-stair-br')).toBe(false);

    // Outdoor -> 2F Lec 4 must climb via Lift -> 1F Right Corridor -> Back-Right Stairs
    const lec4 = SKILL_CENTER_DESTINATIONS.find((d) => d.id === 'poi-2-lec4')!;
    const lec4Options = computeHybridIndoorRouteOptions({ lat: 17.99876, lng: 79.58955 }, lec4, 0);
    expect(lec4Options.length).toBeGreaterThanOrEqual(3);
    expect(lec4Options[0].viaShafts).not.toContain('main-lift');
    expect(lec4Options[lec4Options.length - 1].viaShafts).toContain('main-lift');
    for (const opt of lec4Options) {
      expect(opt.viaShafts[opt.viaShafts.length - 1]).toBe('stair-br');
    }

    // Skill Lab (2F) -> Lecture Hall 3 (2F) exits via 1F left corridor rather than crossing 2F partition wall
    const lec3 = SKILL_CENTER_DESTINATIONS.find((d) => d.id === 'poi-2-lec3')!;
    const skillLab = SKILL_CENTER_DESTINATIONS.find((d) => d.id === 'poi-2-skilllab')!;
    const labToLec3 = computeHybridIndoorRoute({ lat: skillLab.lat, lng: skillLab.lng }, lec3, 2);
    expect(labToLec3.indoorNodeIds).toContain('sc-1-stair-bl');
    expect(labToLec3.indoorNodeIds).toContain('sc-2-stair-bl');
    expect(labToLec3.floorPaths[2].length).toBe(2);

    // Entrance (G) -> Skill Lab (2F) ranks stairs before Working Lift and extrudes stair flights
    const labOptions = computeHybridIndoorRouteOptions({ lat: 18.00211, lng: 79.59143 }, skillLab, 0);
    const labOptionIds = labOptions.map((o) => o.optionId);
    expect(labOptionIds).toContain('stair-fr');
    expect(labOptionIds).toContain('stair-fl');
    expect(labOptionIds).not.toContain('stair-bl');
    expect(labOptions[0].isFastest).toBe(true);
    expect(labOptions[labOptions.length - 1].optionId).toBe('main-lift');
    expect(buildVerticalRouteExtrusions(labOptions[0].transitions).length).toBeGreaterThanOrEqual(10);

    expect(FLOOR_ELEVATION_CONFIG[0].baseM).toBe(0);
    expect(FLOOR_ELEVATION_CONFIG[1].baseM).toBeGreaterThan(FLOOR_ELEVATION_CONFIG[0].baseM);
    expect(FLOOR_ELEVATION_CONFIG[2].baseM).toBeGreaterThan(FLOOR_ELEVATION_CONFIG[1].baseM);
    expect(Object.keys(SKILL_CENTER_STAIR_FLIGHTS)).toEqual(['stair-fl', 'stair-fr', 'stair-bl', 'stair-br']);

    // Same-floor Canteen returns a single direct route
    const canteen = SKILL_CENTER_DESTINATIONS.find((d) => d.id === 'poi-g-canteen')!;
    const canteenOptions = computeHybridIndoorRouteOptions({ lat: 17.99876, lng: 79.58955 }, canteen, 0);
    expect(canteenOptions).toHaveLength(1);
    expect(canteenOptions[0].viaShafts).toEqual([]);
  });

  it('builds KMC Main Building Ground Floor Only blueprint with 8 courtyards and full destination routing', () => {
    expect(INDOOR_BUILDINGS['kmc-main-bldg'].supportedFloors).toEqual([0]);
    expect(MAIN_BLDG_COURTYARD_HOLES.length).toBe(8);
    expect(MAIN_BLDG_GROUND_BLUEPRINT.floorSlabHoles?.length).toBe(8);
    expect(MAIN_BLDG_GROUND_BLUEPRINT.wallPolygons.length).toBeGreaterThanOrEqual(200);

    for (const poi of MAIN_BLDG_ROOM_POIS) {
      expect(poi.floor).toBe(0);
      expect(isPointNearMainBldg(poi.lat, poi.lng)).toBe(true);
    }
    const nodeMap = new Map(MAIN_BLDG_NAV_NODES.map((n) => [n.id, n]));
    for (const edge of MAIN_BLDG_NAV_EDGES) {
      const a = nodeMap.get(edge.from)!;
      const b = nodeMap.get(edge.to)!;
      expect(isPointNearMainBldg((a.lat + b.lat) / 2, (a.lng + b.lng) / 2)).toBe(true);
    }

    for (const dest of MAIN_BLDG_DESTINATIONS) {
      const routes = computeHybridIndoorRouteOptions({ lat: 17.99876, lng: 79.58955 }, dest, 0);
      expect(routes.length).toBeGreaterThanOrEqual(1);
      expect(routes[0].buildingId).toBe('kmc-main-bldg');
    }

    // Closed bridge & removed rooms enforced; dual Academic doors & Sweepers reachable
    expect(MAIN_BLDG_NAV_NODES.some((n) => n.id === 'mb-g-cc-h4n')).toBe(false);
    expect(MAIN_BLDG_DESTINATIONS.some((d) => d.id === 'poi-mb-vp-office')).toBe(false);
    expect(
      MAIN_BLDG_NAV_EDGES.some(
        (e) =>
          (e.from === 'mb-g-cc-h8e' && e.to === 'mb-g-cc-h4e') ||
          (e.from === 'mb-g-cc-h4e' && e.to === 'mb-g-cc-h8e')
      )
    ).toBe(false);

    // Cross-building Principal Office -> Skill Lab exits through Way to Skill Center (NW Exit)
    const skillLab = SKILL_CENTER_DESTINATIONS.find((d) => d.id === 'poi-2-skilllab')!;
    const principalOffice = MAIN_BLDG_DESTINATIONS.find((d) => d.id === 'poi-mb-principal')!;
    const crossRoute = computeHybridIndoorRoute(
      { lat: principalOffice.lat, lng: principalOffice.lng },
      skillLab,
      0
    );
    expect(crossRoute.steps[0].instruction).toMatch(/Way to Skill Center \(NW Exit\)/i);
  });

  it('configures Sports Auditorium Ground Floor Only and prioritizes Main Entrance', () => {
    expect(INDOOR_BUILDINGS['kmc-sports-auditorium'].supportedFloors).toEqual([0]);
    expect(SPORTS_AUDITORIUM_NAV_EDGES.length).toBeGreaterThanOrEqual(15);
    expect(SPORTS_AUDITORIUM_OUTER_RING.length).toBe(5);

    for (const poi of SPORTS_AUDITORIUM_ROOM_POIS) {
      expect(poi.floor).toBe(0);
      expect(isPointInsideSportsAuditorium(poi.lat, poi.lng)).toBe(true);
    }
    for (const node of SPORTS_AUDITORIUM_NAV_NODES) {
      expect(isPointInsideSportsAuditorium(node.lat, node.lng)).toBe(true);
    }

    const stage = SPORTS_AUDITORIUM_DESTINATIONS.find((d) => d.id === 'poi-sa-stage')!;
    const stageOptions = computeHybridIndoorRouteOptions({ lat: 18.00222, lng: 79.59143 }, stage, 0);
    expect(stageOptions.length).toBeGreaterThanOrEqual(2);
    expect(stageOptions[0].optionId).toBe('main-entrance');
    expect(stageOptions[0].isFastest).toBe(true);
  });
});

