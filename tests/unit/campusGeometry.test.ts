import { Box3, Vector3 } from 'three';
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
  KMC_CLICKABLE_BUILDING_TAGS,
  KMC_DROPDOWN_BUILDINGS,
  KMC_NAVIGABLE_CAMPUS_POLYGON,
  KMC_ROAD_EDGES,
  KMC_ROAD_NODES,
  KMC_VISUAL_CAMPUS_POLYGON,
} from '../../src/data/kmcCampusGeoJson';
import { isInsideKmcCampus, isInsideVisualKmcCampus, haversineMeters } from '../../src/hooks/useCampusNavigation';
import { isPointInsidePolygon } from '../../src/utils/campusRouter';
import {
  KMC_JUNCTION_SIGNBOARDS,
  buildJunctionSignboardMesh,
} from '../../src/utils/junctionSignage3dLayer';
import {
  MED_TECH_EXPO_ARCH,
  MED_TECH_EXPO_STALLS,
  NRI_COMPOUND_FENCE_SEGMENTS,
  NRI_COMPOUND_GATES,
  NRI_COMPOUND_POLYGON,
  buildNriCompoundGroup,
} from '../../src/utils/nriCompound3dLayer';
import {
  KMC_TURF_CENTER_LAT,
  KMC_TURF_CENTER_LNG,
  MAP_MAX_ZOOM,
  MAX_PAN_HALF_U_M,
  MAX_PAN_HALF_V_M,
  NAV_3D_MIN_ZOOM,
  OVERVIEW_2D_MIN_ZOOM,
  campusUVToLngLat,
  constrainKmcCenter,
  getCampusPanHalfExtents,
  lngLatToCampusUV,
} from '../../src/utils/campusPanBounds';
import { Matrix4 } from 'three';
import {
  KALA_THORANAM_COORDS,
  KMC_CAMPUS_OVERVIEW_BOUNDS,
  buildKakatiyaThoranamGroup,
  buildThoranamMercatorMatrix,
  buildThoranamVeinAuraGroup,
} from '../../src/utils/thoranam3dLayer';
import {
  HOVERBOARD_ENTER_SPEED_MPS,
  HOVERBOARD_EXIT_SPEED_MPS,
  buildAvatarMercatorMatrix,
  buildDelegateAvatarGroup,
  headingDegToLocalYawRad,
  resolveLocomotionMode,
} from '../../src/utils/delegateAvatar3dLayer';

