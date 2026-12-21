import type {
  IndoorBuildingId,
  IndoorFloorBlueprint,
  IndoorNavEdge,
  IndoorNavNode,
  IndoorRoomPoi,
} from './kmcIndoorVenues';

/**
 * Verified Ground Floor Only (`G`) Cutaway Blueprint for KMC Sports Auditorium (`B005`).
 * Derived strictly from:
 * - Verified OSM footprint `way 197403101` (`~25.7m × 48.0m` right east of KMC Skill Center)
 * - Annotated `Sports Auditorium` architectural sketch (`Image 4`):
 *   * North (top) centered `Main Entrance` (preferred entry) opening into North Foyer Gallery
 *   * Horizontal inner wall separating North Foyer from Main Hall with `1` right-center `entry` door
 *   * Central `Main Auditorium Arena` & centered South `Stage`
 *   * Two longitudinal inner walls (`west` facing Skill Center, `east` facing 3D garden trees),
 *     each punched with `2` `entry` doors opening into exterior open-colonnade strips
 *     (`Open Area with Ceiling` along both flanks).
 */

export const SPORTS_AUDITORIUM_OUTER_RING: Array<[number, number]> = [
  [79.5917918, 18.0025085], // NW (top-left, facing Skill Center N)
  [79.5919988, 18.0023871], // NE (top-right, facing Garden N)
  [79.5917503, 18.0020039], // SE (bottom-right, Stage E)
  [79.5915433, 18.0021253], // SW (bottom-left, Stage W)
  [79.5917918, 18.0025085],
];

// Local orthogonal frame anchored at NW corner (u = 0..25.7m W->E, d = 0..48.0m N->S)
const ORIGIN_LNG = 79.5917918;
const ORIGIN_LAT = 18.0025085;
const NE_LNG = 79.5919988;
const NE_LAT = 18.0023871;
const SW_LNG = 79.5915433;
const SW_LAT = 18.0021253;

const U_LEN = 25.7;
const D_LEN = 48.0;

function udToLngLat(u: number, d: number): [number, number] {
  const fu = u / U_LEN;
  const fd = d / D_LEN;
  const lng = ORIGIN_LNG + fu * (NE_LNG - ORIGIN_LNG) + fd * (SW_LNG - ORIGIN_LNG);
  const lat = ORIGIN_LAT + fu * (NE_LAT - ORIGIN_LAT) + fd * (SW_LAT - ORIGIN_LAT);
  return [Number(lng.toFixed(7)), Number(lat.toFixed(7))];
}

function makeRectPolygon(u1: number, d1: number, u2: number, d2: number): Array<[number, number]> {
  const p1 = udToLngLat(u1, d1);
  const p2 = udToLngLat(u2, d1);
  const p3 = udToLngLat(u2, d2);
  const p4 = udToLngLat(u1, d2);
  return [p1, p2, p3, p4, p1];
}

function makeWallStrip(
  u1: number,
  d1: number,
  u2: number,
  d2: number,
  thicknessM = 0.28,
  height = 3.2
): { coords: Array<[number, number]>; color: string; height: number } {
  const du = u2 - u1;
  const dd = d2 - d1;
  const len = Math.hypot(du, dd) || 1;
  const hu = (-dd / len) * (thicknessM / 2);
  const hd = (du / len) * (thicknessM / 2);
  return {
    coords: [
      udToLngLat(u1 + hu, d1 + hd),
      udToLngLat(u2 + hu, d2 + hd),
      udToLngLat(u2 - hu, d2 - hd),
      udToLngLat(u1 - hu, d1 - hd),
      udToLngLat(u1 + hu, d1 + hd),
    ],
    color: '#e6dcc8',
    height,
  };
}

function udPoint(u: number, d: number): { lat: number; lng: number } {
  const [lng, lat] = udToLngLat(u, d);
  return { lat, lng };
}

function edgeDistM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const cosLat = Math.cos(((a.lat + b.lat) * Math.PI) / 360);
  return Number(
    Math.hypot((a.lng - b.lng) * 111320 * cosLat, (a.lat - b.lat) * 110540).toFixed(1)
  );
}

export interface SportsAuditoriumExteriorLink {
  indoorNodeId: string;
  entryLabel: string;
  entranceInstruction: string;
  isPreferred: boolean;
  /** Preference bias added to non-preferred colonnade entries so Main Entrance stays primary */
  preferencePenaltyM: number;
}

