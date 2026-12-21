import {
  MAIN_BLDG_EXTERIOR_LINKS,
  MAIN_BLDG_NAV_EDGES,
  MAIN_BLDG_NAV_NODES,
  SKILL_CENTER_NAV_EDGES,
  SKILL_CENTER_NAV_NODES,
  SPORTS_AUDITORIUM_EXTERIOR_LINKS,
  SPORTS_AUDITORIUM_NAV_EDGES,
  SPORTS_AUDITORIUM_NAV_NODES,
  isPointInsideSportsAuditorium,
  isPointNearMainBldg,
  isPointNearSkillCenter,
  type IndoorBuildingId,
  type IndoorFloorId,
  type IndoorNavEdge,
  type IndoorNavNode,
  type IndoorRoomPoi,
} from '../data/kmcIndoorVenues';
import { estimateWalkMinutes, haversineMeters } from '../hooks/useCampusNavigation';
import {
  bearingDegrees,
  computeInAppCampusRoute,
  isNavigableCampusOrigin,
  type RouteStep,
} from './campusRouter';

export interface IndoorVerticalTransition {
  shaftId: string;
  kind: 'stair' | 'lift';
  fromFloor: IndoorFloorId;
  toFloor: IndoorFloorId;
}

export interface HybridIndoorRouteResult {
  buildingId: IndoorBuildingId;
  optionId: string;
  optionLabel: string;
  viaShafts: string[];
  transitions: IndoorVerticalTransition[];
  isFastest: boolean;
  targetRoom: IndoorRoomPoi;
  outdoorPath: Array<{ lat: number; lng: number }>;
  /** Segmented polylines per floor (prevents drawing fake straight shortcuts across wall-separated stair shafts) */
  floorPaths: Record<IndoorFloorId, Array<Array<{ lat: number; lng: number }>>>;
  indoorNodeIds: string[];
  totalMeters: number;
  walkMinutes: number;
  bearingDeg: number;
  steps: RouteStep[];
}

const SHAFT_SHORT_LABELS: Record<string, string> = {
  'main-lift': 'Lift',
  'stair-fl': 'Stairs FL',
  'stair-fr': 'Stairs FR',
  'stair-bl': 'Stairs BL',
  'stair-br': 'Stairs BR',
};

const PRIMARY_VERTICAL_SHAFTS = ['main-lift', 'stair-fr', 'stair-fl', 'stair-bl'] as const;

const FLOOR_CODE: Record<IndoorFloorId, string> = {
  0: 'G',
  1: '1F',
  2: '2F',
};

