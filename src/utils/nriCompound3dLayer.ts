import * as THREE from 'three';
import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MapLibreMap,
} from 'maplibre-gl';
import {
  acquireSharedWebGLRenderer,
  releaseSharedWebGLRenderer,
} from './sharedThreeRenderer';

export const NRI_COMPOUND_LAYER_ID = 'nri-compound-expo-3d';

// Local origin anchored at the internal compound T-junction (n8186027380)
const ORIGIN_LNG = 79.5909873;
const ORIGIN_LAT = 17.999753;
const CURVE_1_LNG = 79.5910495;
const CURVE_1_LAT = 17.9994633;

const METERS_PER_DEG_LAT = 110680;
const METERS_PER_DEG_LNG = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

function toEN(lng: number, lat: number): [number, number] {
  return [(lng - ORIGIN_LNG) * METERS_PER_DEG_LNG, (lat - ORIGIN_LAT) * METERS_PER_DEG_LAT];
}

function enToLngLat(e: number, n: number): { lng: number; lat: number } {
  return {
    lng: ORIGIN_LNG + e / METERS_PER_DEG_LNG,
    lat: ORIGIN_LAT + n / METERS_PER_DEG_LAT,
  };
}

// Orthonormal basis aligned with Alumni Building Drive (T_JN -> CURVE_1):
// `a` runs SSE along the east facade road, `b` runs ENE outward from NRI's east wall.
const [c1e, c1n] = toEN(CURVE_1_LNG, CURVE_1_LAT);
const c1Len = Math.hypot(c1e, c1n);
const AX = c1e / c1Len;
const AY = c1n / c1Len;
const BX = -AY;
const BY = AX;

function baToEN(b: number, a: number): [number, number] {
  return [b * BX + a * AX, b * BY + a * AY];
}

function baToLngLat(b: number, a: number): { lng: number; lat: number } {
  const [e, n] = baToEN(b, a);
  return enToLngLat(e, n);
}

/** CW-from-North bearing (deg) pointing along `a` (T_JN -> CURVE_1, ~168.4°). */
export const EXPO_ROAD_BEARING_DEG = (Math.atan2(AX, AY) * 180) / Math.PI;
/** Outward east-facing normal perpendicular to the expo strip (~78.4°). */
const EXPO_EAST_BEARING_DEG = (Math.atan2(BX, BY) * 180) / Math.PI;
/** Facing west across the road toward NRI Alumni Auditorium (~258.4°). */
const EXPO_WEST_BEARING_DEG = (EXPO_EAST_BEARING_DEG + 180) % 360;

export interface NriFenceSegment {
  id: string;
  start: { lng: number; lat: number };
  end: { lng: number; lat: number };
}

export interface NriGateSpec {
  id: string;
  lng: number;
  lat: number;
  /** Direction perpendicular to the road / facing through the gate opening (CW from North). */
  roadBearingDeg: number;
  clearWidthM: number;
}

export interface ExpoStallSpec {
  id: string;
  label: string;
  lng: number;
  lat: number;
  facingDeg: number;
  canopyColor: number;
  accentHex: string;
}

// Compound perimeter vertices in (b, a) meters — leaves Central Park Loop & Main Campus Avenue outside
// while enclosing NRI Alumni Auditorium, its south annex, interior trees, and the turnaround loop.
const P_NW_WEST = { b: -4.0, a: -27.0 };
const P_G1_WEST = { b: 1.0, a: -27.0 };
const P_G1_EAST = { b: 8.0, a: -27.0 };
const P_NE = { b: 21.0, a: -27.0 };
const P_SE = { b: 21.0, a: 63.0 };
const P_SW = { b: -54.0, a: 63.0 };
const P_G2_SOUTH = { b: -54.0, a: -0.6 };
const P_G2_NORTH = { b: -54.0, a: -7.8 };
const P_W_SHOULDER = { b: -32.0, a: -21.0 };