export const SPORTS_AUDITORIUM_EXTERIOR_LINKS: SportsAuditoriumExteriorLink[] = [
  {
    indoorNodeId: 'sa-g-ent-main',
    entryLabel: 'Sports Auditorium — Main Entrance (Preferred)',
    entranceInstruction: 'Enter Sports Auditorium through Main Entrance (North Foyer)',
    isPreferred: true,
    preferencePenaltyM: 0,
  },
  {
    indoorNodeId: 'sa-g-ent-west-mid',
    entryLabel: 'Sports Auditorium — West Colonnade (Skill Center Side)',
    entranceInstruction: 'Walk under West Open Area with Ceiling & enter left hall door',
    isPreferred: false,
    preferencePenaltyM: 48,
  },
  {
    indoorNodeId: 'sa-g-ent-east-mid',
    entryLabel: 'Sports Auditorium — East Colonnade (Trees Side)',
    entranceInstruction: 'Walk under East Open Area with Ceiling & enter right hall door',
    isPreferred: false,
    preferencePenaltyM: 48,
  },
];

const RAW_NAV_NODES: Array<{
  id: string;
  u: number;
  d: number;
  label: string;
  kind: IndoorNavNode['kind'];
}> = [
  { id: 'sa-g-ent-main', u: 12.85, d: 0.4, label: 'Main Entrance', kind: 'entrance' },
  { id: 'sa-g-foyer-center', u: 12.85, d: 4.1, label: 'North Foyer Gallery', kind: 'corridor' },
  { id: 'sa-g-foyer-door-r', u: 17.3, d: 6.4, label: 'Foyer Entry Door', kind: 'door' },
  { id: 'sa-g-arena-ne', u: 17.3, d: 9.2, label: 'Arena North-East Aisle', kind: 'corridor' },
  { id: 'sa-g-arena-mid', u: 12.85, d: 22.5, label: 'Main Auditorium Hall', kind: 'room' },
  { id: 'sa-g-arena-w-mid', u: 7.5, d: 22.2, label: 'Arena West Mid Aisle', kind: 'corridor' },
  { id: 'sa-g-arena-e-mid', u: 18.2, d: 22.2, label: 'Arena East Mid Aisle', kind: 'corridor' },
  { id: 'sa-g-arena-w-south', u: 7.5, d: 39.2, label: 'Arena West Stage Aisle', kind: 'corridor' },
  { id: 'sa-g-arena-e-south', u: 18.2, d: 39.2, label: 'Arena East Stage Aisle', kind: 'corridor' },
  { id: 'sa-g-stage', u: 12.85, d: 43.8, label: 'Auditorium Stage', kind: 'room' },

  // Open-colonnade side verandas ("Open Area with Ceiling") & 2+2 side doors
  { id: 'sa-g-ent-west-mid', u: 1.5, d: 22.2, label: 'West Open Colonnade (Skill Center Side)', kind: 'entrance' },
  { id: 'sa-g-door-west-mid', u: 4.4, d: 22.2, label: 'West Mid Hall Entry', kind: 'door' },
  { id: 'sa-g-west-veranda-s', u: 2.2, d: 39.2, label: 'West Open Area South', kind: 'room' },
  { id: 'sa-g-door-west-s', u: 4.4, d: 39.2, label: 'West Stage-Side Entry', kind: 'door' },

  { id: 'sa-g-ent-east-mid', u: 24.2, d: 22.2, label: 'East Open Colonnade (Trees Side)', kind: 'entrance' },
  { id: 'sa-g-door-east-mid', u: 21.3, d: 22.2, label: 'East Mid Hall Entry', kind: 'door' },
  { id: 'sa-g-east-veranda-s', u: 23.5, d: 39.2, label: 'East Open Area South', kind: 'room' },
  { id: 'sa-g-door-east-s', u: 21.3, d: 39.2, label: 'East Stage-Side Entry', kind: 'door' },
];

export const SPORTS_AUDITORIUM_NAV_NODES: IndoorNavNode[] = RAW_NAV_NODES.map((n) => ({
  id: n.id,
  floor: 0,
  ...udPoint(n.u, n.d),
  label: n.label,
  kind: n.kind,
}));

const NAV_MAP = new Map(SPORTS_AUDITORIUM_NAV_NODES.map((n) => [n.id, n]));