function findNearestNodeOnFloor(
  nodes: ReadonlyArray<IndoorNavNode>,
  pt: { lat: number; lng: number },
  floor: IndoorFloorId
): string {
  const candidates = nodes.filter((n) => n.floor === floor);
  let best = candidates[0];
  let bestDist = Infinity;
  for (const n of candidates) {
    const d = haversineMeters(pt, n);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best.id;
}

function solveHybridIndoorPath(
  buildingId: IndoorBuildingId,
  navNodes: ReadonlyArray<IndoorNavNode>,
  navEdges: ReadonlyArray<IndoorNavEdge>,
  fromPos: { lat: number; lng: number },
  targetRoom: IndoorRoomPoi,
  startFloorIfInside: IndoorFloorId,
  nodeMap: Map<string, IndoorNavNode>,
  outdoorPrefix: {
    outdoorPath: Array<{ lat: number; lng: number }>;
    outdoorMeters: number;
    prefixSteps: RouteStep[];
    startNodeId: string;
  },
  isVerticalEdgeAllowed: (fromNode: IndoorNavNode, toNode: IndoorNavNode, kind: 'stair' | 'lift') => boolean
): HybridIndoorRouteResult | null {
  const { outdoorPath, outdoorMeters, prefixSteps, startNodeId } = outdoorPrefix;
  const steps: RouteStep[] = [...prefixSteps];

  // Build indoor adjacency list respecting strictly real open doors & requested shaft filter
  const adj = new Map<string, Array<{ to: string; weight: number; kind: 'walk' | 'stair' | 'lift' }>>();
  for (const n of navNodes) adj.set(n.id, []);
  for (const e of navEdges) {
    const fromNode = nodeMap.get(e.from);
    const toNode = nodeMap.get(e.to);
    if (!fromNode || !toNode) continue;
    if (e.kind !== 'walk') {
      if (!isVerticalEdgeAllowed(fromNode, toNode, e.kind)) continue;
    }
    adj.get(e.from)?.push({ to: e.to, weight: e.distanceMeters, kind: e.kind });
    adj.get(e.to)?.push({ to: e.from, weight: e.distanceMeters, kind: e.kind });
  }

  // Dijkstra across building's active nodes
  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const prevEdgeKind = new Map<string, 'walk' | 'stair' | 'lift'>();
  const unvisited = new Set(navNodes.map((n) => n.id));
  for (const n of navNodes) {
    dist.set(n.id, Infinity);
    prev.set(n.id, null);
  }
  dist.set(startNodeId, 0);

  while (unvisited.size > 0) {
    let curr: string | null = null;
    let bestVal = Infinity;
    for (const id of unvisited) {
      const val = dist.get(id) ?? Infinity;
      if (val < bestVal) {
        bestVal = val;
        curr = id;
      }
    }
    if (!curr || curr === targetRoom.nodeId || bestVal === Infinity) break;
    unvisited.delete(curr);

    for (const edge of adj.get(curr) ?? []) {
      if (!unvisited.has(edge.to)) continue;
      const alt = bestVal + edge.weight;
      if (alt < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, alt);
        prev.set(edge.to, curr);
        prevEdgeKind.set(edge.to, edge.kind);
      }
    }
  }

  if ((dist.get(targetRoom.nodeId) ?? Infinity) === Infinity) {
    return null;
  }

  const indoorNodeIds: string[] = [];
  let cursor: string | null = targetRoom.nodeId;
  while (cursor) {
    indoorNodeIds.unshift(cursor);
    cursor = prev.get(cursor) ?? null;
  }
  if (indoorNodeIds[0] !== startNodeId) {
    return null;
  }

  // Build contiguous per-floor polylines, extract vertical shafts, & assemble turn steps
  const floorPaths: Record<IndoorFloorId, Array<Array<{ lat: number; lng: number }>>> = {
    0: [],
    1: [],
    2: [],
  };
  const viaShafts: string[] = [];
  const transitions: IndoorVerticalTransition[] = [];

  let indoorMeters = 0;
  let activeSegFloor: IndoorFloorId | null = null;
  let activeSeg: Array<{ lat: number; lng: number }> = [];

  const flushSeg = () => {
    if (activeSegFloor !== null && activeSeg.length >= 2) {
      floorPaths[activeSegFloor].push(activeSeg);
    }
    activeSeg = [];
    activeSegFloor = null;
  };

  let walkBatchMeters = 0;
  let i = 0;
  while (i < indoorNodeIds.length) {
    const node = nodeMap.get(indoorNodeIds[i])!;
    const prevNode = i > 0 ? nodeMap.get(indoorNodeIds[i - 1])! : null;
    const edgeKind = i > 0 ? prevEdgeKind.get(node.id) ?? 'walk' : 'walk';

    if (prevNode && prevNode.floor === node.floor) {
      const segD = haversineMeters(prevNode, node);
      indoorMeters += segD;
      walkBatchMeters += segD;
      if (activeSegFloor !== node.floor) {
        flushSeg();
        activeSegFloor = node.floor;
        activeSeg.push({ lat: prevNode.lat, lng: prevNode.lng });
      }
      activeSeg.push({ lat: node.lat, lng: node.lng });
      i++;
      continue;
    }

    if (prevNode && prevNode.floor !== node.floor) {
      if (walkBatchMeters >= 3) {
        steps.push({
          instruction: `Walk along ${FLOOR_CODE[prevNode.floor]} corridor to ${prevNode.label}`,
          distanceMeters: Math.round(walkBatchMeters),
        });
        walkBatchMeters = 0;
      }
      flushSeg();

      const usedShaftId = prevNode.shaftId ?? node.shaftId;
      if (usedShaftId && !viaShafts.includes(usedShaftId)) {
        viaShafts.push(usedShaftId);
      }

      // Collapse multi-floor vertical rides (e.g. G -> 1F -> 2F) into a single clean stair/lift instruction
      const fromFloor = prevNode.floor;
      const shaftLabel = prevNode.label.replace(/\s*\([^)]*\)$/, '');
      let verticalEndIdx = i;
      while (
        verticalEndIdx + 1 < indoorNodeIds.length &&
        (prevEdgeKind.get(indoorNodeIds[verticalEndIdx + 1]) === 'lift' ||
          prevEdgeKind.get(indoorNodeIds[verticalEndIdx + 1]) === 'stair') &&
        nodeMap.get(indoorNodeIds[verticalEndIdx + 1])!.floor !==
          nodeMap.get(indoorNodeIds[verticalEndIdx])!.floor
      ) {
        verticalEndIdx++;
      }
      const endNode = nodeMap.get(indoorNodeIds[verticalEndIdx])!;
      const floorDelta = endNode.floor - fromFloor;
      const verb = floorDelta > 0 ? 'up' : 'down';
      const count = Math.abs(floorDelta);
      indoorMeters += count * (edgeKind === 'lift' ? 6 : 10);

      if (usedShaftId) {
        transitions.push({
          shaftId: usedShaftId,
          kind: edgeKind === 'lift' ? 'lift' : 'stair',
          fromFloor,
          toFloor: endNode.floor,
        });
      }

      steps.push({
        instruction: `Take ${shaftLabel} ${verb} ${count} floor${count > 1 ? 's' : ''} to ${FLOOR_CODE[endNode.floor]}`,
        distanceMeters: count * (edgeKind === 'lift' ? 6 : 10),
      });

      activeSegFloor = endNode.floor;
      activeSeg = [{ lat: endNode.lat, lng: endNode.lng }];
      i = verticalEndIdx + 1;
      continue;
    }

    activeSegFloor = node.floor;
    activeSeg.push({ lat: node.lat, lng: node.lng });
    i++;
  }
  flushSeg();

  const endNode = nodeMap.get(indoorNodeIds[indoorNodeIds.length - 1])!;
  steps.push({
    instruction: `Arrive at ${targetRoom.name} (${targetRoom.signageCue})`,
    distanceMeters: Math.max(2, Math.round(walkBatchMeters)),
  });

  const totalMeters = Math.round(outdoorMeters + indoorMeters);
  const firstOutdoor = outdoorPath[0] ?? fromPos;
  const nextPoint = outdoorPath[1] ?? endNode;
  const optionId = viaShafts.length > 0 ? viaShafts.join('+') : 'direct';
  const optionLabel =
    viaShafts.length > 0
      ? viaShafts.map((s) => SHAFT_SHORT_LABELS[s] ?? s).join(' + ')
      : `Direct (${FLOOR_CODE[startFloorIfInside]})`;

  return {
    buildingId,
    optionId,
    optionLabel,
    viaShafts,
    transitions,
    isFastest: false,
    targetRoom,
    outdoorPath,
    floorPaths,
    indoorNodeIds,
    totalMeters,
    walkMinutes: estimateWalkMinutes(totalMeters),
    bearingDeg: bearingDegrees(firstOutdoor, nextPoint),
    steps,
  };
}

