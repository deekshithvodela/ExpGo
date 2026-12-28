import { KMC_NAVIGABLE_CAMPUS_POLYGON, KMC_ROAD_EDGES, KMC_ROAD_NODES } from '../data/kmcCampusGeoJson';
import { estimateWalkMinutes, haversineMeters } from '../hooks/useCampusNavigation';

export interface RouteStep {
  instruction: string;
  distanceMeters: number;
}

export interface InAppRouteResult {
  path: Array<{ lat: number; lng: number }>;
  totalMeters: number;
  walkMinutes: number;
  bearingDeg: number;
  steps: RouteStep[];
}

export function isPointInsidePolygon(
  lng: number,
  lat: number,
  ring: ReadonlyArray<readonly [number, number]>
): boolean {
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

export function nearestCampusNodeDistanceMeters(pt: { lat: number; lng: number }): number {
  let best = Infinity;
  for (const node of KMC_ROAD_NODES) {
    const d = haversineMeters(pt, node);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Returns true only if `pt` lies inside the verified walkable KMC campus boundary
 * and is within 145m of the connected internal KMC road/walkway network.
 * Adjacent non-KMC neighborhoods & unlinked campus sections return false.
 */
export function isNavigableCampusOrigin(pt: { lat: number; lng: number }): boolean {
  return (
    isPointInsidePolygon(pt.lng, pt.lat, KMC_NAVIGABLE_CAMPUS_POLYGON) &&
    nearestCampusNodeDistanceMeters(pt) <= 145
  );
}

/**
 * Safe navigation entry point: returns null when `from` or `to` lies outside
 * the navigable KMC campus boundary so external places never draw cross-wall routes.
 */
export function computeSafeInAppCampusRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  targetName = 'Destination'
): InAppRouteResult | null {
  if (!isNavigableCampusOrigin(from) || !isNavigableCampusOrigin(to)) {
    return null;
  }
  return computeInAppCampusRoute(from, to, targetName);
}

export function bearingDegrees(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const phi1 = toRad(from.lat);
  const phi2 = toRad(to.lat);
  const dLambda = toRad(to.lng - from.lng);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function compassDirection(deg: number): string {
  const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  return dirs[Math.round(deg / 45) % 8];
}

function signedAngleDiff(prevDeg: number, nextDeg: number): number {
  return ((nextDeg - prevDeg + 540) % 360) - 180;
}

function isRoundaboutNodeLabel(label: string): boolean {
  return /Central Park Loop|Central Roundabout|Central Lawn/i.test(label);
}

function corridorNameForLabel(label: string): string {
  if (isRoundaboutNodeLabel(label)) return 'Central Park Roundabout';
  if (
    /Main Campus Avenue|KMC West Avenue Junction|Alumni Building Junction|Central Park South Approach|KMC Main Gate Plaza/i.test(
      label
    )
  ) {
    return 'Main Campus Avenue';
  }
  if (/West Campus Avenue/i.test(label)) return 'West Campus Avenue';
  if (/Dining & Hostel Drive|East Campus Drive Junction|Hostel Circle South/i.test(label)) {
    return 'Dining & Hostel Drive';
  }
  if (/Boys Hostel Perimeter|North Academic Perimeter|KMC Boys Hostel|Rayudu Hostel Approach/i.test(label)) {
    return 'Boys Hostel Perimeter Road';
  }
  if (/Library & Academic West Drive|Academic West Crossroads|Ladies Hostel Approach/i.test(label)) {
    return 'Library & Hostel Drive';
  }
  if (/Alumni Pavilion Spur|Alumni Building Drive/i.test(label)) return 'Alumni Auditorium Drive';
  if (/District TB/i.test(label)) return 'District TB Office Lane';
  if (/Union Bank/i.test(label)) return 'Union Bank Lane';
  if (/Skill Center|Auditorium/i.test(label)) return 'Skill Center Courtyard Walk';
  if (/Library Courtyard/i.test(label)) return 'Library Courtyard Path';
  if (/Campus Drive|Junction|Crossroads|Approach/i.test(label)) return 'campus road';
  return label;
}

function turnVerbForDelta(deltaDeg: number): string {
  if (deltaDeg >= 110) return 'Sharp right';
  if (deltaDeg >= 55) return 'Turn right';
  if (deltaDeg >= 35) return 'Bear right';
  if (deltaDeg <= -110) return 'Sharp left';
  if (deltaDeg <= -55) return 'Turn left';
  return 'Bear left';
}

function formatCorridorPhrase(corridor: string, isStart: boolean): string {
  if (corridor === 'campus road') return 'along campus road';
  return isStart ? `on ${corridor}` : `onto ${corridor}`;
}

function findNearestNodeId(pt: { lat: number; lng: number }): string {
  let bestId = KMC_ROAD_NODES[0].id;
  let bestDist = Infinity;
  for (const node of KMC_ROAD_NODES) {
    const d = haversineMeters(pt, node);
    if (d < bestDist) {
      bestDist = d;
      bestId = node.id;
    }
  }
  return bestId;
}

export function computeInAppCampusRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  targetName = 'Destination'
): InAppRouteResult {
  const startId = findNearestNodeId(from);
  const endId = findNearestNodeId(to);
  const nodeMap = new Map(KMC_ROAD_NODES.map((n) => [n.id, n]));

  // Build adjacency list
  const adj = new Map<string, Array<{ to: string; weight: number }>>();
  for (const n of KMC_ROAD_NODES) adj.set(n.id, []);
  for (const [aId, bId] of KMC_ROAD_EDGES) {
    const a = nodeMap.get(aId);
    const b = nodeMap.get(bId);
    if (!a || !b) continue;
    const w = haversineMeters(a, b);
    adj.get(aId)?.push({ to: bId, weight: w });
    adj.get(bId)?.push({ to: aId, weight: w });
  }

  // Dijkstra shortest path
  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const unvisited = new Set(KMC_ROAD_NODES.map((n) => n.id));
  for (const n of KMC_ROAD_NODES) {
    dist.set(n.id, Infinity);
    prev.set(n.id, null);
  }
  dist.set(startId, 0);

  while (unvisited.size > 0) {
    let curr: string | null = null;
    let minVal = Infinity;
    for (const id of unvisited) {
      const d = dist.get(id) ?? Infinity;
      if (d < minVal) {
        minVal = d;
        curr = id;
      }
    }
    if (!curr || curr === endId || minVal === Infinity) break;
    unvisited.delete(curr);

    for (const edge of adj.get(curr) ?? []) {
      if (!unvisited.has(edge.to)) continue;
      const alt = minVal + edge.weight;
      if (alt < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, alt);
        prev.set(edge.to, curr);
      }
    }
  }

  const nodeIds: string[] = [];
  let cursor: string | null = endId;
  while (cursor) {
    nodeIds.unshift(cursor);
    cursor = prev.get(cursor) ?? null;
  }

  const path: Array<{ lat: number; lng: number }> = [{ lat: from.lat, lng: from.lng }];
  const compiledSteps: Array<{
    instruction: string;
    distanceMeters: number;
    kind: 'start' | 'roundabout' | 'turn';
    corridor: string;
    exitDir?: string;
  }> = [];
  let prevHeading: number | null = null;
  let inRoundabout = false;

  for (let i = 0; i < nodeIds.length; i++) {
    const node = nodeMap.get(nodeIds[i])!;
    const prevPt = path[path.length - 1];
    const segDist = haversineMeters(prevPt, node);
    if (segDist > 1.5) {
      path.push({ lat: node.lat, lng: node.lng });
    }
    if (segDist <= 2) continue;

    const heading = bearingDegrees(prevPt, node);
    const dir = compassDirection(heading);
    const delta = prevHeading === null ? 0 : signedAngleDiff(prevHeading, heading);
    const roundabout = isRoundaboutNodeLabel(node.label);
    const corridor = corridorNameForLabel(node.label);
    const last = compiledSteps[compiledSteps.length - 1];

    if (roundabout && inRoundabout && last) {
      last.distanceMeters += Math.round(segDist);
      last.exitDir = dir;
      last.instruction = `At Central Park Roundabout, continue ${dir}`;
    } else if (roundabout) {
      compiledSteps.push({
        instruction: `At Central Park Roundabout, continue ${dir}`,
        distanceMeters: Math.round(segDist),
        kind: 'roundabout',
        corridor: 'Central Park Roundabout',
        exitDir: dir,
      });
      inRoundabout = true;
    } else if (compiledSteps.length === 0) {
      compiledSteps.push({
        instruction: `Head ${dir} ${formatCorridorPhrase(corridor, true)}`,
        distanceMeters: Math.round(segDist),
        kind: 'start',
        corridor,
      });
      inRoundabout = false;
    } else if (last.kind === 'roundabout') {
      compiledSteps.push({
        instruction: `Exit roundabout ${dir} ${formatCorridorPhrase(corridor, false)}`,
        distanceMeters: Math.round(segDist),
        kind: 'turn',
        corridor,
      });
      inRoundabout = false;
    } else if (Math.abs(delta) < 35) {
      last.distanceMeters += Math.round(segDist);
      inRoundabout = false;
    } else if (segDist < 12 && Math.abs(delta) < 75) {
      last.distanceMeters += Math.round(segDist);
      inRoundabout = false;
    } else {
      compiledSteps.push({
        instruction: `${turnVerbForDelta(delta)} ${formatCorridorPhrase(corridor, false)}`,
        distanceMeters: Math.round(segDist),
        kind: 'turn',
        corridor,
      });
      inRoundabout = false;
    }
    prevHeading = heading;
  }

  // Merge tiny connector stubs (< 26m) immediately preceding a turn onto the same/named corridor
  const mergedSteps: RouteStep[] = [];
  for (let i = 0; i < compiledSteps.length; i++) {
    const curr = compiledSteps[i];
    const next = compiledSteps[i + 1];
    if (
      next &&
      curr.kind === 'turn' &&
      next.kind === 'turn' &&
      curr.distanceMeters < 26 &&
      (next.corridor === curr.corridor ||
        next.corridor === 'Dining & Hostel Drive' ||
        next.corridor === 'Library & Hostel Drive')
    ) {
      next.distanceMeters += curr.distanceMeters;
      continue;
    }
    mergedSteps.push({
      instruction: curr.instruction,
      distanceMeters: Math.max(1, curr.distanceMeters),
    });
  }

  const lastPt = path[path.length - 1];
  const finalLeg = haversineMeters(lastPt, to);
  if (finalLeg > 2) {
    path.push({ lat: to.lat, lng: to.lng });
  }
  if (finalLeg > 8 || mergedSteps.length === 0) {
    const dir = compassDirection(bearingDegrees(lastPt, to));
    mergedSteps.push({
      instruction: `Walk ${dir} to ${targetName}`,
      distanceMeters: Math.max(1, Math.round(finalLeg)),
    });
  } else {
    mergedSteps[mergedSteps.length - 1].instruction = `${mergedSteps[mergedSteps.length - 1].instruction} → ${targetName}`;
  }

  let totalMeters = 0;
  for (let i = 1; i < path.length; i++) {
    totalMeters += haversineMeters(path[i - 1], path[i]);
  }
  const bearingDeg = path.length >= 2 ? bearingDegrees(path[0], path[1]) : bearingDegrees(from, to);

  return {
    path,
    totalMeters,
    walkMinutes: estimateWalkMinutes(totalMeters),
    bearingDeg,
    steps: mergedSteps,
  };
}

export interface RoadSnapResult {
  lat: number;
  lng: number;
  distanceMeters: number;
  snapped: boolean;
  roadBearingDeg: number;
}

/**
 * Project any coordinate onto the closest connected campus road segment within `maxSnapMeters`
 * so slight smartphone GPS drift stays neatly centered on walkable KMC roads.
 */
export function projectPointToNearestRoadSegment(
  pt: { lat: number; lng: number },
  maxSnapMeters = 14
): RoadSnapResult {
  const nodeMap = new Map(KMC_ROAD_NODES.map((n) => [n.id, n]));
  const mPerDegLat = 111320;
  const mPerDegLng = Math.max(1000, 111320 * Math.cos((pt.lat * Math.PI) / 180));

  let bestDist = Infinity;
  let bestLat = pt.lat;
  let bestLng = pt.lng;
  let bestBearing = 0;

  for (const [aId, bId] of KMC_ROAD_EDGES) {
    const a = nodeMap.get(aId);
    const b = nodeMap.get(bId);
    if (!a || !b) continue;

    const ax = (a.lng - pt.lng) * mPerDegLng;
    const ay = (a.lat - pt.lat) * mPerDegLat;
    const bx = (b.lng - pt.lng) * mPerDegLng;
    const by = (b.lat - pt.lat) * mPerDegLat;
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq)) : 0;
    const px = ax + dx * t;
    const py = ay + dy * t;
    const dist = Math.hypot(px, py);

    if (dist < bestDist) {
      bestDist = dist;
      bestLat = pt.lat + py / mPerDegLat;
      bestLng = pt.lng + px / mPerDegLng;
      bestBearing = bearingDegrees(a, b);
    }
  }

  const snapped = bestDist <= maxSnapMeters;
  return {
    lat: snapped ? bestLat : pt.lat,
    lng: snapped ? bestLng : pt.lng,
    distanceMeters: bestDist,
    snapped,
    roadBearingDeg: bestBearing,
  };
}

