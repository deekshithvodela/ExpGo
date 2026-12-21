/**
 * Verified Indoor Blueprint & Multi-Floor Graph for KMC Skill Center (G, 1F, 2F)
 * Strictly derived from:
 * - True 8-vertex notched Overture/OSM KMC Skill Center footprint (`v0..v7`)
 * - Survey bundle `kmc-footpath-walk-bundle-2026-12-16-11-25-skillcenter.zip` (20 pins + 20 photos)
 * - Exact floor-by-floor reference sketches (doors, atrium open space, wall barriers, Lift inside entrance/Skill Lab,
 *   and vertical shaft continuity where Top-Right Stairs starts at 1F -> 2F with no ground-floor counterpart).
 */

import {
  MAIN_BLDG_DESTINATIONS,
  MAIN_BLDG_EXTERIOR_LINKS,
  MAIN_BLDG_GROUND_BLUEPRINT,
  MAIN_BLDG_NAV_EDGES,
  MAIN_BLDG_NAV_NODES,
  MAIN_BLDG_OUTER_RING,
  MAIN_BLDG_ROOM_POIS,
  isPointNearMainBldg,
} from './kmcMainBldgIndoor';
import {
  SPORTS_AUDITORIUM_DESTINATIONS,
  SPORTS_AUDITORIUM_EXTERIOR_LINKS,
  SPORTS_AUDITORIUM_GROUND_BLUEPRINT,
  SPORTS_AUDITORIUM_NAV_EDGES,
  SPORTS_AUDITORIUM_NAV_NODES,
  SPORTS_AUDITORIUM_OUTER_RING,
  SPORTS_AUDITORIUM_ROOM_POIS,
  isPointInsideSportsAuditorium,
} from './kmcSportsAuditoriumIndoor';

export type IndoorBuildingId = 'kmc-skill-center' | 'kmc-main-bldg' | 'kmc-sports-auditorium';

export type IndoorFloorId = 0 | 1 | 2;

export type IndoorRoomKind =
  | 'entrance'
  | 'hall'
  | 'lab'
  | 'office'
  | 'canteen'
  | 'washroom'
  | 'storage'
  | 'stair'
  | 'lift'
  | 'atrium';

export interface IndoorRoomPoi {
  id: string;
  buildingId: IndoorBuildingId;
  name: string;
  shortLabel: string;
  floor: IndoorFloorId;
  kind: IndoorRoomKind;
  lat: number;
  lng: number;
  /** True building-nav graph node id connected exclusively along real open doors/hallways */
  nodeId: string;
  /** Navigable by users in the destination picker / radar drawer (false for structural landing/corridor helpers) */
  isDestination: boolean;
  /** Authentic real-world plaque or visual aid extracted from survey photos */
  signageCue: string;
  /** Interactive floor footprint polygon rendered inside the Skill Center cutaway */
  footprintPolygon: Array<[number, number]>;
  /** Distinct architectural fill color for this room zone */
  fillColor: string;
  /** Connected floor levels for vertical shafts (`Working Lift`, `Stairs`) */
  connectedFloors?: IndoorFloorId[];
}

export interface IndoorNavNode {
  id: string;
  floor: IndoorFloorId;
  lat: number;
  lng: number;
  label: string;
  kind: 'corridor' | 'door' | 'stair' | 'lift' | 'entrance' | 'room';
  shaftId?: string;
}

export interface IndoorNavEdge {
  from: string;
  to: string;
  distanceMeters: number;
  kind: 'walk' | 'stair' | 'lift';
}

export interface IndoorFloorBlueprint {
  floor: IndoorFloorId;
  code: 'G' | '1F' | '2F';
  title: string;
  /** Translucent 2D floor deckGeoJSON polygon clipped cleanly to outer footprint */
  floorSlabPolygon: Array<[number, number]>;
  /** Optional open-to-sky inner courtyard polygon rings excluded from floorSlabPolygon */
  floorSlabHoles?: Array<Array<[number, number]>>;
  /** Extruded interior room & barrier walls (GeoJSON polygons for MapLibre 3D fill-extrusion cutaway) */
  wallPolygons: Array<{
    coords: Array<[number, number]>;
    color: string;
    height: number;
  }>;
  /** Continuous walkable corridor/doorway lines rendered cleanly on the floor cutaway & Overview */
  corridorLines: Array<Array<[number, number]>>;
  /** Highlighted solid partition barriers on 2F/G so floor map visually matches real walls */
  barrierLines: Array<Array<[number, number]>>;
}

export const FLOOR_ELEVATION_CONFIG: Record<
  IndoorFloorId,
  { baseM: number; slabBottomM: number; subfloorTopM: number; wallHeightM: number }
> = {
  0: { baseM: 0.0, slabBottomM: 0.0, subfloorTopM: 0.0, wallHeightM: 2.95 },
  1: { baseM: 5.75, slabBottomM: 5.3, subfloorTopM: 5.3, wallHeightM: 2.95 },
  2: { baseM: 11.55, slabBottomM: 11.1, subfloorTopM: 11.1, wallHeightM: 2.95 },
};

export interface StairFlightGeometry {
  shaftId: 'stair-fl' | 'stair-bl' | 'stair-fr' | 'stair-br';
  fromU: number;
  fromD: number;
  toU: number;
  toD: number;
  stairWidthM: number;
  floors: IndoorFloorId[];
}

export const SKILL_CENTER_STAIR_FLIGHTS: Record<StairFlightGeometry['shaftId'], StairFlightGeometry> = {
  'stair-fl': {
    shaftId: 'stair-fl',
    fromU: 7.8,
    fromD: 3.3,
    toU: 1.5,
    toD: 3.3,
    stairWidthM: 3.4,
    floors: [0, 1, 2],
  },
  'stair-fr': {
    shaftId: 'stair-fr',
    fromU: 41.2,
    fromD: 3.3,
    toU: 47.4,
    toD: 3.3,
    stairWidthM: 3.4,
    floors: [0, 1, 2],
  },
  'stair-bl': {
    shaftId: 'stair-bl',
    fromU: 4.5,
    fromD: 24.9,
    toU: 4.5,
    toD: 31.4,
    stairWidthM: 4.0,
    floors: [0, 1, 2],
  },
  'stair-br': {
    shaftId: 'stair-br',
    fromU: 44.5,
    fromD: 24.9,
    toU: 44.5,
    toD: 31.4,
    stairWidthM: 4.0,
    floors: [1, 2],
  },
};

export interface IndoorExtrudedBox {
  coords: Array<[number, number]>;
  base: number;
  height: number;
  color: string;
}

export const FLOOR_CODE_NAMES: Record<IndoorFloorId, string> = {
  0: 'G',
  1: '1F',
  2: '2F',
};

export const SKILL_CENTER_OUTLINE_RING: Array<[number, number]> = [
  [79.5912994, 18.0020006], // v0: Front-Left (SW)
  [79.591537, 18.0023792],  // v1: Front-Right (NE) — 48.83m road-facing SE frontage
  [79.591268, 18.0025337],  // v2: Back-Right (N)
  [79.5912327, 18.0024774], // v3: Back step east
  [79.59119, 18.0025019],   // v4: Back hall projection east
  [79.5910264, 18.0022413], // v5: Back hall projection west
  [79.5910691, 18.0022167], // v6: Back step west
  [79.5910304, 18.0021551], // v7: Outer left wall NW
  [79.5912994, 18.0020006],
];

// Orthonormal local frame anchored at v0 (Front-Left SW corner):
// u axis -> Front-Left to Front-Right (0..48.83m along SE front)
// v axis -> Front to Back (0..38.5m into building NW)
const ORIGIN_LNG = 79.5912994;
const ORIGIN_LAT = 18.0020006;
const COS_18 = Math.cos((18.0 * Math.PI) / 180);
const UX = 0.5152;
const UY = 0.8571;
const VX = -UY;
const VY = UX;

/** Convert building-local meters (u across frontage 0..48.8, depth front->back 0..38.5) to WGS84. */
export function skillCenterMetersToGeo(uMeters: number, depthMeters: number): [number, number] {
  const eastMeters = uMeters * UX + depthMeters * VX;
  const northMeters = uMeters * UY + depthMeters * VY;
  const lng = ORIGIN_LNG + eastMeters / (111320 * COS_18);
  const lat = ORIGIN_LAT + northMeters / 110540;
  return [Number(lng.toFixed(7)), Number(lat.toFixed(7))];
}