/**
 * Compute optimal Ground-Floor route for KMC Main Building:
 * automatically picks the fastest exterior entrance among the 5 real doors
 * (`Main Entrance`, `Anatomy Wing Entry`, `West Exit`, `Physiology Wing Entry`,
 *  and North Portico `Way to Skill Center`) or routes directly inside Ground Floor.
 */
function computeMainBldgGroundRoutes(
  fromPos: { lat: number; lng: number },
  targetRoom: IndoorRoomPoi
): HybridIndoorRouteResult[] {
  const nodeMap = new Map<string, IndoorNavNode>(MAIN_BLDG_NAV_NODES.map((n) => [n.id, n]));
  const startedInside = isPointNearMainBldg(fromPos.lat, fromPos.lng);

  if (startedInside) {
    const startNodeId = findNearestNodeOnFloor(MAIN_BLDG_NAV_NODES, fromPos, 0);
    const direct = solveHybridIndoorPath(
      'kmc-main-bldg',
      MAIN_BLDG_NAV_NODES,
      MAIN_BLDG_NAV_EDGES,
      fromPos,
      targetRoom,
      0,
      nodeMap,
      { outdoorPath: [], outdoorMeters: 0, prefixSteps: [], startNodeId },
      () => true
    );
    if (!direct) return [];
    direct.isFastest = true;
    return [direct];
  }

  let bestResult: HybridIndoorRouteResult | null = null;
  for (const link of MAIN_BLDG_EXTERIOR_LINKS) {
    const entryNode = nodeMap.get(link.indoorNodeId);
    if (!entryNode) continue;
    const outdoor = computeInAppCampusRoute(fromPos, entryNode, link.entryLabel);
    const prefixSteps: RouteStep[] = [
      ...outdoor.steps,
      { instruction: link.entranceInstruction, distanceMeters: 4 },
    ];
    const candidate = solveHybridIndoorPath(
      'kmc-main-bldg',
      MAIN_BLDG_NAV_NODES,
      MAIN_BLDG_NAV_EDGES,
      fromPos,
      targetRoom,
      0,
      nodeMap,
      {
        outdoorPath: outdoor.path,
        outdoorMeters: outdoor.totalMeters,
        prefixSteps,
        startNodeId: entryNode.id,
      },
      () => true
    );
    if (candidate && (!bestResult || candidate.totalMeters < bestResult.totalMeters)) {
      bestResult = candidate;
    }
  }

  if (!bestResult) return [];
  bestResult.isFastest = true;
  bestResult.optionLabel = `Ground Floor (${bestResult.steps.find((s) => s.instruction.startsWith('Enter KMC Main Bldg'))?.instruction.replace('Enter KMC Main Bldg ', '') ?? 'G'})`;
  return [bestResult];
}