describe('KMC Campus GeoJSON & Landmark Integrity', () => {
  it('enforces clean campus polygons, required landmarks, and boundary exclusion in one pass', () => {
    expect(KMC_NAVIGABLE_CAMPUS_POLYGON.length).toBeGreaterThanOrEqual(10);
    expect(KMC_VISUAL_CAMPUS_POLYGON.length).toBeGreaterThanOrEqual(10);
    expect(KMC_CAMPUS_BUILDINGS_GEOJSON.features.length).toBe(45);
    expect(KMC_BUILDING_LABELS_GEOJSON.features.length).toBeGreaterThanOrEqual(15);

    const byName = new Map<string, (typeof KMC_CAMPUS_BUILDINGS_GEOJSON.features)[number]>();
    const allowedSouth = new Set([
      'Union Bank',
      'Government College of Nursing',
      'KMC Guest House',
      'District TB Control Office',
    ]);

    for (const feat of KMC_CAMPUS_BUILDINGS_GEOJSON.features) {
      const name = feat.properties.name;
      byName.set(name, feat);
      expect(name.toLowerCase()).not.toMatch(/jail|prison/);
      expect((feat.properties as Record<string, unknown>).campusScope).toBeUndefined();
      expect(name.includes('Kakatiya Multispeciality')).toBe(false);
      expect(name.includes('Kala Thoranam Pier')).toBe(false);
      expect(name).not.toBe('District TB Control Office Annex');

      const ring = feat.geometry.coordinates[0];
      const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
      const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
      expect(isInsideVisualKmcCampus(cy, cx)).toBe(true);
      expect(cx >= 79.59312 && cy >= 18.0).toBe(false);
      if (!allowedSouth.has(name) && !name.includes('MGMSS')) {
        expect(cx >= 79.58912 && cy < 17.9989).toBe(false);
      }
    }

    for (const reqName of [
      'KMC Skill Center',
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
      'MGMSS 24-Storey Main Tower',
      'I ♥ KMC Signage Plinth',
      'KMC Kakatiya Kala Thoranam',
    ]) {
      expect(byName.has(reqName)).toBe(true);
    }

    expect(byName.get('KMC Skill Center')!.properties.color).toBe('#dcd0bc');
    expect(byName.get('MGMSS 24-Storey Main Tower')!.properties.height).toBeGreaterThanOrEqual(75);
    expect(byName.get('I ♥ KMC Signage Plinth')!.properties.height).toBeLessThanOrEqual(0.4);
    expect(byName.get('KMC Kakatiya Kala Thoranam')!.properties.height).toBeLessThanOrEqual(0.3);

    const nursingRing = byName.get('Government College of Nursing')!.geometry.coordinates[0];
    const nursingLat = nursingRing.reduce((s, p) => s + p[1], 0) / nursingRing.length;
    const nursingLng = nursingRing.reduce((s, p) => s + p[0], 0) / nursingRing.length;
    expect(nursingLng).toBeCloseTo(79.5937, 3);
    expect(nursingLat).toBeCloseTo(17.9988, 3);
    expect(isInsideKmcCampus(nursingLat, nursingLng)).toBe(true);

    const pmssyRing = byName.get('KMC Super Speciality Hospital (PMSSY)')!.geometry.coordinates[0];
    expect(Math.min(...pmssyRing.map((p) => p[1]))).toBeGreaterThanOrEqual(17.99985);
    expect(Math.max(...pmssyRing.map((p) => p[1]))).toBeLessThanOrEqual(18.0007);

    for (const lbl of KMC_BUILDING_LABELS_GEOJSON.features) {
      expect(lbl.properties.label.toLowerCase()).not.toMatch(/jail|prison|outside kmc/);
    }
    expect(KMC_BUILDING_LABELS_GEOJSON.features.some((f) => f.properties.label === 'Main Gate Inward')).toBe(true);
    expect(KMC_BUILDING_LABELS_GEOJSON.features.some((f) => f.properties.label === 'Main Gate Outward')).toBe(true);
  });

  it('maintains valid turf, multi-tier trees, signage letters, and road graph exclusions', () => {
    const groundsFeat = KMC_CAMPUS_TURF_GEOJSON.features.find((f) => f.properties.kind === 'grounds');
    const turfRing = groundsFeat?.geometry.coordinates[0] ?? [];
    expect(turfRing.length).toBe(5);
    expect(Math.min(...turfRing.map((p) => p[0]))).toBeGreaterThanOrEqual(79.5852);
    expect(KMC_CAMPUS_TURF_GEOJSON.features.some((f) => f.properties.kind === 'cricket_oval')).toBe(true);
    expect(KMC_CAMPUS_TURF_GEOJSON.features.some((f) => f.properties.kind === 'fountain')).toBe(true);

    expect(KMC_CAMPUS_TREES_META.length).toBeGreaterThanOrEqual(8);
    expect(KMC_CAMPUS_TREE_TRUNKS_GEOJSON.features.length).toBe(KMC_CAMPUS_TREES_META.length);
    expect(KMC_CAMPUS_TREE_CANOPIES_LOWER_GEOJSON.features.length).toBe(KMC_CAMPUS_TREES_META.length);
    expect(KMC_CAMPUS_TREE_CANOPIES_UPPER_GEOJSON.features.length).toBe(KMC_CAMPUS_TREES_META.length);
    for (const feat of KMC_CAMPUS_TREE_CANOPIES_LOWER_GEOJSON.features) {
      expect(feat.geometry.coordinates[0].length).toBeGreaterThanOrEqual(10);
      expect(feat.properties.height).toBeGreaterThan(feat.properties.base);
    }

    expect(KMC_CAMPUS_SIGNAGE_GEOJSON.features.some((f) => f.properties.name.includes('Kala Thoranam'))).toBe(false);
    for (const token of ['Signage Letter I', 'Heart', 'Letter K', 'Letter M', 'Letter C']) {
      expect(KMC_CAMPUS_SIGNAGE_GEOJSON.features.some((f) => f.properties.name.includes(token))).toBe(true);
    }

    const removedWays = new Set([414408695, 414408696, 414408699, 418930836, 876535523, 880028317, 880028319, 880028321, 9900009, 1043364974]);
    const presentWays = new Set(KMC_CAMPUS_ROADS_GEOJSON.features.map((f) => Number(f.properties.wayId)));
    for (const wid of removedWays) expect(presentWays.has(wid)).toBe(false);
    for (const parkingWid of [414324856, 9900010, 9900011, 9900012, 9900013, 9900014, 9900015, 9900020]) {
      expect(presentWays.has(parkingWid)).toBe(true);
    }

    expect(
      KMC_ROAD_EDGES.some(
        ([a, b]) =>
          (a === 'n2076427386' && b === 'n2840154520') ||
          (a === 'n2840154520' && b === 'n2076427386')
      )
    ).toBe(false);
    expect(KMC_ROAD_NODES.some((n) => n.id.includes('multi_hosp'))).toBe(false);
  });

  it('constructs authentic Three.js Kakatiya Kala Thoranam with outward winding & 2D overview bounds', () => {
    const thoranamGroup = buildKakatiyaThoranamGroup();
    expect(thoranamGroup.children.length).toBeGreaterThanOrEqual(90);

    const bounds = new Box3();
    for (const child of thoranamGroup.children) {
      expect(child.scale.x).toBeGreaterThan(0);
      if (child.name !== 'thoranam-contact-ao') {
        bounds.expandByObject(child);
      }
    }
    const dims = new Vector3();
    bounds.getSize(dims);
    expect(dims.x).toBeGreaterThan(9.2);
    expect(dims.x).toBeLessThan(10.0);
    expect(dims.y).toBeGreaterThan(8.2);
    expect(dims.y).toBeLessThan(9.0);
    expect(KALA_THORANAM_COORDS.targetSpanMeters).toBe(9.6);
    expect(KALA_THORANAM_COORDS.lat).toBeCloseTo(17.997385, 5);
    expect(KALA_THORANAM_COORDS.lng).toBeCloseTo(79.588655, 5);
    expect(KMC_CAMPUS_OVERVIEW_BOUNDS[0][0]).toBeLessThan(79.5876);
    expect(KMC_CAMPUS_OVERVIEW_BOUNDS[1][1]).toBeGreaterThan(18.004);

    const aura = buildThoranamVeinAuraGroup(thoranamGroup);
    expect(aura.group.name).toBe('thoranam-aura-fx');
    const wireframe = aura.group.getObjectByName('thoranam-contour-wireframe');
    const veins = aura.group.getObjectByName('thoranam-crimson-veins');
    expect(wireframe).toBeDefined();
    expect(veins).toBeDefined();
    const veinBounds = new Box3().setFromObject(veins!);
    const veinDims = new Vector3();
    veinBounds.getSize(veinDims);
    expect(veinDims.x).toBeGreaterThan(7.5);
    expect(veinDims.x).toBeLessThan(9.8);
    expect(veinDims.y).toBeGreaterThan(7.2);
    expect(veinDims.y).toBeLessThan(8.8);
    expect(() => aura.update(1.5)).not.toThrow();
  });

  it('exposes strictly the 8 curated campus buildings in dropdown and keeps all building tags clickable', () => {
    const names = KMC_DROPDOWN_BUILDINGS.map((b) => b.name);
    expect(names).toEqual([
      'Main Building',
      'Skill Center',
      'Sports Auditorium',
      'Library',
      'MRU',
      'Post Office',
      'NRI Alumni Auditorium',
      'Union Bank',
    ]);
    const forbidden = /gymkhana|mgmss|super\s*speciality|pmssy|nursing|\btb\b|guest\s*house|hostel|cricket|dissection|anatomy|poi-/i;
    for (const b of KMC_DROPDOWN_BUILDINGS) {
      expect(b.name).not.toMatch(forbidden);
      expect(b.id).not.toMatch(/^poi-/);
    }
    expect(KMC_CLICKABLE_BUILDING_TAGS.length).toBe(
      KMC_BUILDING_LABELS_GEOJSON.features.length - 3
    );
  });

  it('enforces right-handed WebGL winding, compass yaw orientation, vein tether, and hoverboard hysteresis', () => {
    const mFlip = new Matrix4().makeScale(1, -1, 1);
    const thoranamM = buildThoranamMercatorMatrix();
    const avatarM = buildAvatarMercatorMatrix(79.58867, 17.99742, 0);
    expect(mFlip.clone().multiply(thoranamM).determinant()).toBeGreaterThan(0);
    expect(mFlip.clone().multiply(avatarM).determinant()).toBeGreaterThan(0);

    // Compass heading mapping: 0° = North (0,-1), 90° = East (+1,0), 180° = South (0,+1), 270° = West (-1,0)
    const unitCheck = new Matrix4()
      .makeScale(1, -1, 1)
      .multiply(new Matrix4().makeRotationX(Math.PI / 2));
    for (const [headingDeg, exEast, exSouth] of [
      [0, 0, -1],
      [90, 1, 0],
      [180, 0, 1],
      [270, -1, 0],
    ] as const) {
      const m = unitCheck.clone().multiply(new Matrix4().makeRotationY(headingDegToLocalYawRad(headingDeg)));
      const fwd = new Vector3(0, 0, 1).applyMatrix4(m);
      expect(fwd.x).toBeCloseTo(exEast, 4);
      expect(fwd.y).toBeCloseTo(exSouth, 4);
    }
    // Facing North (0°), right hand (-X local) must map to East (+X screen-right in TPP behind view)
    const northM = unitCheck.clone().multiply(new Matrix4().makeRotationY(headingDegToLocalYawRad(0)));
    const rightHand = new Vector3(-1, 0, 0).applyMatrix4(northM);
    expect(rightHand.x).toBeCloseTo(1, 4);

    // Speed state machine & hoverboard hysteresis
    expect(resolveLocomotionMode('idle', 0)).toBe('idle');
    expect(resolveLocomotionMode('idle', 1.4)).toBe('walk');
    expect(resolveLocomotionMode('walk', 3.4)).toBe('jog');
    expect(resolveLocomotionMode('jog', HOVERBOARD_ENTER_SPEED_MPS)).toBe('hoverboard');
    expect(resolveLocomotionMode('hoverboard', HOVERBOARD_EXIT_SPEED_MPS + 0.1)).toBe('hoverboard');
    expect(resolveLocomotionMode('hoverboard', HOVERBOARD_EXIT_SPEED_MPS - 0.2)).toBe('jog');

    const maleRig = buildDelegateAvatarGroup('male');
    const femaleRig = buildDelegateAvatarGroup('female');
    expect(maleRig.root.name).toBe('delegate-avatar-male');
    expect(femaleRig.root.name).toBe('delegate-avatar-female');

    for (const rig of [maleRig, femaleRig]) {
      expect(rig.root.getObjectByName('faceless-doll-head-sphere')).toBeDefined();
      expect(rig.root.getObjectByName('avatar-coat-belt')).toBeDefined();
      expect(rig.root.getObjectByName('avatar-stethoscope')).toBeDefined();
      expect(rig.root.getObjectByName('rightHandGrip')).toBeDefined();
      expect(rig.root.getObjectByName('avatar-held-vein-core')).toBeDefined();
      expect(rig.root.getObjectByName('avatar-held-vein-aura')).toBeDefined();
      expect(rig.root.getObjectByName('avatar-hoverboard-group')).toBeDefined();
      expect(rig.root.getObjectByName('avatar-hoverboard-deck')).toBeDefined();
      expect(rig.root.getObjectByName('avatar-hoverboard-thrusters')).toBeDefined();
      expect(rig.hoverboardGroup.visible).toBe(false);
    }

    expect(maleRig.root.getObjectByName('avatar-female-skirt')).toBeUndefined();
    expect(maleRig.root.getObjectByName('avatar-female-long-hair')).toBeUndefined();
    expect(femaleRig.root.getObjectByName('avatar-female-skirt')).toBeDefined();
    expect(femaleRig.root.getObjectByName('avatar-female-long-hair')).toBeDefined();

    // Activate hoverboard mode cleanly and confirm board + glow pool appear
    maleRig.setHoverboardBlend(1, 0.5);
    expect(maleRig.hoverboardGroup.visible).toBe(true);
    expect(maleRig.hoverboardGlowPool.visible).toBe(true);

    // Body height stays cleanly scaled (~3.6-4.2m ≈ 42-48% of Kala Thoranam)
    maleRig.setHoverboardBlend(0, 0);
    const maleBodyBounds = new Box3().setFromObject(maleRig.bodyPivot);
    const maleDims = new Vector3();
    maleBodyBounds.getSize(maleDims);
    expect(maleDims.y).toBeGreaterThan(3.2);
    expect(maleDims.y).toBeLessThan(4.6);
  });

  it('places curated 3D junction direction signboards on verges inside campus', () => {
    expect(KMC_JUNCTION_SIGNBOARDS.length).toBe(6);
    const nodeMap = new Map(KMC_ROAD_NODES.map((n) => [n.id, n]));
    for (const spec of KMC_JUNCTION_SIGNBOARDS) {
      expect(spec.lines.length).toBeGreaterThanOrEqual(2);
      expect(spec.lines.length).toBeLessThanOrEqual(3);
      expect(isPointInsidePolygon(spec.lng, spec.lat, KMC_NAVIGABLE_CAMPUS_POLYGON)).toBe(true);
      const node = nodeMap.get(spec.junctionNodeId);
      expect(node).toBeDefined();
      expect(haversineMeters({ lat: spec.lat, lng: spec.lng }, node!)).toBeLessThanOrEqual(16);

      const mesh = buildJunctionSignboardMesh(spec, null);
      expect(mesh.name).toBe(spec.id);
      expect(mesh.getObjectByName(`${spec.id}-front`)).toBeDefined();
      expect(mesh.getObjectByName(`${spec.id}-back`)).toBeDefined();
      expect(mesh.getObjectByName(`${spec.id}-post-l`)).toBeDefined();
      expect(mesh.getObjectByName(`${spec.id}-post-r`)).toBeDefined();
    }
  });
});

