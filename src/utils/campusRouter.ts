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
  const steps: RouteStep[] = [];
  let prevHeading: number | null = null;
  let lastRoadLabel = '';

  for (let i = 0; i < nodeIds.length; i++) {
    const node = nodeMap.get(nodeIds[i])!;
    const prevPt = path[path.length - 1];
    const segDist = haversineMeters(prevPt, node);
    if (segDist > 4) {
      const heading = bearingDegrees(prevPt, node);
      const dir = compassDirection(heading);
      const headingDelta =
        prevHeading === null
          ? 180
          : Math.min(Math.abs(heading - prevHeading), 360 - Math.abs(heading - prevHeading));

      // Merge gentle road curves onto the active step so banners stay clean
      // while `path` preserves every curve vertex for accurate 3D line rendering.
      if (steps.length > 0 && headingDelta < 28 && node.label === lastRoadLabel) {
        steps[steps.length - 1].distanceMeters += Math.round(segDist);
      } else {
        steps.push({
          instruction: `Head ${dir} to ${node.label}`,
          distanceMeters: Math.round(segDist),
        });
        prevHeading = heading;
        lastRoadLabel = node.label;
      }
      path.push({ lat: node.lat, lng: node.lng });
    }
  }

  const lastPt = path[path.length - 1];
  const finalLeg = haversineMeters(lastPt, to);
  if (finalLeg > 3 || steps.length === 0) {
    const dir = compassDirection(bearingDegrees(lastPt, to));
    steps.push({
      instruction: `Walk ${dir} to ${targetName}`,
      distanceMeters: Math.max(1, Math.round(finalLeg)),
    });
    path.push({ lat: to.lat, lng: to.lng });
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
    steps,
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