export function skillCenterMetersToLatLng(uMeters: number, depthMeters: number): { lat: number; lng: number } {
  const [lng, lat] = skillCenterMetersToGeo(uMeters, depthMeters);
  return { lat, lng };
}

function makeWallSegment(
  u1: number,
  d1: number,
  u2: number,
  d2: number,
  thicknessM = 0.38,
  color = '#4a4741',
  height = 2.8
) {
  const du = u2 - u1;
  const dd = d2 - d1;
  const len = Math.hypot(du, dd) || 1;
  const nu = (-dd / len) * (thicknessM / 2);
  const nd = (du / len) * (thicknessM / 2);
  const corners: Array<[number, number]> = [
    skillCenterMetersToGeo(u1 + nu, d1 + nd),
    skillCenterMetersToGeo(u2 + nu, d2 + nd),
    skillCenterMetersToGeo(u2 - nu, d2 - nd),
    skillCenterMetersToGeo(u1 - nu, d1 - nd),
    skillCenterMetersToGeo(u1 + nu, d1 + nd),
  ];
  return { coords: corners, color, height };
}

function makeRoomBoxOutline(
  uMin: number,
  dMin: number,
  uMax: number,
  dMax: number,
  height = 2.4,
  color = '#44413c'
) {
  return [
    makeWallSegment(uMin, dMin, uMax, dMin, 0.34, color, height),
    makeWallSegment(uMax, dMin, uMax, dMax, 0.34, color, height),
    makeWallSegment(uMax, dMax, uMin, dMax, 0.34, color, height),
    makeWallSegment(uMin, dMax, uMin, dMin, 0.34, color, height),
  ];
}

function makeRoomFootprint(uMin: number, dMin: number, uMax: number, dMax: number): Array<[number, number]> {
  return [
    skillCenterMetersToGeo(uMin, dMin),
    skillCenterMetersToGeo(uMax, dMin),
    skillCenterMetersToGeo(uMax, dMax),
    skillCenterMetersToGeo(uMin, dMax),
    skillCenterMetersToGeo(uMin, dMin),
  ];
}

function makePerimeterShellWalls(hasEntranceDoorway: boolean) {
  const outerColor = '#dfd3bf';
  const h = 2.95;
  const frontSegments = hasEntranceDoorway
    ? [
        makeWallSegment(0.25, 0.25, 20.6, 0.25, 0.44, outerColor, h),
        makeWallSegment(26.4, 0.25, 48.55, 0.25, 0.44, outerColor, h),
      ]
    : [makeWallSegment(0.25, 0.25, 48.55, 0.25, 0.44, outerColor, h)];

  return [
    ...frontSegments,
    makeWallSegment(0.25, 0.25, 0.25, 33.0, 0.44, outerColor, h),
    makeWallSegment(0.25, 33.0, 8.0, 33.0, 0.44, outerColor, h),
    makeWallSegment(8.0, 33.0, 8.0, 38.2, 0.44, outerColor, h),
    makeWallSegment(8.0, 38.2, 41.4, 38.2, 0.44, outerColor, h),
    makeWallSegment(41.4, 38.2, 41.4, 33.0, 0.44, outerColor, h),
    makeWallSegment(41.4, 33.0, 48.55, 33.0, 0.44, outerColor, h),
    makeWallSegment(48.55, 33.0, 48.55, 0.25, 0.44, outerColor, h),
  ];
}

// ---------------------------------------------------------------------------
// 1. Visual Cutaway Wall & Corridor Blueprints per Floor (Using True Notched Footprint)
// ---------------------------------------------------------------------------
const FLOOR_SLAB_INNER: Array<[number, number]> = [
  skillCenterMetersToGeo(0.4, 0.4),
  skillCenterMetersToGeo(48.4, 0.4),
  skillCenterMetersToGeo(48.4, 32.8),
  skillCenterMetersToGeo(41.2, 32.8),
  skillCenterMetersToGeo(41.2, 38.0),
  skillCenterMetersToGeo(8.2, 38.0),
  skillCenterMetersToGeo(8.2, 32.8),
  skillCenterMetersToGeo(0.4, 32.8),
  skillCenterMetersToGeo(0.4, 0.4),
];