describe('KMC rotated zoom-scaled pan bounds', () => {
  it('keeps key landmarks reachable without jump and preserves exact in-bounds coordinates', () => {
    const streetLandmarks: Array<[string, number, number]> = [
      ['Main Gate apex', 17.9975703, 79.5887762],
      ['Kala Thoranam', 17.99736, 79.5888],
      ['MGMSS', 17.99585, 79.59225],
      ['Ladies Hostel', 18.0021634, 79.5895928],
      ['Cricket Ground', 18.002721, 79.591042],
      ['Boys & Rayudu Hostel', 18.001901, 79.592445],
      ['Nursing College', 17.99891, 79.593201],
      ['PMSSY', 18.000028, 79.588706],
    ];
    for (const [, lat, lng] of streetLandmarks) {
      const res3d = constrainKmcCenter(lng, lat, 20.0, false);
      expect(res3d.lng).toBe(lng);
      expect(res3d.lat).toBe(lat);
      expect(res3d.zoom).toBe(20.0);

      const res2d = constrainKmcCenter(lng, lat, 20.0, true);
      expect(res2d.lng).toBe(lng);
      expect(res2d.lat).toBe(lat);
    }

    // Main Gate & MGMSS stay unclamped even at 3D minZoom (16.2)
    for (const [lat, lng] of [
      [17.9975703, 79.5887762],
      [17.99585, 79.59225],
    ]) {
      const res = constrainKmcCenter(lng, lat, NAV_3D_MIN_ZOOM, false);
      expect(res.lng).toBe(lng);
      expect(res.lat).toBe(lat);
    }

    // Padded 2D fitBounds centers stay untouched at 2D minZoom (mobile) and 15.58 (desktop)
    const mobile2dCenter = campusUVToLngLat(-41.8, -41.2);
    const mobileRes = constrainKmcCenter(mobile2dCenter.lng, mobile2dCenter.lat, OVERVIEW_2D_MIN_ZOOM, true);
    expect(mobileRes.lng).toBe(mobile2dCenter.lng);
    expect(mobileRes.lat).toBe(mobile2dCenter.lat);

    const desktop2dCenter = campusUVToLngLat(-30.5, -60.0);
    const desktopRes = constrainKmcCenter(desktop2dCenter.lng, desktop2dCenter.lat, 15.58, true);
    expect(desktopRes.lng).toBe(desktop2dCenter.lng);
    expect(desktopRes.lat).toBe(desktop2dCenter.lat);
  });

  it('clamps extreme off-campus pans inside the 30.968° rotated rectangle at every zoom', () => {
    const cases: Array<[number, boolean]> = [
      [OVERVIEW_2D_MIN_ZOOM, true],
      [15.5, true],
      [17.5, true],
      [NAV_3D_MIN_ZOOM, false],
      [17.0, false],
      [18.0, false],
      [20.0, false],
    ];
    for (const [zoom, is2d] of cases) {
      const { halfU, halfV } = getCampusPanHalfExtents(zoom, is2d);
      expect(halfU).toBeLessThanOrEqual(MAX_PAN_HALF_U_M);
      expect(halfV).toBeLessThanOrEqual(MAX_PAN_HALF_V_M);

      for (const [dLng, dLat] of [
        [-0.05, 0],
        [0.05, 0],
        [0, -0.05],
        [0, 0.05],
        [-0.05, -0.05],
        [0.05, 0.05],
        [-0.05, 0.05],
        [0.05, -0.05],
      ]) {
        const res = constrainKmcCenter(KMC_TURF_CENTER_LNG + dLng, KMC_TURF_CENTER_LAT + dLat, zoom, is2d);
        const uv = lngLatToCampusUV(res.lng, res.lat);
        expect(Math.abs(uv.u)).toBeLessThanOrEqual(halfU + 1e-4);
        expect(Math.abs(uv.v)).toBeLessThanOrEqual(halfV + 1e-4);
      }
    }

    // Diagonal edge-slide: only u clamps while in-range v stays fixed
    const offEast = campusUVToLngLat(900, 120);
    const slid = constrainKmcCenter(offEast.lng, offEast.lat, 20.0, false);
    const slidUV = lngLatToCampusUV(slid.lng, slid.lat);
    expect(slidUV.u).toBeCloseTo(MAX_PAN_HALF_U_M, 2);
    expect(slidUV.v).toBeCloseTo(120, 2);
  });

  it('enforces mode-specific zoom bounds and handles non-finite inputs safely', () => {
    expect(constrainKmcCenter(KMC_TURF_CENTER_LNG, KMC_TURF_CENTER_LAT, 12.0, true).zoom).toBe(
      OVERVIEW_2D_MIN_ZOOM
    );
    expect(constrainKmcCenter(KMC_TURF_CENTER_LNG, KMC_TURF_CENTER_LAT, 15.0, false).zoom).toBe(
      NAV_3D_MIN_ZOOM
    );
    expect(constrainKmcCenter(KMC_TURF_CENTER_LNG, KMC_TURF_CENTER_LAT, 25.0, false).zoom).toBe(
      MAP_MAX_ZOOM
    );
    const nanRes = constrainKmcCenter(Number.NaN, Number.NaN, Number.NaN, false);
    expect(nanRes.lng).toBe(KMC_TURF_CENTER_LNG);
    expect(nanRes.lat).toBe(KMC_TURF_CENTER_LAT);
    expect(nanRes.zoom).toBe(NAV_3D_MIN_ZOOM);
  });
});