export const NRI_COMPOUND_POLYGON: ReadonlyArray<[number, number]> = [
  P_NW_WEST,
  P_NE,
  P_SE,
  P_SW,
  P_G2_SOUTH,
  P_G2_NORTH,
  P_W_SHOULDER,
].map((p) => {
  const ll = baToLngLat(p.b, p.a);
  return [ll.lng, ll.lat];
});

export const NRI_COMPOUND_FENCE_SEGMENTS: readonly NriFenceSegment[] = [
  { id: 'fence-north-west', start: baToLngLat(P_NW_WEST.b, P_NW_WEST.a), end: baToLngLat(P_G1_WEST.b, P_G1_WEST.a) },
  { id: 'fence-north-east', start: baToLngLat(P_G1_EAST.b, P_G1_EAST.a), end: baToLngLat(P_NE.b, P_NE.a) },
  { id: 'fence-east', start: baToLngLat(P_NE.b, P_NE.a), end: baToLngLat(P_SE.b, P_SE.a) },
  { id: 'fence-south', start: baToLngLat(P_SE.b, P_SE.a), end: baToLngLat(P_SW.b, P_SW.a) },
  { id: 'fence-west-south', start: baToLngLat(P_SW.b, P_SW.a), end: baToLngLat(P_G2_SOUTH.b, P_G2_SOUTH.a) },
  { id: 'fence-west-diag', start: baToLngLat(P_G2_NORTH.b, P_G2_NORTH.a), end: baToLngLat(P_W_SHOULDER.b, P_W_SHOULDER.a) },
  { id: 'fence-nw-return', start: baToLngLat(P_W_SHOULDER.b, P_W_SHOULDER.a), end: baToLngLat(P_NW_WEST.b, P_NW_WEST.a) },
];

export const NRI_COMPOUND_GATES: readonly NriGateSpec[] = [
  {
    id: 'nri-gate-nw',
    ...baToLngLat(4.5, -27.0),
    roadBearingDeg: 177.8,
    clearWidthM: 7.0,
  },
  {
    id: 'nri-gate-sw',
    ...baToLngLat(-54.0, -4.2),
    roadBearingDeg: 95.8,
    clearWidthM: 7.2,
  },
];

export const MED_TECH_EXPO_ARCH = {
  id: 'med-tech-expo-arch',
  ...baToLngLat(0.0, 5.2),
  facingDeg: (EXPO_ROAD_BEARING_DEG + 180) % 360,
  clearWidthM: 7.2,
  clearHeightM: 5.1,
} as const;

const STALL_PALETTE = [
  { canopyColor: 0xb83227, accentHex: '#d9483b' },
  { canopyColor: 0xd4c6aa, accentHex: '#b39a6d' },
  { canopyColor: 0x26594c, accentHex: '#3f8c78' },
] as const;

export const MED_TECH_EXPO_STALLS: readonly ExpoStallSpec[] = Array.from({ length: 6 }, (_, i) => {
  const palette = STALL_PALETTE[i % STALL_PALETTE.length];
  return {
    id: `med-tech-stall-${i + 1}`,
    label: `EXPO 0${i + 1}`,
    ...baToLngLat(4.0, 9.8 + i * 4.0),
    facingDeg: EXPO_WEST_BEARING_DEG,
    canopyColor: palette.canopyColor,
    accentHex: palette.accentHex,
  };
});

const NRI_VISIBILITY_SETTERS = new WeakMap<MapLibreMap, (visible: boolean) => void>();

export function setNriCompoundVisible(map: MapLibreMap, visible: boolean): void {
  NRI_VISIBILITY_SETTERS.get(map)?.(visible);
}

/** Right-handed Mercator transform (`det > 0`) matching `junctionSignage3dLayer`. */
function buildMercatorMatrix(lng: number, lat: number, altitudeM = 0): THREE.Matrix4 {
  const merc = MercatorCoordinate.fromLngLat([lng, lat], altitudeM);
  const meterScale = merc.meterInMercatorCoordinateUnits();
  return new THREE.Matrix4()
    .makeTranslation(merc.x, merc.y, merc.z)
    .scale(new THREE.Vector3(meterScale, -meterScale, meterScale))
    .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
}