const EDGE_PAIRS: Array<[string, string]> = [
  ['sa-g-ent-main', 'sa-g-foyer-center'],
  ['sa-g-foyer-center', 'sa-g-foyer-door-r'],
  ['sa-g-foyer-door-r', 'sa-g-arena-ne'],
  ['sa-g-arena-ne', 'sa-g-arena-mid'],
  ['sa-g-arena-mid', 'sa-g-arena-w-mid'],
  ['sa-g-arena-mid', 'sa-g-arena-e-mid'],
  ['sa-g-arena-mid', 'sa-g-arena-w-south'],
  ['sa-g-arena-mid', 'sa-g-arena-e-south'],
  ['sa-g-arena-mid', 'sa-g-stage'],
  ['sa-g-arena-w-south', 'sa-g-stage'],
  ['sa-g-arena-e-south', 'sa-g-stage'],

  // West open colonnade & 2 side doors
  ['sa-g-ent-west-mid', 'sa-g-door-west-mid'],
  ['sa-g-door-west-mid', 'sa-g-arena-w-mid'],
  ['sa-g-ent-west-mid', 'sa-g-west-veranda-s'],
  ['sa-g-west-veranda-s', 'sa-g-door-west-s'],
  ['sa-g-door-west-s', 'sa-g-arena-w-south'],

  // East open colonnade & 2 side doors
  ['sa-g-ent-east-mid', 'sa-g-door-east-mid'],
  ['sa-g-door-east-mid', 'sa-g-arena-e-mid'],
  ['sa-g-ent-east-mid', 'sa-g-east-veranda-s'],
  ['sa-g-east-veranda-s', 'sa-g-door-east-s'],
  ['sa-g-door-east-s', 'sa-g-arena-e-south'],
];

export const SPORTS_AUDITORIUM_NAV_EDGES: IndoorNavEdge[] = EDGE_PAIRS.map(([from, to]) => ({
  from,
  to,
  distanceMeters: edgeDistM(NAV_MAP.get(from)!, NAV_MAP.get(to)!),
  kind: 'walk',
}));

const BUILDING_ID: IndoorBuildingId = 'kmc-sports-auditorium';

export const SPORTS_AUDITORIUM_ROOM_POIS: IndoorRoomPoi[] = [
  {
    id: 'poi-sa-main-entry',
    buildingId: BUILDING_ID,
    name: 'Sports Auditorium Main Entrance',
    shortLabel: 'Main Entrance',
    floor: 0,
    kind: 'entrance',
    ...udPoint(12.85, 1.4),
    nodeId: 'sa-g-ent-main',
    isDestination: true,
    signageCue: 'Preferred main north portico entrance beside North Walkway',
    footprintPolygon: makeRectPolygon(9.8, 0.2, 15.9, 6.2),
    fillColor: '#255240',
  },
  {
    id: 'poi-sa-foyer',
    buildingId: BUILDING_ID,
    name: 'North Foyer Gallery',
    shortLabel: 'North Foyer',
    floor: 0,
    kind: 'hall',
    ...udPoint(7.2, 4.4),
    nodeId: 'sa-g-foyer-center',
    isDestination: false,
    signageCue: 'Entry foyer leading to right-center auditorium door',
    footprintPolygon: makeRectPolygon(0.4, 0.4, 25.3, 7.4),
    fillColor: '#2a3642',
  },
  {
    id: 'poi-sa-arena',
    buildingId: BUILDING_ID,
    name: 'Sports Auditorium Main Hall',
    shortLabel: 'Auditorium Hall',
    floor: 0,
    kind: 'hall',
    ...udPoint(12.85, 23.5),
    nodeId: 'sa-g-arena-mid',
    isDestination: true,
    signageCue: 'Central indoor arena & seating gallery (enter via Main Entrance)',
    footprintPolygon: makeRectPolygon(4.6, 7.7, 21.1, 40.3),
    fillColor: '#2d3b4e',
  },
  {
    id: 'poi-sa-stage',
    buildingId: BUILDING_ID,
    name: 'Sports Auditorium Stage',
    shortLabel: 'Stage',
    floor: 0,
    kind: 'hall',
    ...udPoint(12.85, 44.0),
    nodeId: 'sa-g-stage',
    isDestination: true,
    signageCue: 'South end raised presentation & awards stage',
    footprintPolygon: makeRectPolygon(7.2, 40.5, 18.5, 47.5),
    fillColor: '#6d4b2d',
  },
  {
    id: 'poi-sa-west-open',
    buildingId: BUILDING_ID,
    name: 'West Open Area with Ceiling (Skill Center Side)',
    shortLabel: 'West Colonnade',
    floor: 0,
    kind: 'atrium',
    ...udPoint(2.2, 32.5),
    nodeId: 'sa-g-ent-west-mid',
    isDestination: true,
    signageCue: 'Covered open colonnade facing KMC Skill Center with 2 side hall entries',
    footprintPolygon: makeRectPolygon(0.2, 7.6, 4.3, 47.6),
    fillColor: '#283631',
  },
  {
    id: 'poi-sa-east-open',
    buildingId: BUILDING_ID,
    name: 'East Open Area with Ceiling (Garden Side)',
    shortLabel: 'East Colonnade',
    floor: 0,
    kind: 'atrium',
    ...udPoint(23.5, 16.5),
    nodeId: 'sa-g-ent-east-mid',
    isDestination: true,
    signageCue: 'Covered open colonnade facing Garden Trees with 2 side hall entries',
    footprintPolygon: makeRectPolygon(21.4, 7.6, 25.5, 47.6),
    fillColor: '#283631',
  },
];