describe('Hostel label & 3D NRI Compound / Med Tech Expo', () => {
  it('renames only the display label to Hostel while keeping building polygon name intact', () => {
    const labels = KMC_BUILDING_LABELS_GEOJSON.features.map((f) => f.properties.label);
    expect(labels).toContain('Hostel');
    expect(labels).not.toContain('KMC Guest House');
    expect(
      KMC_CAMPUS_BUILDINGS_GEOJSON.features.some((f) => f.properties.name === 'KMC Guest House')
    ).toBe(true);
  });

  it('encloses NRI compound cleanly, keeps internal roads navigable, and clears walls/road', () => {
    // Inside compound
    expect(isPointInsidePolygon(79.59085, 17.99944, NRI_COMPOUND_POLYGON)).toBe(true); // NRI center
    expect(isPointInsidePolygon(79.5909873, 17.999753, NRI_COMPOUND_POLYGON)).toBe(true); // T-junction
    expect(isPointInsidePolygon(79.59069, 17.99919, NRI_COMPOUND_POLYGON)).toBe(true); // south annex
    // Outside compound
    expect(isPointInsidePolygon(79.5901883, 17.9997834, NRI_COMPOUND_POLYGON)).toBe(false); // Main Campus Ave
    expect(isPointInsidePolygon(79.5909741, 18.0000872, NRI_COMPOUND_POLYGON)).toBe(false); // Central Park Loop

    // Internal navigable road edges stay intact
    const edgeSet = new Set(KMC_ROAD_EDGES.map(([a, b]) => `${a}<->${b}`));
    const hasEdge = (a: string, b: string) => edgeSet.has(`${a}<->${b}`) || edgeSet.has(`${b}<->${a}`);
    expect(hasEdge('n8186027385', 'n8186027380')).toBe(true);
    expect(hasEdge('n8186027384', 'n8186027383')).toBe(true);
    expect(hasEdge('n8186027383', 'n8186027381')).toBe(true);
    expect(hasEdge('n8186027381', 'n8186027380')).toBe(true);
    expect(hasEdge('n8186027380', 'n8186027389')).toBe(true);
    expect(hasEdge('n8186027389', 'n8186027390')).toBe(true);

    // Fence, gates, arch, and 6 stalls all sit inside campus; stalls clear NRI wall & road centerline
    expect(NRI_COMPOUND_FENCE_SEGMENTS).toHaveLength(7);
    expect(NRI_COMPOUND_GATES).toHaveLength(2);
    expect(MED_TECH_EXPO_STALLS).toHaveLength(6);

    const nriFeat = KMC_CAMPUS_BUILDINGS_GEOJSON.features.find(
      (f) => f.properties.name === 'NRI Alumni Auditorium'
    )!;
    const nriPoly = nriFeat.geometry.coordinates[0];

    expect(isPointInsidePolygon(MED_TECH_EXPO_ARCH.lng, MED_TECH_EXPO_ARCH.lat, KMC_NAVIGABLE_CAMPUS_POLYGON)).toBe(true);
    expect(MED_TECH_EXPO_ARCH.clearHeightM).toBeGreaterThanOrEqual(4.8);

    for (const stall of MED_TECH_EXPO_STALLS) {
      expect(isPointInsidePolygon(stall.lng, stall.lat, KMC_NAVIGABLE_CAMPUS_POLYGON)).toBe(true);
      expect(isPointInsidePolygon(stall.lng, stall.lat, NRI_COMPOUND_POLYGON)).toBe(true);
      expect(isPointInsidePolygon(stall.lng, stall.lat, nriPoly)).toBe(false);
    }

    const group = buildNriCompoundGroup();
    expect(group.getObjectByName('nri-gate-nw')).toBeDefined();
    expect(group.getObjectByName('nri-gate-sw')).toBeDefined();
    expect(group.getObjectByName('med-tech-expo-arch-front')).toBeDefined();
    expect(group.getObjectByName('med-tech-expo-arch-back')).toBeDefined();
    for (let i = 1; i <= 6; i++) {
      expect(group.getObjectByName(`med-tech-stall-${i}`)).toBeDefined();
    }
  });
});