function bearingToYawRad(bearingDeg: number): number {
  return Math.PI - (bearingDeg * Math.PI) / 180;
}

/** Convert (lng, lat) to local scene meters (+X east, +Z south) anchored at ORIGIN. */
function toLocalXZ(lng: number, lat: number): { x: number; z: number } {
  const [e, n] = toEN(lng, lat);
  return { x: e, z: -n };
}

function createArchBannerTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#9e261e';
  ctx.fillRect(0, 0, w, h);

  // Subtle dark horizontal framing bands
  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillRect(0, h - 24, w, 24);

  // Inner cream rule line + corner ticks
  ctx.strokeStyle = 'rgba(247, 241, 227, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 36, w - 44, h - 72);

  // Small medical-tech cross emblems flanking text
  const drawCross = (cx: number, cy: number) => {
    ctx.fillStyle = '#f7f1e3';
    ctx.fillRect(cx - 8, cy - 26, 16, 52);
    ctx.fillRect(cx - 26, cy - 8, 52, 16);
    ctx.fillStyle = '#c9362b';
    ctx.fillRect(cx - 5, cy - 5, 10, 10);
  };
  drawCross(92, h / 2);
  drawCross(w - 92, h / 2);

  ctx.fillStyle = '#f7f1e3';
  ctx.font = '800 84px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillText('MED TECH EXPO', w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createStallFasciaTexture(label: string, accentHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1d1c19';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillRect(0, 56, 256, 8);

  ctx.fillStyle = '#f5efe2';
  ctx.font = '700 28px "Inter", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildFenceSegmentMesh(
  seg: NriFenceSegment,
  plinthMat: THREE.Material,
  copingMat: THREE.Material,
  ironMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.name = seg.id;

  const s = toLocalXZ(seg.start.lng, seg.start.lat);
  const e = toLocalXZ(seg.end.lng, seg.end.lat);
  const dx = e.x - s.x;
  const dz = e.z - s.z;
  const len = Math.hypot(dx, dz);
  const midX = (s.x + e.x) / 2;
  const midZ = (s.z + e.z) / 2;
  const rotY = Math.atan2(-dz, dx);

  group.position.set(midX, 0, midZ);
  group.rotation.y = rotY;

  // Stone masonry base plinth (0.72 m tall)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(len, 0.72, 0.36), plinthMat);
  plinth.position.y = 0.36;
  group.add(plinth);

  // Sandstone coping ledge (0.10 m tall)
  const coping = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.1, 0.44), copingMat);
  coping.position.y = 0.77;
  group.add(coping);

  // Upper & mid wrought-iron horizontal rails
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.08), ironMat);
  topRail.position.y = 1.82;
  const midRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.06), ironMat);
  midRail.position.y = 1.28;
  group.add(topRail, midRail);

  // Masonry & iron piers spaced cleanly along the run
  const postCount = Math.max(2, Math.round(len / 4.2) + 1);
  const postGeo = new THREE.BoxGeometry(0.14, 1.12, 0.14);
  for (let i = 0; i < postCount; i++) {
    const px = -len / 2 + (len * i) / (postCount - 1);
    const post = new THREE.Mesh(postGeo, ironMat);
    post.position.set(px, 1.36, 0);
    group.add(post);
  }

  return group;
}