export const SPORTS_AUDITORIUM_DESTINATIONS: IndoorRoomPoi[] =
  SPORTS_AUDITORIUM_ROOM_POIS.filter((p) => p.isDestination);

// Exterior & interior partition walls matching annotated Sports Auditorium sketch (`Image 4`)
const AUDITORIUM_WALLS = [
  // North outer wall with centered Main Entrance opening (u = 10.6..15.1)
  makeWallStrip(0.0, 0.0, 10.6, 0.0),
  makeWallStrip(15.1, 0.0, 25.7, 0.0),
  // Foyer upper flanks enclosed cleanly (`d = 0..7.5`)
  makeWallStrip(0.0, 0.0, 0.0, 7.5),
  makeWallStrip(25.7, 0.0, 25.7, 7.5),
  // Foyer / Arena east-west separator wall with 1 right-center doorway (u = 16.0..18.6)
  makeWallStrip(0.0, 7.5, 16.0, 7.5),
  makeWallStrip(18.6, 7.5, 25.7, 7.5),
  // Left (West) longitudinal Arena wall at u = 4.4 with 2 side doors (d = 21.0..23.5 & 38.0..40.5)
  makeWallStrip(4.4, 7.5, 4.4, 21.0),
  makeWallStrip(4.4, 23.5, 4.4, 38.0),
  makeWallStrip(4.4, 40.5, 4.4, 48.0),
  // Right (East) longitudinal Arena wall at u = 21.3 with 2 side doors (d = 21.0..23.5 & 38.0..40.5)
  makeWallStrip(21.3, 7.5, 21.3, 21.0),
  makeWallStrip(21.3, 23.5, 21.3, 38.0),
  makeWallStrip(21.3, 40.5, 21.3, 48.0),
  // South solid back wall behind Stage & colonnade ends
  makeWallStrip(0.0, 48.0, 25.7, 48.0),
  // Open-colonnade slim outer piers (visually open "open area with ceiling" strips)
  ...[14, 22, 30, 38, 46].map((d) => makeWallStrip(0.15, d - 0.35, 0.15, d + 0.35, 0.55, 3.0)),
  ...[14, 22, 30, 38, 46].map((d) => makeWallStrip(25.55, d - 0.35, 25.55, d + 0.35, 0.55, 3.0)),
];

export const SPORTS_AUDITORIUM_GROUND_BLUEPRINT: IndoorFloorBlueprint = {
  floor: 0,
  code: 'G',
  title: 'Ground Floor',
  floorSlabPolygon: SPORTS_AUDITORIUM_OUTER_RING,
  wallPolygons: AUDITORIUM_WALLS,
  corridorLines: EDGE_PAIRS.map(([aId, bId]) => {
    const a = NAV_MAP.get(aId)!;
    const b = NAV_MAP.get(bId)!;
    return [
      [a.lng, a.lat],
      [b.lng, b.lat],
    ];
  }),
  barrierLines: [],
};

export function isPointInsideSportsAuditorium(lat: number, lng: number): boolean {
  let inside = false;
  const ring = SPORTS_AUDITORIUM_OUTER_RING;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    if ((y1 > lat) !== (y2 > lat) && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1 || 1e-12) + x1) {
      inside = !inside;
    }
  }
  return inside;
}