/**
 * Compute Ground-Floor routes for KMC Sports Auditorium (`kmc-sports-auditorium`):
 * always prioritizes `Main Entrance (North Foyer)` as the preferred default entrance,
 * while also exposing the open-colonnade side entrances (`West`/`East Open Area with Ceiling`)
 * as secondary route options.
 */
function computeSportsAuditoriumGroundRoutes(
  fromPos: { lat: number; lng: number },
  targetRoom: IndoorRoomPoi
): HybridIndoorRouteResult[] {
  const nodeMap = new Map<string, IndoorNavNode>(
    SPORTS_AUDITORIUM_NAV_NODES.map((n) => [n.id, n])
  );
  if (isPointInsideSportsAuditorium(fromPos.lat, fromPos.lng)) {
    const startNodeId = findNearestNodeOnFloor(SPORTS_AUDITORIUM_NAV_NODES, fromPos, 0);
    const direct = solveHybridIndoorPath(
      'kmc-sports-auditorium',
      SPORTS_AUDITORIUM_NAV_NODES,
      SPORTS_AUDITORIUM_NAV_EDGES,
      fromPos,
      targetRoom,
      0,
      nodeMap,
      { outdoorPath: [], outdoorMeters: 0, prefixSteps: [], startNodeId },
      () => true
    );
    if (!direct) return [];
    direct.isFastest = true;
    direct.optionLabel = 'Direct (Ground Floor)';
    return [direct];
  }

  const ranked: Array<{ isPreferred: boolean; score: number; result: HybridIndoorRouteResult }> = [];
  for (const link of SPORTS_AUDITORIUM_EXTERIOR_LINKS) {
    const entryNode = nodeMap.get(link.indoorNodeId);
    if (!entryNode) continue;
    const outdoor = computeInAppCampusRoute(fromPos, entryNode, link.entryLabel);
    const prefixSteps: RouteStep[] = [
      ...outdoor.steps,
      { instruction: link.entranceInstruction, distanceMeters: 4 },
    ];
    const candidate = solveHybridIndoorPath(
      'kmc-sports-auditorium',
      SPORTS_AUDITORIUM_NAV_NODES,
      SPORTS_AUDITORIUM_NAV_EDGES,
      fromPos,
      targetRoom,
      0,
      nodeMap,
      {
        outdoorPath: outdoor.path,
        outdoorMeters: outdoor.totalMeters,
        prefixSteps,
        startNodeId: entryNode.id,
      },
      () => true
    );
    if (!candidate) continue;
    candidate.optionId = link.isPreferred ? 'main-entrance' : link.indoorNodeId;
    candidate.optionLabel = link.isPreferred
      ? 'Main Entrance (Preferred)'
      : link.indoorNodeId.includes('west')
      ? 'West Colonnade (Skill Ctr Side)'
      : 'East Colonnade (Trees Side)';
    ranked.push({
      isPreferred: link.isPreferred,
      score: candidate.totalMeters + link.preferencePenaltyM,
      result: candidate,
    });
  }

  // Always present Main Entrance first as the preferred Sports Auditorium entrance
  ranked.sort((a, b) => {
    if (a.isPreferred !== b.isPreferred) return a.isPreferred ? -1 : 1;
    return a.score - b.score;
  });
  const results = ranked.map((r) => r.result);
  if (results.length > 0) {
    results[0].isFastest = true;
  }
  return results;
}