function buildGateGroup(
  spec: NriGateSpec,
  pillarMat: THREE.Material,
  baseMat: THREE.Material,
  capMat: THREE.Material,
  ironMat: THREE.Material,
  lampMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.name = spec.id;
  const pos = toLocalXZ(spec.lng, spec.lat);
  group.position.set(pos.x, 0, pos.z);
  group.rotation.y = bearingToYawRad(spec.roadBearingDeg);

  const halfW = spec.clearWidthM / 2 + 0.48;
  const leafW = Math.min(2.6, spec.clearWidthM * 0.42);

  for (const side of [-1, 1] as const) {
    const px = side * halfW;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 1.18), baseMat);
    plinth.position.set(px, 0.21, 0);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.55, 0.92), pillarMat);
    shaft.position.set(px, 1.69, 0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.22, 1.16), capMat);
    cap.position.set(px, 3.07, 0);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lampMat);
    lamp.position.set(px, 3.38, 0);
    group.add(plinth, shaft, cap, lamp);

    // Wrought-iron gate leaf swung ~110° open inward so the road looks open & navigable
    const leafPivot = new THREE.Group();
    leafPivot.position.set(side * (halfW - 0.46), 0, -0.05);
    leafPivot.rotation.y = side * ((110 * Math.PI) / 180);

    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.08, 0.07), ironMat);
    frameTop.position.set(-side * (leafW / 2), 1.95, 0);
    const frameMid = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.07, 0.07), ironMat);
    frameMid.position.set(-side * (leafW / 2), 1.15, 0);
    const frameBot = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.08, 0.07), ironMat);
    frameBot.position.set(-side * (leafW / 2), 0.35, 0);
    const innerBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.68, 0.08), ironMat);
    innerBar.position.set(-side * (leafW - 0.04), 1.15, 0);
    const outerBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.68, 0.08), ironMat);
    outerBar.position.set(-side * 0.04, 1.15, 0);
    leafPivot.add(frameTop, frameMid, frameBot, innerBar, outerBar);
    group.add(leafPivot);
  }

  return group;
}

function buildExpoArchGroup(
  steelMat: THREE.Material,
  crimsonMat: THREE.Material,
  baseMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.name = MED_TECH_EXPO_ARCH.id;
  const pos = toLocalXZ(MED_TECH_EXPO_ARCH.lng, MED_TECH_EXPO_ARCH.lat);
  group.position.set(pos.x, 0, pos.z);
  group.rotation.y = bearingToYawRad(MED_TECH_EXPO_ARCH.facingDeg);

  const halfSpan = MED_TECH_EXPO_ARCH.clearWidthM / 2 + 0.32;
  const beamY = MED_TECH_EXPO_ARCH.clearHeightM + 0.62;
  const totalW = MED_TECH_EXPO_ARCH.clearWidthM + 1.35;

  for (const side of [-1, 1] as const) {
    const px = side * halfSpan;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.45, 0.92), baseMat);
    foot.position.set(px, 0.225, 0);
    const colFront = new THREE.Mesh(new THREE.BoxGeometry(0.28, MED_TECH_EXPO_ARCH.clearHeightM + 1.15, 0.28), steelMat);
    colFront.position.set(px, (MED_TECH_EXPO_ARCH.clearHeightM + 1.15) / 2, 0.18);
    const colBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, MED_TECH_EXPO_ARCH.clearHeightM + 1.15, 0.28), steelMat);
    colBack.position.set(px, (MED_TECH_EXPO_ARCH.clearHeightM + 1.15) / 2, -0.18);
    group.add(foot, colFront, colBack);

    // Side crimson accent stripe on pillar
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.3, 0.68), crimsonMat);
    stripe.position.set(px, beamY, 0);
    group.add(stripe);
  }

  // Overhead header beam
  const beam = new THREE.Mesh(new THREE.BoxGeometry(totalW, 1.24, 0.56), crimsonMat);
  beam.position.set(0, beamY, 0);
  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.2, 0.14, 0.68), steelMat);
  topTrim.position.set(0, beamY + 0.68, 0);
  const botTrim = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.2, 0.12, 0.68), steelMat);
  botTrim.position.set(0, beamY - 0.66, 0);
  group.add(beam, topTrim, botTrim);

  // Crisp double-sided banner texture readable from both approaches
  const bannerTex = createArchBannerTexture();
  const bannerMat = bannerTex
    ? new THREE.MeshBasicMaterial({ map: bannerTex })
    : new THREE.MeshBasicMaterial({ color: 0x9e261e });
  const bannerW = MED_TECH_EXPO_ARCH.clearWidthM + 0.2;
  const bannerH = 1.12;

  const frontBanner = new THREE.Mesh(new THREE.PlaneGeometry(bannerW, bannerH), bannerMat);
  frontBanner.name = `${MED_TECH_EXPO_ARCH.id}-front`;
  frontBanner.position.set(0, beamY, 0.3);
  const backBanner = new THREE.Mesh(new THREE.PlaneGeometry(bannerW, bannerH), bannerMat);
  backBanner.name = `${MED_TECH_EXPO_ARCH.id}-back`;
  backBanner.position.set(0, beamY, -0.3);
  backBanner.rotation.y = Math.PI;
  group.add(frontBanner, backBanner);

  return group;
}