export const SKILL_CENTER_FLOOR_BLUEPRINTS: Record<IndoorFloorId, IndoorFloorBlueprint> = {
  0: {
    floor: 0,
    code: 'G',
    title: 'Ground Floor',
    floorSlabPolygon: FLOOR_SLAB_INNER,
    wallPolygons: [
      ...makePerimeterShellWalls(true),
      // Canteen (front wall has door gap at u=16..19.5)
      makeWallSegment(11.4, 9.2, 16.0, 9.2, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(19.5, 9.2, 24.4, 9.2, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(11.4, 9.2, 11.4, 37.6, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(24.4, 9.2, 24.4, 37.6, 0.4, '#d4c7b3', 2.8),
      // Exam Hall (front wall has door gap at u=29.2..32.8)
      makeWallSegment(24.4, 9.2, 29.2, 9.2, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(32.8, 9.2, 37.4, 9.2, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(37.4, 9.2, 37.4, 37.6, 0.4, '#d4c7b3', 2.8),
      // Left Bathrooms (East-facing doors at d=13..15 & d=18..20)
      makeWallSegment(7.4, 11.0, 7.4, 13.0, 0.36, '#cbbda7', 2.6),
      makeWallSegment(7.4, 15.0, 7.4, 18.0, 0.36, '#cbbda7', 2.6),
      makeWallSegment(7.4, 20.0, 7.4, 22.0, 0.36, '#cbbda7', 2.6),
      makeWallSegment(0.6, 11.0, 7.4, 11.0, 0.36, '#cbbda7', 2.6),
      makeWallSegment(0.6, 22.0, 7.4, 22.0, 0.36, '#cbbda7', 2.6),
      // Front-Right Storage room (West-facing door at u=41.2, d=8.8..10.6; SOLID wall above Storage Room at d=13.5)
      makeWallSegment(41.2, 7.2, 41.2, 8.8, 0.36, '#cbbda7', 2.6),
      makeWallSegment(41.2, 10.6, 41.2, 13.5, 0.36, '#cbbda7', 2.6),
      makeWallSegment(37.4, 13.5, 48.2, 13.5, 0.48, '#c2b197', 3.0), // No right wing north on G
      // Lift enclosure inside front foyer
      ...makeRoomBoxOutline(33.2, 0.8, 37.2, 4.6, 2.8, '#38bdf8'),
    ],
    corridorLines: [
      // Entrance to foyer center & lobby east-west
      [skillCenterMetersToGeo(23.5, 0.6), skillCenterMetersToGeo(23.5, 5.2)],
      [skillCenterMetersToGeo(9.6, 5.2), skillCenterMetersToGeo(39.4, 5.2)],
      // Front-Left Stairs & Back-Left Stairs via Left Corridor
      [skillCenterMetersToGeo(5.0, 3.6), skillCenterMetersToGeo(9.6, 5.2)],
      [skillCenterMetersToGeo(9.6, 5.2), skillCenterMetersToGeo(9.6, 27.6)],
      [skillCenterMetersToGeo(9.6, 27.6), skillCenterMetersToGeo(4.8, 27.6)],
      // Doors off G corridors (strictly sketch-drawn doors)
      [skillCenterMetersToGeo(17.8, 5.2), skillCenterMetersToGeo(17.8, 13.5)], // Canteen front door
      [skillCenterMetersToGeo(31.0, 5.2), skillCenterMetersToGeo(31.0, 13.5)], // Exam hall front door
      [skillCenterMetersToGeo(9.6, 14.0), skillCenterMetersToGeo(5.2, 14.0)],  // Female washroom east door
      [skillCenterMetersToGeo(9.6, 19.0), skillCenterMetersToGeo(5.2, 19.0)],  // Male washroom east door
      [skillCenterMetersToGeo(35.2, 5.2), skillCenterMetersToGeo(35.2, 3.0)],  // Lift inside foyer
      [skillCenterMetersToGeo(39.4, 5.2), skillCenterMetersToGeo(44.2, 3.6)],  // Front-right stairs
      [skillCenterMetersToGeo(39.4, 5.2), skillCenterMetersToGeo(39.4, 9.7)],
      [skillCenterMetersToGeo(39.4, 9.7), skillCenterMetersToGeo(44.0, 9.7)],  // Storage room west door
    ],
    barrierLines: [
      [skillCenterMetersToGeo(37.4, 13.5), skillCenterMetersToGeo(48.2, 13.5)],
    ],
  },
  1: {
    floor: 1,
    code: '1F',
    title: '1st Floor',
    floorSlabPolygon: FLOOR_SLAB_INNER,
    wallPolygons: [
      ...makePerimeterShellWalls(false),
      // Open space atrium balustrade
      ...makeRoomBoxOutline(12.2, 0.9, 31.8, 5.2, 1.3, '#c77d32'),
      // Lecture Hall 1 (ONLY West door at u=11.4, d=20.0..22.8)
      makeWallSegment(11.4, 9.4, 11.4, 20.0, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(11.4, 22.8, 11.4, 37.6, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(11.4, 9.4, 24.4, 9.4, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(24.4, 9.4, 24.4, 37.6, 0.4, '#d4c7b3', 2.8),
      // Lecture Hall 2 (ONLY East door at u=37.4, d=20.0..22.8)
      makeWallSegment(24.4, 9.4, 37.4, 9.4, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(37.4, 9.4, 37.4, 20.0, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(37.4, 22.8, 37.4, 37.6, 0.4, '#d4c7b3', 2.8),
      // Left Wing: Store room (East door d=9.8..11.6) & Boys Washroom (North door u=3.6..5.4, d=20.6)
      makeWallSegment(7.4, 7.6, 7.4, 9.8, 0.36, '#cbbda7', 2.6),
      makeWallSegment(7.4, 11.6, 7.4, 20.6, 0.36, '#cbbda7', 2.6),
      makeWallSegment(0.6, 14.2, 7.4, 14.2, 0.36, '#cbbda7', 2.6),
      makeWallSegment(0.6, 20.6, 3.6, 20.6, 0.36, '#cbbda7', 2.6),
      makeWallSegment(5.4, 20.6, 7.4, 20.6, 0.36, '#cbbda7', 2.6),
      // Right Wing: Girls Washroom (North door u=43.8..45.6, d=20.2)
      makeWallSegment(41.4, 13.6, 48.2, 13.6, 0.36, '#cbbda7', 2.6),
      makeWallSegment(41.4, 13.6, 41.4, 20.2, 0.36, '#cbbda7', 2.6),
      makeWallSegment(41.4, 20.2, 43.8, 20.2, 0.36, '#cbbda7', 2.6),
      makeWallSegment(45.6, 20.2, 48.2, 20.2, 0.36, '#cbbda7', 2.6),
      // Lift
      ...makeRoomBoxOutline(33.2, 0.8, 37.2, 4.6, 2.8, '#38bdf8'),
    ],
    corridorLines: [
      // Front-Left Stairs -> Atrium front walkway -> Lift / Front-Right Stairs
      [skillCenterMetersToGeo(5.0, 3.6), skillCenterMetersToGeo(9.6, 6.8)],
      [skillCenterMetersToGeo(9.6, 6.8), skillCenterMetersToGeo(39.3, 6.8)],
      [skillCenterMetersToGeo(35.2, 6.8), skillCenterMetersToGeo(35.2, 3.0)], // Lift
      [skillCenterMetersToGeo(39.3, 6.8), skillCenterMetersToGeo(44.2, 3.6)], // Front-Right stairs
      // Continuous Left Wing Corridor
      [skillCenterMetersToGeo(9.6, 6.8), skillCenterMetersToGeo(9.6, 27.6)],
      [skillCenterMetersToGeo(9.6, 27.6), skillCenterMetersToGeo(4.8, 27.6)], // Back-Left stairs
      [skillCenterMetersToGeo(9.6, 10.8), skillCenterMetersToGeo(4.8, 10.8)], // Store Room east door
      [skillCenterMetersToGeo(9.6, 22.2), skillCenterMetersToGeo(4.5, 22.2)],
      [skillCenterMetersToGeo(4.5, 22.2), skillCenterMetersToGeo(4.5, 18.0)], // Boys Washroom north door
      [skillCenterMetersToGeo(9.6, 21.4), skillCenterMetersToGeo(15.5, 21.4)], // Lec Hall 1 west door
      // Continuous Right Wing Corridor (connects Lift/Front-Right Stairs north to Lec 2 & Back-Right Stairs)
      [skillCenterMetersToGeo(39.3, 6.8), skillCenterMetersToGeo(39.3, 27.6)],
      [skillCenterMetersToGeo(39.3, 27.6), skillCenterMetersToGeo(44.4, 27.6)], // Back-Right stairs
      [skillCenterMetersToGeo(39.3, 22.0), skillCenterMetersToGeo(44.6, 22.0)],
      [skillCenterMetersToGeo(44.6, 22.0), skillCenterMetersToGeo(44.6, 17.5)], // Girls Washroom north door
      [skillCenterMetersToGeo(39.3, 21.4), skillCenterMetersToGeo(33.0, 21.4)], // Lec Hall 2 east door
    ],
    barrierLines: [],
  },
  2: {
    floor: 2,
    code: '2F',
    title: '2nd Floor',
    floorSlabPolygon: FLOOR_SLAB_INNER,
    wallPolygons: [
      ...makePerimeterShellWalls(false),
      // Skill Lab / National Emergency Life Support Hall (Front bay enclosing Lift on its right side; ONLY Left & Right doors)
      makeWallSegment(11.4, 0.8, 38.6, 0.8, 0.4, '#c77d32', 2.8),
      makeWallSegment(11.4, 9.2, 38.6, 9.2, 0.44, '#c77d32', 2.8),
      // Skill Lab Left Wall (door at d=4.0..6.2)
      makeWallSegment(11.4, 0.8, 11.4, 4.0, 0.4, '#c77d32', 2.8),
      makeWallSegment(11.4, 6.2, 11.4, 9.2, 0.4, '#c77d32', 2.8),
      // Skill Lab Right Wall enclosing Lift at u=33.2..37.2 inside Skill Lab (door at u=38.6, d=4.0..6.2)
      makeWallSegment(38.6, 0.8, 38.6, 4.0, 0.4, '#c77d32', 2.8),
      makeWallSegment(38.6, 6.2, 38.6, 9.2, 0.4, '#c77d32', 2.8),
      ...makeRoomBoxOutline(33.2, 0.9, 37.2, 4.6, 2.8, '#38bdf8'),
      // SOLID PARTITION BARRIERS blocking front stairs from rear wings on BOTH Left & Right sides
      makeWallSegment(0.5, 9.2, 11.4, 9.2, 0.56, '#d83a2f', 3.1),
      makeWallSegment(38.6, 9.2, 48.3, 9.2, 0.56, '#d83a2f', 3.1),
      // Lecture Hall 3 (ONLY West door at u=11.4, d=21.2..24.0)
      makeWallSegment(11.4, 9.2, 11.4, 21.2, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(11.4, 24.0, 11.4, 37.6, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(24.4, 9.2, 24.4, 37.6, 0.4, '#d4c7b3', 2.8),
      // Lecture Hall 4 (ONLY East door at u=37.4, d=21.2..24.0)
      makeWallSegment(37.4, 9.2, 37.4, 21.2, 0.4, '#d4c7b3', 2.8),
      makeWallSegment(37.4, 24.0, 37.4, 37.6, 0.4, '#d4c7b3', 2.8),
      // Upper-Left Boys Washroom (North door u=3.6..5.4, d=19.8)
      makeWallSegment(7.4, 9.2, 7.4, 19.8, 0.36, '#cbbda7', 2.6),
      makeWallSegment(0.6, 19.8, 3.6, 19.8, 0.36, '#cbbda7', 2.6),
      makeWallSegment(5.4, 19.8, 7.4, 19.8, 0.36, '#cbbda7', 2.6),
      // Upper-Right Ladies Toilets (Photo 016 next to Back-Right Stairs & Lec Hall 4)
      makeWallSegment(41.4, 14.0, 41.4, 20.0, 0.36, '#cbbda7', 2.6),
      makeWallSegment(41.4, 20.0, 43.8, 20.0, 0.36, '#cbbda7', 2.6),
      makeWallSegment(45.6, 20.0, 48.2, 20.0, 0.36, '#cbbda7', 2.6),
    ],
    corridorLines: [
      // Zone 2A Front Bay (Front-Left Stairs <-> Skill Lab Left Door <-> Skill Lab / Lift <-> Skill Lab Right Door <-> Front-Right Stairs)
      [skillCenterMetersToGeo(5.0, 4.2), skillCenterMetersToGeo(11.4, 5.1)],
      [skillCenterMetersToGeo(11.4, 5.1), skillCenterMetersToGeo(38.6, 5.1)],
      [skillCenterMetersToGeo(35.2, 5.1), skillCenterMetersToGeo(35.2, 3.0)], // Lift inside Skill Lab
      [skillCenterMetersToGeo(38.6, 5.1), skillCenterMetersToGeo(44.2, 4.2)],
      // Zone 2B Upper-Left Isolated Bay (Back-Left Stairs <-> Boys Washroom North Door & Lec Hall 3 West Door)
      [skillCenterMetersToGeo(4.8, 27.6), skillCenterMetersToGeo(9.6, 27.6)],
      [skillCenterMetersToGeo(9.6, 27.6), skillCenterMetersToGeo(9.6, 21.8)],
      [skillCenterMetersToGeo(9.6, 22.6), skillCenterMetersToGeo(15.5, 22.6)], // Lec Hall 3 west door
      [skillCenterMetersToGeo(9.6, 21.8), skillCenterMetersToGeo(4.5, 21.8)],
      [skillCenterMetersToGeo(4.5, 21.8), skillCenterMetersToGeo(4.5, 16.5)], // Boys Washroom north door
      // Zone 2C Upper-Right Isolated Bay (Back-Right Stairs <-> Ladies Toilets & Lec Hall 4 East Door)
      [skillCenterMetersToGeo(44.4, 27.6), skillCenterMetersToGeo(39.3, 27.6)],
      [skillCenterMetersToGeo(39.3, 27.6), skillCenterMetersToGeo(39.3, 21.8)],
      [skillCenterMetersToGeo(39.3, 22.6), skillCenterMetersToGeo(33.0, 22.6)], // Lec Hall 4 east door
      [skillCenterMetersToGeo(39.3, 21.8), skillCenterMetersToGeo(44.6, 21.8)],
      [skillCenterMetersToGeo(44.6, 21.8), skillCenterMetersToGeo(44.6, 17.5)], // Ladies Toilets (Photo 016)
    ],
    barrierLines: [
      [skillCenterMetersToGeo(0.5, 9.2), skillCenterMetersToGeo(11.4, 9.2)],
      [skillCenterMetersToGeo(38.6, 9.2), skillCenterMetersToGeo(48.3, 9.2)],
    ],
  },
};

// ---------------------------------------------------------------------------
// 2. Navigable Multi-Floor Nodes, Edges & Room Destinations
// ---------------------------------------------------------------------------
function makeNode(
  id: string,
  floor: IndoorFloorId,
  uM: number,
  dM: number,
  label: string,
  kind: IndoorNavNode['kind'],
  shaftId?: string
): IndoorNavNode {
  const { lat, lng } = skillCenterMetersToLatLng(uM, dM);
  return { id, floor, lat, lng, label, kind, shaftId };
}

export const SKILL_CENTER_NAV_NODES: IndoorNavNode[] = [
  // GROUND FLOOR (0)
  makeNode('sc-g-entrance', 0, 23.5, 0.8, 'Skill Centre Entrance', 'entrance'),
  makeNode('sc-g-foyer-c', 0, 23.5, 5.2, 'Ground Foyer', 'corridor'),
  makeNode('sc-g-foyer-l', 0, 9.6, 5.2, 'Ground Foyer West', 'corridor'),
  makeNode('sc-g-foyer-r', 0, 39.4, 5.2, 'Ground Foyer East', 'corridor'),
  makeNode('sc-g-canteen', 0, 17.8, 13.5, 'Hut Kitchen (Canteen)', 'room'),
  makeNode('sc-g-exam-hall', 0, 31.0, 13.5, 'Examination Hall - 1', 'room'),
  makeNode('sc-g-storage', 0, 44.0, 9.7, 'Storage Room (G)', 'room'),
  makeNode('sc-g-corr-l-fem', 0, 9.6, 14.0, 'Ground Left Corridor South', 'corridor'),
  makeNode('sc-g-corr-l-male', 0, 9.6, 19.0, 'Ground Left Corridor North', 'corridor'),
  makeNode('sc-g-ladies', 0, 5.2, 14.0, 'Ladies Toilets (G)', 'room'),
  makeNode('sc-g-gents', 0, 5.2, 19.0, 'Gents Toilets (G)', 'room'),
  makeNode('sc-g-stair-fl', 0, 5.0, 3.6, 'Front-Left Stairs (G)', 'stair', 'stair-fl'),
  makeNode('sc-g-stair-bl', 0, 4.8, 27.6, 'Back-Left Stairs (G)', 'stair', 'stair-bl'),
  makeNode('sc-g-stair-fr', 0, 44.2, 3.6, 'Front-Right Stairs (G)', 'stair', 'stair-fr'),
  makeNode('sc-g-lift', 0, 35.2, 3.0, 'Working Lift (G)', 'lift', 'main-lift'),

  // 1ST FLOOR (1)
  makeNode('sc-1-atrium-l', 1, 9.6, 6.8, '1F Atrium West Walkway', 'corridor'),
  makeNode('sc-1-atrium-c', 1, 22.0, 6.8, '1F Open Space Atrium', 'room'),
  makeNode('sc-1-atrium-r', 1, 35.2, 6.8, '1F Lift Lobby', 'corridor'),
  makeNode('sc-1-corr-re', 1, 39.3, 6.8, '1F East Lobby', 'corridor'),
  makeNode('sc-1-corr-l-store', 1, 9.6, 10.8, '1F Left Corridor South', 'corridor'),
  makeNode('sc-1-store', 1, 4.8, 10.8, 'Store Room (1F)', 'room'),
  makeNode('sc-1-corr-l-lec1', 1, 9.6, 21.4, '1F Lecture Hall 1 Entry', 'corridor'),
  makeNode('sc-1-lec1', 1, 15.5, 21.4, 'Lecture Hall - 1', 'room'),
  makeNode('sc-1-corr-l-wash', 1, 4.5, 22.2, '1F Boys Washroom Approach', 'corridor'),
  makeNode('sc-1-boys-wash', 1, 4.5, 18.0, 'Boys Washroom (1F)', 'room'),
  makeNode('sc-1-corr-l-bl', 1, 9.6, 27.6, '1F Back-Left Stair Landing', 'corridor'),
  makeNode('sc-1-corr-r-lec2', 1, 39.3, 21.4, '1F Lecture Gallery 2 Entry', 'corridor'),
  makeNode('sc-1-lec2', 1, 33.0, 21.4, 'Lecture Gallery - 2', 'room'),
  makeNode('sc-1-corr-r-wash', 1, 44.6, 22.0, '1F Ladies Toilets Approach', 'corridor'),
  makeNode('sc-1-girls-wash', 1, 44.6, 17.5, 'Ladies Toilets (1F)', 'room'),
  makeNode('sc-1-corr-r-br', 1, 39.3, 27.6, '1F Back-Right Stair Landing', 'corridor'),
  makeNode('sc-1-stair-fl', 1, 5.0, 3.6, 'Front-Left Stairs (1F)', 'stair', 'stair-fl'),
  makeNode('sc-1-stair-bl', 1, 4.8, 27.6, 'Back-Left Stairs (1F)', 'stair', 'stair-bl'),
  makeNode('sc-1-stair-fr', 1, 44.2, 3.6, 'Front-Right Stairs (1F)', 'stair', 'stair-fr'),
  makeNode('sc-1-stair-br', 1, 44.4, 27.6, 'Back-Right Stairs (1F)', 'stair', 'stair-br'),
  makeNode('sc-1-lift', 1, 35.2, 3.0, 'Working Lift (1F)', 'lift', 'main-lift'),

  // 2ND FLOOR (2) — Strictly 3 Walled Zones: Front Bay (2A), Back-Left Bay (2B), Back-Right Bay (2C)
  makeNode('sc-2-skill-lab', 2, 24.5, 5.1, 'Emergency Life Support Skill Lab', 'room'),
  makeNode('sc-2-door-l', 2, 11.4, 5.1, 'Skill Lab West Door', 'door'),
  makeNode('sc-2-door-r', 2, 38.6, 5.1, 'Skill Lab East Door', 'door'),
  makeNode('sc-2-lift', 2, 35.2, 3.0, 'Working Lift (Inside Skill Lab 2F)', 'lift', 'main-lift'),
  makeNode('sc-2-stair-fl', 2, 5.0, 4.2, 'Front-Left Stairs (2F)', 'stair', 'stair-fl'),
  makeNode('sc-2-stair-fr', 2, 44.2, 4.2, 'Front-Right Stairs (2F)', 'stair', 'stair-fr'),
  // Zone 2B: Back-Left Stairs <-> Boys Washroom & Lec Hall 3 (walled off from Front-Left Stairs)
  makeNode('sc-2-stair-bl', 2, 4.8, 27.6, 'Back-Left Stairs (2F)', 'stair', 'stair-bl'),
  makeNode('sc-2-corr-bl', 2, 9.6, 22.6, '2F Back-Left Corridor', 'corridor'),
  makeNode('sc-2-lec3', 2, 15.5, 22.6, 'Lecture Hall - 3', 'room'),
  makeNode('sc-2-corr-l-wash', 2, 4.5, 21.8, '2F Gents Toilets Approach', 'corridor'),
  makeNode('sc-2-boys-wash', 2, 4.5, 16.5, 'Gents Toilets (2F)', 'room'),
  // Zone 2C: Back-Right Stairs <-> Ladies Toilets & Lec Hall 4 (walled off from Front-Right Stairs — NO right connecting hall)
  makeNode('sc-2-stair-br', 2, 44.4, 27.6, 'Back-Right Stairs (2F)', 'stair', 'stair-br'),
  makeNode('sc-2-corr-br', 2, 39.3, 22.6, '2F Back-Right Corridor', 'corridor'),
  makeNode('sc-2-lec4', 2, 33.0, 22.6, 'Lecture Hall - 4', 'room'),
  makeNode('sc-2-corr-r-wash', 2, 44.6, 21.8, '2F Ladies Toilets Approach', 'corridor'),
  makeNode('sc-2-girls-wash', 2, 44.6, 17.5, 'Ladies Toilets (2F)', 'room'),
];

const NODE_LOOKUP = new Map(SKILL_CENTER_NAV_NODES.map((n) => [n.id, n]));

function edgeDistM(aId: string, bId: string): number {
  const a = NODE_LOOKUP.get(aId);
  const b = NODE_LOOKUP.get(bId);
  if (!a || !b) return 5;
  const dLat = (b.lat - a.lat) * 110540;
  const dLng = (b.lng - a.lng) * 111320 * COS_18;
  return Math.max(2, Math.round(Math.hypot(dLat, dLng)));
}

function walkEdge(a: string, b: string): IndoorNavEdge {
  return { from: a, to: b, distanceMeters: edgeDistM(a, b), kind: 'walk' };
}

export const SKILL_CENTER_NAV_EDGES: IndoorNavEdge[] = [
  // GROUND FLOOR WALKS
  walkEdge('sc-g-entrance', 'sc-g-foyer-c'),
  walkEdge('sc-g-foyer-c', 'sc-g-foyer-l'),
  walkEdge('sc-g-foyer-c', 'sc-g-canteen'),
  walkEdge('sc-g-foyer-c', 'sc-g-exam-hall'),
  walkEdge('sc-g-foyer-c', 'sc-g-lift'),
  walkEdge('sc-g-lift', 'sc-g-foyer-r'),
  walkEdge('sc-g-foyer-r', 'sc-g-stair-fr'),
  walkEdge('sc-g-foyer-r', 'sc-g-storage'),
  walkEdge('sc-g-foyer-l', 'sc-g-stair-fl'),
  walkEdge('sc-g-foyer-l', 'sc-g-corr-l-fem'),
  walkEdge('sc-g-corr-l-fem', 'sc-g-ladies'),
  walkEdge('sc-g-corr-l-fem', 'sc-g-corr-l-male'),
  walkEdge('sc-g-corr-l-male', 'sc-g-gents'),
  walkEdge('sc-g-corr-l-male', 'sc-g-stair-bl'),

  // 1ST FLOOR WALKS
  walkEdge('sc-1-stair-fl', 'sc-1-atrium-l'),
  walkEdge('sc-1-atrium-l', 'sc-1-atrium-c'),
  walkEdge('sc-1-atrium-c', 'sc-1-atrium-r'),
  walkEdge('sc-1-atrium-r', 'sc-1-lift'),
  walkEdge('sc-1-atrium-r', 'sc-1-corr-re'),
  walkEdge('sc-1-corr-re', 'sc-1-stair-fr'),
  // 1F Left Wing
  walkEdge('sc-1-atrium-l', 'sc-1-corr-l-store'),
  walkEdge('sc-1-corr-l-store', 'sc-1-store'),
  walkEdge('sc-1-corr-l-store', 'sc-1-corr-l-lec1'),
  walkEdge('sc-1-corr-l-lec1', 'sc-1-lec1'),
  walkEdge('sc-1-corr-l-lec1', 'sc-1-corr-l-wash'),
  walkEdge('sc-1-corr-l-wash', 'sc-1-boys-wash'),
  walkEdge('sc-1-corr-l-lec1', 'sc-1-corr-l-bl'),
  walkEdge('sc-1-corr-l-bl', 'sc-1-stair-bl'),
  // 1F Right Wing
  walkEdge('sc-1-corr-re', 'sc-1-corr-r-lec2'),
  walkEdge('sc-1-corr-r-lec2', 'sc-1-lec2'),
  walkEdge('sc-1-corr-r-lec2', 'sc-1-corr-r-wash'),
  walkEdge('sc-1-corr-r-wash', 'sc-1-girls-wash'),
  walkEdge('sc-1-corr-r-lec2', 'sc-1-corr-r-br'),
  walkEdge('sc-1-corr-r-br', 'sc-1-stair-br'),

  // 2ND FLOOR WALKS (Strictly 3 isolated bays respecting wall dividers)
  // Bay 2A: Front-Left Stairs <-> Skill Lab Left Door <-> Skill Lab + Lift <-> Skill Lab Right Door <-> Front-Right Stairs
  walkEdge('sc-2-stair-fl', 'sc-2-door-l'),
  walkEdge('sc-2-door-l', 'sc-2-skill-lab'),
  walkEdge('sc-2-skill-lab', 'sc-2-lift'),
  walkEdge('sc-2-skill-lab', 'sc-2-door-r'),
  walkEdge('sc-2-door-r', 'sc-2-stair-fr'),
  // Bay 2B: Back-Left Stairs <-> Lec Hall 3 & Gents Toilets (walled off from Bay 2A)
  walkEdge('sc-2-stair-bl', 'sc-2-corr-bl'),
  walkEdge('sc-2-corr-bl', 'sc-2-lec3'),
  walkEdge('sc-2-corr-bl', 'sc-2-corr-l-wash'),
  walkEdge('sc-2-corr-l-wash', 'sc-2-boys-wash'),
  // Bay 2C: Back-Right Stairs <-> Lec Hall 4 & Ladies Toilets (walled off from Bay 2A)
  walkEdge('sc-2-stair-br', 'sc-2-corr-br'),
  walkEdge('sc-2-corr-br', 'sc-2-lec4'),
  walkEdge('sc-2-corr-br', 'sc-2-corr-r-wash'),
  walkEdge('sc-2-corr-r-wash', 'sc-2-girls-wash'),

  // VERTICAL SHAFTS (Exact reference-sketch continuity!)
  // Working Lift (G <-> 1F <-> 2F; emerges inside Skill Lab on 2F)
  { from: 'sc-g-lift', to: 'sc-1-lift', distanceMeters: 6, kind: 'lift' },
  { from: 'sc-1-lift', to: 'sc-2-lift', distanceMeters: 6, kind: 'lift' },
  // Front-Left Stairs (G <-> 1F <-> 2F)
  { from: 'sc-g-stair-fl', to: 'sc-1-stair-fl', distanceMeters: 10, kind: 'stair' },
  { from: 'sc-1-stair-fl', to: 'sc-2-stair-fl', distanceMeters: 10, kind: 'stair' },
  // Back-Left Stairs (G <-> 1F <-> 2F)
  { from: 'sc-g-stair-bl', to: 'sc-1-stair-bl', distanceMeters: 10, kind: 'stair' },
  { from: 'sc-1-stair-bl', to: 'sc-2-stair-bl', distanceMeters: 10, kind: 'stair' },
  // Front-Right Stairs (G <-> 1F <-> 2F)
  { from: 'sc-g-stair-fr', to: 'sc-1-stair-fr', distanceMeters: 10, kind: 'stair' },
  { from: 'sc-1-stair-fr', to: 'sc-2-stair-fr', distanceMeters: 10, kind: 'stair' },
  // Back-Right Stairs (STRICTLY 1F <-> 2F ONLY — no Back-Right stairs on Ground Floor!)
  { from: 'sc-1-stair-br', to: 'sc-2-stair-br', distanceMeters: 10, kind: 'stair' },
];

// ---------------------------------------------------------------------------
// 3. Display POIs across Floors G, 1F, and 2F
// ---------------------------------------------------------------------------
function makePoi(
  id: string,
  nodeId: string,
  name: string,
  shortLabel: string,
  kind: IndoorRoomKind,
  isDestination: boolean,
  signageCue: string,
  footprintPolygon: Array<[number, number]>,
  fillColor: string,
  connectedFloors?: IndoorFloorId[]
): IndoorRoomPoi {
  const node = NODE_LOOKUP.get(nodeId)!;
  return {
    id,
    buildingId: 'kmc-skill-center',
    name,
    shortLabel,
    floor: node.floor,
    kind,
    lat: node.lat,
    lng: node.lng,
    nodeId,
    isDestination,
    signageCue,
    footprintPolygon,
    fillColor,
    ...(connectedFloors ? { connectedFloors } : {}),
  };
}

export const SKILL_CENTER_ROOM_POIS: IndoorRoomPoi[] = [
  // GROUND FLOOR (0)
  makePoi(
    'poi-g-entrance',
    'sc-g-entrance',
    'Skill Centre Entrance (G)',
    'Entrance',
    'entrance',
    true,
    'Main porch sign: NATIONAL EMERGENCY LIFE SUPPORT SKILL CENTRE',
    makeRoomFootprint(19.6, 0.4, 27.6, 5.0),
    '#4f322c'
  ),
  makePoi(
    'poi-g-canteen',
    'sc-g-canteen',
    'Hut Kitchen Canteen (G)',
    'Canteen',
    'canteen',
    true,
    'Sign: HUT KITCHEN | హట్ కిచెన్ • Xerox Available inside',
    makeRoomFootprint(11.6, 9.4, 24.2, 37.2),
    '#22543d'
  ),
  makePoi(
    'poi-g-exam',
    'sc-g-exam-hall',
    'Examination Hall - 1 (G)',
    'Exam Hall',
    'hall',
    true,
    'Blue marquee: EXAMINATION HALL - 1 (Front Foyer Right)',
    makeRoomFootprint(24.6, 9.4, 37.2, 37.2),
    '#264059'
  ),
  makePoi(
    'poi-g-ladies',
    'sc-g-ladies',
    'Ladies Toilets (G)',
    'Ladies WC',
    'washroom',
    true,
    'Blue LADIES TOILETS plaque • Ground Left Wing',
    makeRoomFootprint(0.8, 11.2, 7.2, 16.4),
    '#343d4d'
  ),
  makePoi(
    'poi-g-gents',
    'sc-g-gents',
    'Gents Toilets (G)',
    'Gents WC',
    'washroom',
    true,
    'Ground Left Wing north washroom door',
    makeRoomFootprint(0.8, 16.6, 7.2, 21.8),
    '#343d4d'
  ),
  makePoi(
    'poi-g-storage',
    'sc-g-storage',
    'Storage Room (G)',
    'Storage',
    'storage',
    false,
    'Lower-right foyer beside Front-Right Stairs',
    makeRoomFootprint(41.4, 7.4, 48.0, 13.3),
    '#433c34'
  ),
  makePoi(
    'poi-g-lift',
    'sc-g-lift',
    'Working Lift (G)',
    'Lift',
    'lift',
    false,
    'White WORKING LIFT sign • Ground Foyer right of Entrance',
    makeRoomFootprint(33.3, 0.9, 37.1, 4.5),
    '#1c5273',
    [0, 1, 2]
  ),
  makePoi(
    'poi-g-stair-fl',
    'sc-g-stair-fl',
    'Front-Left Stairs (G)',
    'Stairs FL',
    'stair',
    false,
    'Directional sign: Skill Center ->',
    makeRoomFootprint(1.0, 0.8, 8.2, 5.6),
    '#6a4b1f',
    [0, 1, 2]
  ),
  makePoi(
    'sc-g-stair-bl',
    'sc-g-stair-bl',
    'Back-Left Stairs (G)',
    'Stairs BL',
    'stair',
    false,
    'North-West corner stairs past Bathrooms',
    makeRoomFootprint(1.0, 24.5, 8.0, 32.0),
    '#6a4b1f',
    [0, 1, 2]
  ),
  makePoi(
    'poi-g-stair-fr',
    'sc-g-stair-fr',
    'Front-Right Stairs (G)',
    'Stairs FR',
    'stair',
    false,
    'Blue STAIRCASE pillar plaque • beside Working Lift',
    makeRoomFootprint(40.8, 0.8, 48.0, 5.6),
    '#6a4b1f',
    [0, 1, 2]
  ),

  // 1ST FLOOR (1)
  makePoi(
    'poi-1-atrium',
    'sc-1-atrium-c',
    'Open Space Atrium (1F)',
    'Atrium',
    'atrium',
    false,
    'Distinct orange ceiling beams & steel railing overlooking foyer',
    makeRoomFootprint(12.2, 0.9, 31.8, 5.2),
    '#5e3b1c'
  ),
  makePoi(
    'poi-1-lec1',
    'sc-1-lec1',
    'Lecture Hall - 1 (1F)',
    'Lec Hall 1',
    'hall',
    true,
    'Black/gold LECTURE HALL - 1 (Supremos-1981) plaque • Left Corridor',
    makeRoomFootprint(11.6, 9.6, 24.2, 37.2),
    '#264059'
  ),
  makePoi(
    'poi-1-lec2',
    'sc-1-lec2',
    'Lecture Gallery - 2 (1F)',
    'Lec Hall 2',
    'hall',
    true,
    'Blue LECTURE GALLERY-2 plaque • Right Corridor',
    makeRoomFootprint(24.6, 9.6, 37.2, 37.2),
    '#2b4865'
  ),
  makePoi(
    'poi-1-store',
    'sc-1-store',
    'Store Room (1F)',
    'Store',
    'storage',
    false,
    '1F Left Corridor south room',
    makeRoomFootprint(0.8, 7.8, 7.2, 14.0),
    '#433c34'
  ),
  makePoi(
    'poi-1-boys',
    'sc-1-boys-wash',
    'Boys Washroom (1F)',
    'Boys WC',
    'washroom',
    true,
    '1F Left Corridor washroom (north-facing door)',
    makeRoomFootprint(0.8, 14.4, 7.2, 20.4),
    '#343d4d'
  ),
  makePoi(
    'poi-1-girls',
    'sc-1-girls-wash',
    'Ladies Toilets (1F)',
    'Ladies WC',
    'washroom',
    true,
    'Blue LADIES TOILETS plaque • 1F Right Corridor below Back-Right Stairs',
    makeRoomFootprint(41.6, 13.8, 48.0, 20.0),
    '#343d4d'
  ),
  makePoi(
    'poi-1-lift',
    'sc-1-lift',
    'Working Lift (1F)',
    'Lift',
    'lift',
    false,
    'Opens toward Open Space Atrium & 1F Right Corridor',
    makeRoomFootprint(33.3, 0.9, 37.1, 4.5),
    '#1c5273',
    [0, 1, 2]
  ),
  makePoi(
    'poi-1-stair-fl',
    'sc-1-stair-fl',
    'Front-Left Stairs (1F)',
    'Stairs FL',
    'stair',
    false,
    '1F Front-Left corner staircase',
    makeRoomFootprint(1.0, 0.8, 8.2, 5.6),
    '#6a4b1f',
    [0, 1, 2]
  ),
  makePoi(
    'poi-1-stair-bl',
    'sc-1-stair-bl',
    'Back-Left Stairs (1F)',
    'Stairs BL',
    'stair',
    false,
    '1F North-West stairs (leads up to Lecture Hall 3)',
    makeRoomFootprint(1.0, 24.5, 8.0, 32.0),
    '#6a4b1f',
    [0, 1, 2]
  ),
  makePoi(
    'poi-1-stair-fr',
    'sc-1-stair-fr',
    'Front-Right Stairs (1F)',
    'Stairs FR',
    'stair',
    false,
    '1F Front-Right stairs beside Lift',
    makeRoomFootprint(40.8, 0.8, 48.0, 5.6),
    '#6a4b1f',
    [0, 1, 2]
  ),
  makePoi(
    'poi-1-stair-br',
    'sc-1-stair-br',
    'Back-Right Stairs (1F→2F)',
    'Stairs BR',
    'stair',
    false,
    'Adjacent to Lec Gallery 2 — climbs to 2F Lecture Hall 4 (1F ↔ 2F only)',
    makeRoomFootprint(41.0, 24.5, 48.0, 32.0),
    '#7a4e18',
    [1, 2]
  ),

  // 2ND FLOOR (2)
  makePoi(
    'poi-2-skilllab',
    'sc-2-skill-lab',
    'Emergency Life Support Skill Lab (2F)',
    'Skill Lab',
    'lab',
    true,
    'Brown/gold header: NATIONAL EMERGENCY LIFE SUPPORT SKILL CENTRE (Lift opens inside)',
    makeRoomFootprint(11.6, 1.0, 33.0, 9.0),
    '#693026'
  ),
  makePoi(
    'poi-2-lec3',
    'sc-2-lec3',
    'Lecture Hall - 3 (2F)',
    'Lec Hall 3',
    'hall',
    true,
    'Black/gold LECTURE HALL - 3 (Supremos-1981) • Use Back-Left Stairs via 1F',
    makeRoomFootprint(11.6, 9.4, 24.2, 37.2),
    '#264059'
  ),
  makePoi(
    'poi-2-lec4',
    'sc-2-lec4',
    'Lecture Hall - 4 (2F)',
    'Lec Hall 4',
    'hall',
    true,
    'Black/gold LECTURE HALL - 4 (Supremos-1981) • Use Back-Right Stairs via 1F',
    makeRoomFootprint(24.6, 9.4, 37.2, 37.2),
    '#2b4865'
  ),
  makePoi(
    'poi-2-boys',
    'sc-2-boys-wash',
    'Gents Toilets (2F)',
    'Gents WC',
    'washroom',
    true,
    'Blue GENTS TOILETS plaque • Upper-Left Back-Left Stairs bay',
    makeRoomFootprint(0.8, 12.0, 7.2, 19.6),
    '#343d4d'
  ),
  makePoi(
    'poi-2-girls',
    'sc-2-girls-wash',
    'Ladies Toilets (2F)',
    'Ladies WC',
    'washroom',
    true,
    'Blue LADIES TOILETS plaque beside Back-Right Stairs & Lec Hall 4',
    makeRoomFootprint(41.6, 14.0, 48.0, 19.8),
    '#343d4d'
  ),
  makePoi(
    'poi-2-lift',
    'sc-2-lift',
    'Working Lift (2F)',
    'Lift',
    'lift',
    false,
    'Inside Emergency Life Support Skill Lab right wing',
    makeRoomFootprint(33.3, 0.9, 37.1, 4.5),
    '#1c5273',
    [0, 1, 2]
  ),
  makePoi(
    'poi-2-stair-fl',
    'sc-2-stair-fl',
    'Front-Left Stairs (2F)',
    'Stairs FL',
    'stair',
    false,
    'Connects directly to Skill Lab Left Door (walled off north)',
    makeRoomFootprint(1.0, 0.8, 8.2, 5.6),
    '#6a4b1f',
    [0, 1, 2]
  ),
  makePoi(
    'poi-2-stair-bl',
    'sc-2-stair-bl',
    'Back-Left Stairs (2F)',
    'Stairs BL',
    'stair',
    false,
    'Accesses Lecture Hall - 3 & Gents Toilets (2F)',
    makeRoomFootprint(1.0, 24.5, 8.0, 32.0),
    '#6a4b1f',
    [0, 1, 2]
  ),
  makePoi(
    'poi-2-stair-fr',
    'sc-2-stair-fr',
    'Front-Right Stairs (2F)',
    'Stairs FR',
    'stair',
    false,
    'Connects directly to Skill Lab Right Door (walled off north)',
    makeRoomFootprint(40.8, 0.8, 48.0, 5.6),
    '#6a4b1f',
    [0, 1, 2]
  ),
  makePoi(
    'poi-2-stair-br',
    'sc-2-stair-br',
    'Back-Right Stairs (2F)',
    'Stairs BR',
    'stair',
    false,
    'Accesses Lecture Hall - 4 & Ladies Toilets (2F) — descends to 1F only',
    makeRoomFootprint(41.0, 24.5, 48.0, 32.0),
    '#7a4e18',
    [1, 2]
  ),
];

export const SKILL_CENTER_DESTINATIONS: IndoorRoomPoi[] = SKILL_CENTER_ROOM_POIS.filter((p) => p.isDestination);

export function isPointNearSkillCenter(lat: number, lng: number): boolean {
  const cosLat = Math.cos((18.0 * Math.PI) / 180);
  const dLatM = (lat - 18.00226) * 110540;
  const dLngM = (lng - 79.59128) * 111320 * cosLat;
  return Math.hypot(dLatM, dLngM) <= 55;
}

/** Extrude a sequence of [lng, lat] coordinates into 3D fill-extrusion ribbon segments. */
export function extrudeLngLatPathToPolygons(
  coords: ReadonlyArray<readonly [number, number]>,
  halfWidthM = 0.35
): Array<Array<[number, number]>> {
  const polys: Array<Array<[number, number]>> = [];
  for (let i = 0; i < coords.length - 1; i++) {
    const [lng1, lat1] = coords[i];
    const [lng2, lat2] = coords[i + 1];
    const dE = (lng2 - lng1) * 111320 * COS_18;
    const dN = (lat2 - lat1) * 110540;
    const len = Math.hypot(dE, dN);
    if (len < 0.05) continue;
    const nE = (-dN / len) * halfWidthM;
    const nN = (dE / len) * halfWidthM;
    const dLngOff = nE / (111320 * COS_18);
    const dLatOff = nN / 110540;
    // Slight forward/backward overlap keeps sharp elbows gapless in WebGL fill-extrusion
    const padE = (dE / len) * (halfWidthM * 0.45);
    const padN = (dN / len) * (halfWidthM * 0.45);
    const pLng = padE / (111320 * COS_18);
    const pLat = padN / 110540;
    polys.push([
      [lng1 - pLng + dLngOff, lat1 - pLat + dLatOff],
      [lng2 + pLng + dLngOff, lat2 + pLat + dLatOff],
      [lng2 + pLng - dLngOff, lat2 + pLat - dLatOff],
      [lng1 - pLng - dLngOff, lat1 - pLat - dLatOff],
      [lng1 - pLng + dLngOff, lat1 - pLat + dLatOff],
    ]);
  }
  return polys;
}

function makeMeterSegmentQuad(
  u1: number,
  d1: number,
  u2: number,
  d2: number,
  widthM: number
): Array<[number, number]> {
  const du = u2 - u1;
  const dd = d2 - d1;
  const len = Math.hypot(du, dd) || 1;
  const nu = (-dd / len) * (widthM / 2);
  const nd = (du / len) * (widthM / 2);
  return [
    skillCenterMetersToGeo(u1 + nu, d1 + nd),
    skillCenterMetersToGeo(u2 + nu, d2 + nd),
    skillCenterMetersToGeo(u2 - nu, d2 - nd),
    skillCenterMetersToGeo(u1 - nu, d1 - nd),
    skillCenterMetersToGeo(u1 + nu, d1 + nd),
  ];
}

/** Generate stepped 3D stair treads between two adjacent floors (supports dogleg switchbacks). */
export function buildStairFlightTreads(
  shaftId: StairFlightGeometry['shaftId'],
  lowerFloor: 0 | 1,
  widthM: number,
  stepsCount: number,
  color: string,
  treadThicknessM = 0.45
): IndoorExtrudedBox[] {
  const geom = SKILL_CENTER_STAIR_FLIGHTS[shaftId];
  const upperFloor = (lowerFloor + 1) as 1 | 2;
  const startBase = FLOOR_ELEVATION_CONFIG[lowerFloor].baseM;
  const endBase = FLOOR_ELEVATION_CONFIG[upperFloor].baseM;
  const startAtFrom = lowerFloor === 0 || (shaftId === 'stair-br' && lowerFloor === 1);
  const su = startAtFrom ? geom.fromU : geom.toU;
  const sd = startAtFrom ? geom.fromD : geom.toD;
  const eu = startAtFrom ? geom.toU : geom.fromU;
  const ed = startAtFrom ? geom.toD : geom.fromD;

  const boxes: IndoorExtrudedBox[] = [];
  for (let s = 0; s < stepsCount; s++) {
    const t0 = s / stepsCount;
    const t1 = (s + 1) / stepsCount;
    const tMid = (t0 + t1) / 2;
    const zTop = startBase + (endBase - startBase) * tMid + 0.25;
    const zBot = Math.max(startBase, zTop - treadThicknessM);
    boxes.push({
      coords: makeMeterSegmentQuad(
        su + (eu - su) * t0,
        sd + (ed - sd) * t0,
        su + (eu - su) * t1,
        sd + (ed - sd) * t1,
        widthM
      ),
      base: Number(zBot.toFixed(2)),
      height: Number(zTop.toFixed(2)),
      color,
    });
  }
  return boxes;
}

/** Visible 3D staircase risers attached to the active cutaway floor so users see real stairways. */
export function buildFloorStairStepsPolygons(activeFloor: IndoorFloorId): IndoorExtrudedBox[] {
  const boxes: IndoorExtrudedBox[] = [];
  (Object.keys(SKILL_CENTER_STAIR_FLIGHTS) as Array<StairFlightGeometry['shaftId']>).forEach((shaftId) => {
    const g = SKILL_CENTER_STAIR_FLIGHTS[shaftId];
    if (!g.floors.includes(activeFloor)) return;
    // Draw descending flight from activeFloor -> activeFloor - 1 if lower flight exists
    if (activeFloor > 0 && g.floors.includes((activeFloor - 1) as IndoorFloorId)) {
      boxes.push(
        ...buildStairFlightTreads(
          shaftId,
          (activeFloor - 1) as 0 | 1,
          g.stairWidthM,
          8,
          '#5b5349',
          0.55
        )
      );
    }
    // Draw lower stub flight ascending from Ground if activeFloor === 0
    if (activeFloor === 0 && g.floors.includes(1)) {
      const stub = buildStairFlightTreads(shaftId, 0, g.stairWidthM, 8, '#4f4840', 0.5).slice(0, 5);
      boxes.push(...stub);
    }
  });
  return boxes;
}

/** Build 3D stepped route prisms climbing/descending staircases & vertical Lift shaft along transitions. */
export function buildVerticalRouteExtrusions(
  transitions: Array<{ shaftId: string; kind: 'stair' | 'lift'; fromFloor: IndoorFloorId; toFloor: IndoorFloorId }>
): IndoorExtrudedBox[] {
  const boxes: IndoorExtrudedBox[] = [];
  for (const tr of transitions) {
    if (tr.kind === 'lift' || tr.shaftId === 'main-lift') {
      const z1 = FLOOR_ELEVATION_CONFIG[tr.fromFloor].baseM;
      const z2 = FLOOR_ELEVATION_CONFIG[tr.toFloor].baseM;
      boxes.push({
        coords: makeRoomFootprint(34.3, 1.9, 36.1, 3.7),
        base: Number(Math.min(z1, z2).toFixed(2)),
        height: Number((Math.max(z1, z2) + 0.42).toFixed(2)),
        color: '#38bdf8',
      });
      continue;
    }

    const flight = SKILL_CENTER_STAIR_FLIGHTS[tr.shaftId as StairFlightGeometry['shaftId']];
    if (!flight) continue;
    const minFl = Math.min(tr.fromFloor, tr.toFloor);
    const maxFl = Math.max(tr.fromFloor, tr.toFloor);
    for (let fl = minFl; fl < maxFl; fl++) {
      boxes.push(
        ...buildStairFlightTreads(
          flight.shaftId,
          fl as 0 | 1,
          0.92,
          10,
          '#ef4444',
          0.32
        )
      );
    }
  }
  return boxes;
}

export interface IndoorBuildingConfig {
  id: IndoorBuildingId;
  shortTitle: string;
  osmFeatureName: string;
  supportedFloors: IndoorFloorId[];
  focusCenter: [number, number];
  focusZoom: number;
  outlineRing: Array<[number, number]>;
  floorBlueprints: Partial<Record<IndoorFloorId, IndoorFloorBlueprint>>;
  roomPois: IndoorRoomPoi[];
  destinations: IndoorRoomPoi[];
  navNodes: IndoorNavNode[];
  navEdges: IndoorNavEdge[];
}

export const INDOOR_BUILDINGS: Record<IndoorBuildingId, IndoorBuildingConfig> = {
  'kmc-skill-center': {
    id: 'kmc-skill-center',
    shortTitle: 'Skill Center',
    osmFeatureName: 'KMC Skill Center',
    supportedFloors: [2, 1, 0],
    focusCenter: [79.59128, 18.00226],
    focusZoom: 18.8,
    outlineRing: SKILL_CENTER_OUTLINE_RING,
    floorBlueprints: SKILL_CENTER_FLOOR_BLUEPRINTS,
    roomPois: SKILL_CENTER_ROOM_POIS,
    destinations: SKILL_CENTER_DESTINATIONS,
    navNodes: SKILL_CENTER_NAV_NODES,
    navEdges: SKILL_CENTER_NAV_EDGES,
  },
  'kmc-main-bldg': {
    id: 'kmc-main-bldg',
    shortTitle: 'Main Building',
    osmFeatureName: 'Kakatiya Medical College Main Bldg',
    supportedFloors: [0],
    focusCenter: [79.59112, 18.00124],
    focusZoom: 17.85,
    outlineRing: MAIN_BLDG_OUTER_RING,
    floorBlueprints: { 0: MAIN_BLDG_GROUND_BLUEPRINT },
    roomPois: MAIN_BLDG_ROOM_POIS,
    destinations: MAIN_BLDG_DESTINATIONS,
    navNodes: MAIN_BLDG_NAV_NODES,
    navEdges: MAIN_BLDG_NAV_EDGES,
  },
  'kmc-sports-auditorium': {
    id: 'kmc-sports-auditorium',
    shortTitle: 'Sports Auditorium',
    osmFeatureName: 'Sports Auditorium',
    supportedFloors: [0],
    focusCenter: [79.59177, 18.00226],
    focusZoom: 18.65,
    outlineRing: SPORTS_AUDITORIUM_OUTER_RING,
    floorBlueprints: { 0: SPORTS_AUDITORIUM_GROUND_BLUEPRINT },
    roomPois: SPORTS_AUDITORIUM_ROOM_POIS,
    destinations: SPORTS_AUDITORIUM_DESTINATIONS,
    navNodes: SPORTS_AUDITORIUM_NAV_NODES,
    navEdges: SPORTS_AUDITORIUM_NAV_EDGES,
  },
};

export const ALL_INDOOR_ROOM_POIS: IndoorRoomPoi[] = [
  ...SKILL_CENTER_ROOM_POIS,
  ...MAIN_BLDG_ROOM_POIS,
  ...SPORTS_AUDITORIUM_ROOM_POIS,
];

export const ALL_INDOOR_DESTINATIONS: IndoorRoomPoi[] = ALL_INDOOR_ROOM_POIS.filter(
  (p) => p.isDestination
);

export {
  MAIN_BLDG_DESTINATIONS,
  MAIN_BLDG_EXTERIOR_LINKS,
  MAIN_BLDG_GROUND_BLUEPRINT,
  MAIN_BLDG_NAV_EDGES,
  MAIN_BLDG_NAV_NODES,
  MAIN_BLDG_OUTER_RING,
  MAIN_BLDG_ROOM_POIS,
  isPointNearMainBldg,
  SPORTS_AUDITORIUM_DESTINATIONS,
  SPORTS_AUDITORIUM_EXTERIOR_LINKS,
  SPORTS_AUDITORIUM_GROUND_BLUEPRINT,
  SPORTS_AUDITORIUM_NAV_EDGES,
  SPORTS_AUDITORIUM_NAV_NODES,
  SPORTS_AUDITORIUM_OUTER_RING,
  SPORTS_AUDITORIUM_ROOM_POIS,
  isPointInsideSportsAuditorium,
};