/**
 * Compute all valid distinct indoor route options for any registered indoor venue
 * (`KMC Skill Center` G/1F/2F, `KMC Main Bldg` G, or `Sports Auditorium` G), ordered primary-first.
 */
export function computeHybridIndoorRouteOptions(
  fromPos: { lat: number; lng: number },
  targetRoom: IndoorRoomPoi,
  startFloorIfInside: IndoorFloorId = 0
): HybridIndoorRouteResult[] {
  const insideAnyIndoor =
    isPointNearSkillCenter(fromPos.lat, fromPos.lng) ||
    isPointNearMainBldg(fromPos.lat, fromPos.lng) ||
    isPointInsideSportsAuditorium(fromPos.lat, fromPos.lng);
  if (!insideAnyIndoor && !isNavigableCampusOrigin(fromPos)) {
    return [];
  }
  if (targetRoom.buildingId === 'kmc-main-bldg') {
    return computeMainBldgGroundRoutes(fromPos, targetRoom);
  }
  if (targetRoom.buildingId === 'kmc-sports-auditorium') {
    return computeSportsAuditoriumGroundRoutes(fromPos, targetRoom);
  }

  const nodeMap = new Map<string, IndoorNavNode>(SKILL_CENTER_NAV_NODES.map((n) => [n.id, n]));
  const entranceNode = nodeMap.get('sc-g-entrance')!;
  const startedInsideSkillCenter = isPointNearSkillCenter(fromPos.lat, fromPos.lng);
  const startedInsideMainBldg = !startedInsideSkillCenter && isPointNearMainBldg(fromPos.lat, fromPos.lng);

  let outdoorPath: Array<{ lat: number; lng: number }> = [];
  let outdoorMeters = 0;
  const prefixSteps: RouteStep[] = [];
  let startNodeId = 'sc-g-entrance';

  if (startedInsideSkillCenter) {
    startNodeId = findNearestNodeOnFloor(SKILL_CENTER_NAV_NODES, fromPos, startFloorIfInside);
  } else if (startedInsideMainBldg) {
    const startMbNodeId = findNearestNodeOnFloor(MAIN_BLDG_NAV_NODES, fromPos, 0);
    const mbNodeMap = new Map<string, IndoorNavNode>(MAIN_BLDG_NAV_NODES.map((n) => [n.id, n]));
    const exitCandidates = ['mb-g-ent-skill2', 'mb-g-ent-skill']
      .map((exitId) => mbNodeMap.get(exitId))
      .filter((n): n is IndoorNavNode => Boolean(n));

    let bestChoice: {
      indoorExitPath: Array<{ lat: number; lng: number }>;
      indoorExitMeters: number;
      outdoor: ReturnType<typeof computeInAppCampusRoute>;
      exitLabel: string;
    } | null = null;

    for (const exitNode of exitCandidates) {
      const dummyTarget = {
        ...targetRoom,
        buildingId: 'kmc-main-bldg' as const,
        nodeId: exitNode.id,
        floor: 0 as const,
      };
      const indoorToExit = solveHybridIndoorPath(
        'kmc-main-bldg',
        MAIN_BLDG_NAV_NODES,
        MAIN_BLDG_NAV_EDGES,
        fromPos,
        dummyTarget,
        0,
        mbNodeMap,
        { outdoorPath: [], outdoorMeters: 0, prefixSteps: [], startNodeId: startMbNodeId },
        () => true
      );
      if (!indoorToExit) continue;
      const outdoor = computeInAppCampusRoute(exitNode, entranceNode, 'KMC Skill Centre Entrance');
      const combinedM = indoorToExit.totalMeters + outdoor.totalMeters;
      if (!bestChoice || combinedM < bestChoice.indoorExitMeters + bestChoice.outdoor.totalMeters) {
        bestChoice = {
          indoorExitPath: indoorToExit.floorPaths[0].flat(),
          indoorExitMeters: indoorToExit.totalMeters,
          outdoor,
          exitLabel: exitNode.label,
        };
      }
    }

    if (bestChoice) {
      outdoorPath = [...bestChoice.indoorExitPath, ...bestChoice.outdoor.path];
      outdoorMeters = bestChoice.indoorExitMeters + bestChoice.outdoor.totalMeters;
      prefixSteps.push(
        {
          instruction: `Walk Ground corridor & exit Main Bldg via North Portico (${bestChoice.exitLabel})`,
          distanceMeters: Math.max(4, Math.round(bestChoice.indoorExitMeters)),
        },
        ...bestChoice.outdoor.steps,
        {
          instruction: 'Enter KMC Skill Centre main entrance (Ground Floor)',
          distanceMeters: 4,
        }
      );
    } else {
      const outdoor = computeInAppCampusRoute(fromPos, entranceNode, 'KMC Skill Centre Entrance');
      outdoorPath = outdoor.path;
      outdoorMeters = outdoor.totalMeters;
      prefixSteps.push(...outdoor.steps, {
        instruction: 'Enter KMC Skill Centre main entrance (Ground Floor)',
        distanceMeters: 4,
      });
    }
  } else {
    const outdoor = computeInAppCampusRoute(fromPos, entranceNode, 'KMC Skill Centre Entrance');
    outdoorPath = outdoor.path;
    outdoorMeters = outdoor.totalMeters;
    prefixSteps.push(...outdoor.steps);
    prefixSteps.push({
      instruction: 'Enter KMC Skill Centre main entrance (Ground Floor)',
      distanceMeters: 4,
    });
  }

  const outdoorPrefix = { outdoorPath, outdoorMeters, prefixSteps, startNodeId };
  const baseline = solveHybridIndoorPath(
    'kmc-skill-center',
    SKILL_CENTER_NAV_NODES,
    SKILL_CENTER_NAV_EDGES,
    fromPos,
    targetRoom,
    startFloorIfInside,
    nodeMap,
    outdoorPrefix,
    () => true
  );
  if (!baseline) return [];

  // Same-floor routes requiring no stairs/lift have only 1 direct option
  if (baseline.viaShafts.length === 0) {
    baseline.isFastest = true;
    return [baseline];
  }

  const collected = new Map<string, HybridIndoorRouteResult>();
  const register = (res: HybridIndoorRouteResult | null) => {
    if (!res) return;
    const prev = collected.get(res.optionId);
    if (!prev || res.totalMeters < prev.totalMeters) {
      collected.set(res.optionId, res);
    }
  };

  register(baseline);

  for (const primaryShaft of PRIMARY_VERTICAL_SHAFTS) {
    // 1. Direct single-shaft route using exclusively `primaryShaft`
    const singleShaftRoute = solveHybridIndoorPath(
      'kmc-skill-center',
      SKILL_CENTER_NAV_NODES,
      SKILL_CENTER_NAV_EDGES,
      fromPos,
      targetRoom,
      startFloorIfInside,
      nodeMap,
      outdoorPrefix,
      (fromNode, toNode) => fromNode.shaftId === primaryShaft || toNode.shaftId === primaryShaft
    );
    if (singleShaftRoute && singleShaftRoute.viaShafts[0] === primaryShaft) {
      register(singleShaftRoute);
      continue;
    }

    // 2. Two-stage route (e.g. Bay 2B/2C destinations on 2F requiring Back-Left or Back-Right 1F<->2F feeder stairs)
    const twoStageRoute = solveHybridIndoorPath(
      'kmc-skill-center',
      SKILL_CENTER_NAV_NODES,
      SKILL_CENTER_NAV_EDGES,
      fromPos,
      targetRoom,
      startFloorIfInside,
      nodeMap,
      outdoorPrefix,
      (fromNode, toNode) => {
        const shaft = fromNode.shaftId ?? toNode.shaftId;
        if (shaft === primaryShaft) return true;
        const touchesGround = fromNode.floor === 0 || toNode.floor === 0;
        if (touchesGround) return false;
        return shaft === 'stair-bl' || shaft === 'stair-br';
      }
    );
    if (
      twoStageRoute &&
      twoStageRoute.viaShafts[0] === primaryShaft &&
      twoStageRoute.viaShafts.length <= 2
    ) {
      register(twoStageRoute);
    }
  }

  // Prioritize stairs strictly before Lift so stairs are default & Lift appears last
  const sorted = Array.from(collected.values()).sort((a, b) => {
    const aUsesLift = a.viaShafts.includes('main-lift') ? 1 : 0;
    const bUsesLift = b.viaShafts.includes('main-lift') ? 1 : 0;
    if (aUsesLift !== bUsesLift) return aUsesLift - bUsesLift;
    return a.totalMeters - b.totalMeters;
  });
  const stairOptions = sorted.filter((o) => !o.viaShafts.includes('main-lift')).slice(0, 3);
  const liftOptions = sorted.filter((o) => o.viaShafts.includes('main-lift')).slice(0, 1);
  const finalOptions = [...stairOptions, ...liftOptions];
  if (finalOptions.length > 0) {
    finalOptions[0].isFastest = true;
  }
  return finalOptions;
}

export function computeHybridIndoorRoute(
  fromPos: { lat: number; lng: number },
  targetRoom: IndoorRoomPoi,
  startFloorIfInside: IndoorFloorId = 0
): HybridIndoorRouteResult {
  const options = computeHybridIndoorRouteOptions(fromPos, targetRoom, startFloorIfInside);
  if (options.length > 0) return options[0];
  throw new Error(`No indoor route found to ${targetRoom.id}`);
}