function buildExpoStallGroup(
  spec: ExpoStallSpec,
  frameMat: THREE.Material,
  plinthMat: THREE.Material,
  wallMat: THREE.Material,
  counterBodyMat: THREE.Material,
  counterTopMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.name = spec.id;
  const pos = toLocalXZ(spec.lng, spec.lat);
  group.position.set(pos.x, 0, pos.z);
  group.rotation.y = bearingToYawRad(spec.facingDeg);

  const w = 3.2;
  const d = 2.4;
  const eaveY = 2.35;

  // Floor mat plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), plinthMat);
  plinth.position.y = 0.05;
  group.add(plinth);

  // 4 slim steel legs
  const legGeo = new THREE.BoxGeometry(0.1, eaveY, 0.1);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, frameMat);
      leg.position.set(sx * (w / 2 - 0.1), eaveY / 2 + 0.08, sz * (d / 2 - 0.1));
      group.add(leg);
    }
  }

  // Rear display wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 2.05, 0.12), wallMat);
  backWall.position.set(0, 1.1, -(d / 2 - 0.12));
  group.add(backWall);

  // Front demo counter (+Z faces road & auditorium)
  const counter = new THREE.Mesh(new THREE.BoxGeometry(w - 0.65, 0.92, 0.56), counterBodyMat);
  counter.position.set(0, 0.54, d / 2 - 0.48);
  const top = new THREE.Mesh(new THREE.BoxGeometry(w - 0.52, 0.08, 0.68), counterTopMat);
  top.position.set(0, 1.04, d / 2 - 0.48);
  group.add(counter, top);

  // Pitched canopy roof (4-sided pyramid stretched to booth footprint)
  const canopyMat = new THREE.MeshStandardMaterial({
    color: spec.canopyColor,
    roughness: 0.72,
    metalness: 0.05,
  });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2 * 1.04, 0.78, 4), canopyMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(w + 0.25, 1, d + 0.25);
  roof.position.y = eaveY + 0.48;
  group.add(roof);

  // Front fascia valence strip with booth code
  const fasciaTex = createStallFasciaTexture(spec.label, spec.accentHex);
  const fasciaMat = fasciaTex
    ? new THREE.MeshBasicMaterial({ map: fasciaTex })
    : new THREE.MeshBasicMaterial({ color: spec.canopyColor });
  const fascia = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.1, 0.36), fasciaMat);
  fascia.position.set(0, eaveY + 0.08, d / 2 + 0.12);
  group.add(fascia);

  // Back valence rim
  const rearTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.22, 0.08), canopyMat);
  rearTrim.position.set(0, eaveY + 0.06, -(d / 2 + 0.08));
  group.add(rearTrim);

  return group;
}

