import { KMC_ROAD_EDGES, KMC_ROAD_NODES } from '../data/kmcCampusGeoJson';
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