/** Pure builder constructing the complete NRI compound fence, 2 gates, Expo arch & 6 stalls. */
export function buildNriCompoundGroup(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'nri-compound-expo-root';

  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x6e675a, roughness: 0.88, metalness: 0.04 });
  const copingMat = new THREE.MeshStandardMaterial({ color: 0xa99f8c, roughness: 0.8, metalness: 0.04 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x7d7364, roughness: 0.86, metalness: 0.04 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xc7b99e, roughness: 0.72, metalness: 0.06 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x4b463d, roughness: 0.9, metalness: 0.05 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.45, metalness: 0.65 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.4, metalness: 0.7 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xb83227, roughness: 0.52, metalness: 0.12 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe4b3 });
  const stallPlinthMat = new THREE.MeshStandardMaterial({ color: 0x2a2926, roughness: 0.9, metalness: 0.05 });
  const stallWallMat = new THREE.MeshStandardMaterial({ color: 0xe5dcc9, roughness: 0.82, metalness: 0.02 });
  const counterBodyMat = new THREE.MeshStandardMaterial({ color: 0x282420, roughness: 0.78, metalness: 0.08 });
  const counterTopMat = new THREE.MeshStandardMaterial({ color: 0xd8cbb2, roughness: 0.68, metalness: 0.04 });

  for (const seg of NRI_COMPOUND_FENCE_SEGMENTS) {
    root.add(buildFenceSegmentMesh(seg, plinthMat, copingMat, ironMat));
  }
  for (const gate of NRI_COMPOUND_GATES) {
    root.add(buildGateGroup(gate, pillarMat, baseMat, capMat, ironMat, lampMat));
  }
  root.add(buildExpoArchGroup(steelMat, crimsonMat, baseMat));
  for (const stall of MED_TECH_EXPO_STALLS) {
    root.add(buildExpoStallGroup(stall, ironMat, stallPlinthMat, stallWallMat, counterBodyMat, counterTopMat));
  }

  return root;
}

function disposeSceneResources(root: THREE.Object3D): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  const seenTexs = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
      seenGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      if (!seenMats.has(m)) {
        seenMats.add(m);
        const map = (m as THREE.MeshBasicMaterial).map;
        if (map && !seenTexs.has(map)) {
          seenTexs.add(map);
          map.dispose();
        }
        m.dispose();
      }
    }
  });
}

/**
 * 3D-only Three.js custom layer rendering the NRI Alumni Auditorium compound fence,
 * two open entrance gates, "MED TECH EXPO" entrance arch, and 6 modular expo stalls.
 * Hidden automatically in 2D Overview and Admin Picker modes.
 */
export function createNriCompoundCustomLayer(initialVisible = true): CustomLayerInterface {
  let visible = initialVisible;
  let renderer: THREE.WebGLRenderer | null = null;
  let camera: THREE.Camera | null = null;
  let scene: THREE.Scene | null = null;
  const originMatrix = buildMercatorMatrix(ORIGIN_LNG, ORIGIN_LAT, 0);

  return {
    id: NRI_COMPOUND_LAYER_ID,
    type: 'custom',
    renderingMode: '3d',

    onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
      camera = new THREE.Camera();
      scene = new THREE.Scene();

      const hemi = new THREE.HemisphereLight(0xf6eee2, 0x2c2420, 1.35);
      const dir = new THREE.DirectionalLight(0xffebd1, 1.55);
      dir.position.set(22, 42, 26);
      scene.add(hemi, dir, buildNriCompoundGroup());

      NRI_VISIBILITY_SETTERS.set(map, (nextVisible: boolean) => {
        visible = nextVisible;
        map.triggerRepaint();
      });

      renderer = acquireSharedWebGLRenderer(map, gl);
    },

    render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
      if (!visible || !renderer || !camera || !scene) return;
      const mat = args.defaultProjectionData?.mainMatrix ?? args.modelViewProjectionMatrix;
      const baseProj = new THREE.Matrix4().fromArray(mat as ArrayLike<number>);
      renderer.resetState();
      camera.projectionMatrix.copy(baseProj).multiply(originMatrix);
      renderer.render(scene, camera);
    },

    onRemove(map: MapLibreMap) {
      NRI_VISIBILITY_SETTERS.delete(map);
      if (scene) {
        disposeSceneResources(scene);
        scene = null;
      }
      releaseSharedWebGLRenderer(map);
      renderer = null;
      camera = null;
    },
  };
}
