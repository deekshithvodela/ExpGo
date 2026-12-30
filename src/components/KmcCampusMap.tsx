import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LngLat,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  setWorkerUrl,
  type GeoJSONSource,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

setWorkerUrl(maplibreWorkerUrl);
import { APIProvider, Map as GoogleMap, Marker, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { Building2, ChevronDown, ChevronUp, Maximize2, Minimize2, ArrowLeft, Crosshair, MapPin, Navigation2, RefreshCw, X } from 'lucide-react';
import type { MapCategory, MapLocation } from '../types/domain';
import {
  MAX_VALID_CAMPUS_GPS_ACCURACY_M,
  formatCardinalHeading,
  formatDistance,
  isInsideKmcCampus,
  useCampusNavigation,
  type RawGpsSample,
} from '../hooks/useCampusNavigation';
import {
  isPointInsidePolygon,
  projectPointToNearestRoadSegment,
  type InAppRouteResult,
} from '../utils/campusRouter';
import {
  constrainKmcCenter,
  MAP_MAX_ZOOM,
  NAV_3D_MIN_ZOOM,
  OVERVIEW_2D_MIN_ZOOM,
} from '../utils/campusPanBounds';
import {
  createDelegateAvatarCustomLayer,
  setDelegateAvatarState,
  type DelegateAvatarState,
  type DelegateAvatarVariant,
} from '../utils/delegateAvatar3dLayer';
import {
  createJunctionSignageCustomLayer,
  JUNCTION_SIGNAGE_LAYER_ID,
  setJunctionSignageVisible,
} from '../utils/junctionSignage3dLayer';
import {
  createNriCompoundCustomLayer,
  NRI_COMPOUND_LAYER_ID,
  setNriCompoundVisible,
} from '../utils/nriCompound3dLayer';
import { type HybridIndoorRouteResult } from '../utils/indoorRouter';
import {
  ALL_INDOOR_ROOM_POIS,
  FLOOR_ELEVATION_CONFIG,
  INDOOR_BUILDINGS,
  buildFloorStairStepsPolygons,
  buildVerticalRouteExtrusions,
  extrudeLngLatPathToPolygons,
  type IndoorBuildingId,
  type IndoorFloorId,
  type IndoorRoomPoi,
} from '../data/kmcIndoorVenues';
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
  KMC_DROPDOWN_BUILDINGS,
  findClickableBuildingByLabel,
  type CampusBuildingNavTarget,
} from '../data/kmcCampusGeoJson';

export interface SurveyOverlayPin {
  id: string;
  lat: number;
  lng: number;
  tag: string;
  label?: string;
}

interface KmcCampusMapProps {
  categories: MapCategory[];
  locations: MapLocation[];
  delegatePoints?: number;
  delegateLabel?: string;
  avatarVariant?: DelegateAvatarVariant;
  height?: string;
  fullScreen?: boolean;
  onCloseMap?: () => void;
  closeLabel?: string;
  onToggleFullScreen?: () => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (lat: number, lng: number) => void;
  showBlockIds?: boolean;
  surveyWaypoints?: Array<{ lat: number; lng: number }>;
  surveyPins?: SurveyOverlayPin[];
  allow3DPicker?: boolean;
  hideLocations?: boolean;
  studioHeaderActions?: React.ReactNode;
  studioOverlayContent?: React.ReactNode;
  hasBottomSheet?: boolean;
  onLiveGpsFix?: (fix: RawGpsSample) => void;
}

const KMC_QUERY = 'Kakatiya Medical College, Warangal, Telangana, India';

const DEFAULT_CAMPUS_BEARING_DEG = 31;

const DEFAULT_INDOOR_ANCHOR_SPOTS = [
  { lat: 17.9975703, lng: 79.5887762, label: 'KMC Main Gate' },
  { lat: 18.00095, lng: 79.59088, label: 'Academic Block' },
  { lat: 18.00222, lng: 79.59153, label: 'Kakatiya Auditorium' },
  { lat: 18.00228, lng: 79.59122, label: 'KMC Skill Center' },
  { lat: 18.00038, lng: 79.59028, label: 'Central Library' },
] as const;

function createHeadingArrowSvg(colorHex: string): string {
  const gradId = colorHex === '#d83a2f' ? 'kmcConeRed' : 'kmcConeAmber';
  return `<svg width="100%" height="100%" viewBox="0 0 92 92" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;pointer-events:none;">
    <defs>
      <radialGradient id="${gradId}" cx="46" cy="46" r="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${colorHex}" stop-opacity="0.55" />
        <stop offset="68%" stop-color="${colorHex}" stop-opacity="0.22" />
        <stop offset="100%" stop-color="${colorHex}" stop-opacity="0" />
      </radialGradient>
    </defs>
    <path d="M46 46 L23 9 A40 40 0 0 1 69 9 Z" fill="url(#${gradId})" />
    <path d="M46 19 L40.5 29.5 L46 27.2 L51.5 29.5 Z" fill="#f6f2e9" stroke="#161615" stroke-width="1.2" stroke-linejoin="round" />
  </svg>`;
}

// ---------------------------------------------------------------------------
// 1. Live Google Maps Vector 3D Stage (with in-app DirectionsService routing)
// ---------------------------------------------------------------------------
interface GooglePolylineInstance {
  setMap: (map: unknown) => void;
}

interface GoogleDirectionsStep {
  instructions: string;
  distance?: { value?: number };
}

interface GoogleDirectionsResult {
  routes?: Array<{
    overview_path?: Array<{ lat: () => number; lng: () => number }>;
    legs?: Array<{ steps?: GoogleDirectionsStep[] }>;
  }>;
}

function GoogleRouteController({
  from,
  to,
  fallbackPath,
  onStepsResolved,
}: {
  from: { lat: number; lng: number };
  to: { lat: number; lng: number } | null;
  fallbackPath: Array<{ lat: number; lng: number }>;
  onStepsResolved: (steps: Array<{ instruction: string; distanceMeters: number }>) => void;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const routesLib = useMapsLibrary('routes');

  useEffect(() => {
    if (!map || !mapsLib || !to) return;
    let cancelled = false;
    let activePolyline: GooglePolylineInstance | null = null;

    const drawPath = (path: Array<{ lat: number; lng: number }>) => {
      if (cancelled) return;
      activePolyline = new mapsLib.Polyline({
        path,
        geodesic: true,
        strokeColor: '#d83a2f',
        strokeOpacity: 0.96,
        strokeWeight: 6,
        map,
      }) as GooglePolylineInstance;
    };

    if (routesLib) {
      const svc = new routesLib.DirectionsService();
      svc.route(
        {
          origin: from,
          destination: to,
          travelMode: 'WALKING',
        },
        (res: GoogleDirectionsResult | null, status: string) => {
          if (cancelled) return;
          if (status === 'OK' && res?.routes?.[0]?.overview_path) {
            const path = res.routes[0].overview_path.map((pt) => ({
              lat: pt.lat(),
              lng: pt.lng(),
            }));
            drawPath(path);
            const leg = res.routes[0].legs?.[0];
            if (leg?.steps) {
              onStepsResolved(
                leg.steps.map((s) => ({
                  instruction: s.instructions.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
                  distanceMeters: s.distance?.value ?? 0,
                }))
              );
            }
          } else {
            drawPath(fallbackPath);
          }
        }
      );
    } else {
      drawPath(fallbackPath);
    }

    return () => {
      cancelled = true;
      if (activePolyline) activePolyline.setMap(null);
    };
  }, [map, mapsLib, routesLib, from, to, fallbackPath, onStepsResolved]);

  return null;
}

function GoogleCameraSync({
  targetCenter,
  followTrigger,
  shouldPan,
}: {
  targetCenter: { lat: number; lng: number };
  followTrigger: number;
  shouldPan: boolean;
}) {
  const map = useMap() as unknown as { panTo?: (p: { lat: number; lng: number }) => void } | null;
  useEffect(() => {
    if (!map?.panTo || (!shouldPan && followTrigger === 0)) return;
    map.panTo(targetCenter);
  }, [map, targetCenter.lat, targetCenter.lng, followTrigger, shouldPan]);
  return null;
}

function GoogleVectorNavStage({
  locations,
  delegatePos,
  delegateSource,
  activeTarget,
  inAppRoute,
  tilt67,
  headingDeg,
  zoomLevel,
  pickerMode,
  pickedCoords,
  onSelectLocation,
  onPickCoords,
  onStepsResolved,
  campusAnchor,
  mapId,
  followUser,
  recenterNonce,
}: {
  locations: MapLocation[];
  delegatePos: { lat: number; lng: number };
  delegateSource: string;
  activeTarget: MapLocation | null;
  inAppRoute: InAppRouteResult | null;
  tilt67: boolean;
  headingDeg: number;
  zoomLevel: number;
  pickerMode: boolean;
  pickedCoords: { lat: number; lng: number } | null;
  onSelectLocation: (loc: MapLocation) => void;
  onPickCoords?: (lat: number, lng: number) => void;
  onStepsResolved: (steps: Array<{ instruction: string; distanceMeters: number }>) => void;
  campusAnchor: { lat: number; lng: number };
  mapId?: string;
  followUser: boolean;
  recenterNonce: number;
}) {
  const geocodingLib = useMapsLibrary('geocoding');
  const [center, setCenter] = useState<{ lat: number; lng: number }>(delegatePos || campusAnchor);

  useEffect(() => {
    if (pickedCoords) {
      setCenter(pickedCoords);
      return;
    }
    if (delegateSource === 'gps_on_campus' || locations.length > 0) {
      setCenter(delegatePos);
      return;
    }
    if (!geocodingLib) return;
    const geocoder = new geocodingLib.Geocoder();
    geocoder.geocode(
      { address: KMC_QUERY },
      (
        results: Array<{ geometry: { location: { lat: () => number; lng: () => number } } }> | null,
        status: string
      ) => {
        if (status === 'OK' && results && results[0]) {
          const loc = results[0].geometry.location;
          setCenter({ lat: loc.lat(), lng: loc.lng() });
        }
      }
    );
  }, [geocodingLib, locations.length, pickedCoords, delegatePos, delegateSource]);

  return (
    <GoogleMap
      mapId={mapId || 'DEMO_MAP_ID'}
      defaultCenter={center}
      zoom={zoomLevel}
      tilt={tilt67 ? 67.5 : 0}
      heading={headingDeg}
      mapTypeId="roadmap"
      gestureHandling="greedy"
      streetViewControl={false}
      mapTypeControl={false}
      fullscreenControl={false}
      onClick={(ev) => {
        if (pickerMode && onPickCoords && ev.detail.latLng) {
          onPickCoords(ev.detail.latLng.lat, ev.detail.latLng.lng);
        }
      }}
    >
      <GoogleCameraSync
        targetCenter={delegatePos}
        followTrigger={recenterNonce}
        shouldPan={followUser && delegateSource === 'gps_on_campus'}
      />
      <Marker position={delegatePos} title="Your Position" />
      {pickerMode && pickedCoords && <Marker position={pickedCoords} title="Selected Point" />}
      {locations.map((loc) => (
        <Marker
          key={loc.id}
          position={{ lat: loc.latitude, lng: loc.longitude }}
          title={loc.name}
          onClick={() => onSelectLocation(loc)}
        />
      ))}
      <GoogleRouteController
        from={delegatePos}
        to={activeTarget ? { lat: activeTarget.latitude, lng: activeTarget.longitude } : null}
        fallbackPath={inAppRoute?.path ?? []}
        onStepsResolved={onStepsResolved}
      />
    </GoogleMap>
  );
}

// ---------------------------------------------------------------------------
// 2. Hardware-Accelerated 3D WebGL MapLibre Stage (Zero-Key Sandbox Engine)
// ---------------------------------------------------------------------------
const OVERVIEW_2D_FIT_BOUNDS: [[number, number], [number, number]] = [
  [79.5872, 17.9968],
  [79.5944, 18.0040],
];

const CAMPUS_OVERVIEW_LABEL_META: Record<string, { compact: string; priority: number }> = {
  'Main Building': { compact: 'Main Bldg', priority: 100 },
  'KMC Cricket Ground': { compact: 'Cricket Ground', priority: 95 },
  'Skill Center': { compact: 'Skill Center', priority: 90 },
  'Sports Auditorium': { compact: 'Sports Aud.', priority: 85 },
  'Mahatma Gandhi Memorial\nSuper Speciality Hospital (MGMSS • 24 Floors)': {
    compact: 'MGMSS\n(24 Floors)',
    priority: 82,
  },
  'KMC Super Speciality\nHospital (PMSSY)': { compact: 'PMSSY\nHospital', priority: 80 },
  'Ladies Hostel': { compact: 'Ladies Hostel', priority: 75 },
  'Boys & Rayudu Hostel': { compact: 'Boys Hostel', priority: 74 },
  Library: { compact: 'Library', priority: 70 },
  'NRI Alumni Auditorium': { compact: 'NRI Aud.', priority: 65 },
  'Gymkhana (G)\nStudent Body Room (1F)': { compact: 'Gymkhana', priority: 60 },
  'Government College\nof Nursing': { compact: 'Nursing\nCollege', priority: 58 },
  'Union Bank': { compact: 'Union Bank', priority: 55 },
  'I ♥ KMC': { compact: 'I ♥ KMC', priority: 50 },
  Hostel: { compact: 'Hostel', priority: 45 },
  'Main Gate Inward': { compact: 'Main Gate', priority: 42 },
  'Post Office': { compact: 'Post Office', priority: 25 },
  'Main Gate Outward': { compact: 'Gate Out', priority: 22 },
  MRU: { compact: 'MRU', priority: 20 },
  'District TB\nControl Office': { compact: 'TB Office', priority: 15 },
};

/** Fit the interactive WebGL top-down 2D campus view cleanly inside HUD margins. */
function fitCampusOverview2d(map: MapLibreMap, containerWidth: number, duration: number): void {
  const isNarrow = containerWidth < 520;
  map.fitBounds(OVERVIEW_2D_FIT_BOUNDS, {
    padding: {
      top: isNarrow ? 128 : 142,
      bottom: isNarrow ? 58 : 54,
      left: isNarrow ? 26 : 24,
      right: isNarrow ? 26 : 24,
    },
    pitch: 0,
    bearing: 0,
    duration,
  });
}

const TPP_DEFAULT_PITCH = 74;
const TPP_DEFAULT_ZOOM = 20.0;
const CAMPUS_GATE_PREVIEW_POS = { lat: 17.9975703, lng: 79.5887762 };

function getTppPadding(containerHeightPx: number) {
  const top = Math.round(Math.max(82, Math.min(240, (containerHeightPx || 640) * 0.28)));
  return { top, bottom: 0, left: 0, right: 0 };
}

/** Synthesize subtle tiling grass & asphalt canvas micro-grain patterns for optical flow. */
function installProceduralGroundPatterns(map: MapLibreMap): void {
  if (typeof document === 'undefined') return;
  const makePattern = (
    name: string,
    baseHex: [number, number, number],
    speckleAmp: number,
    stripeAlpha: number,
    seedInit: number
  ) => {
    if (map.hasImage(name)) return;
    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(size, size);
    let seed = seedInit >>> 0;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const n = (rand() - 0.5) * speckleAmp;
        const diag = ((x + y) % 24 === 0 ? 1 : 0) * stripeAlpha;
        img.data[i] = Math.max(0, Math.min(255, Math.round(baseHex[0] + n + diag)));
        img.data[i + 1] = Math.max(0, Math.min(255, Math.round(baseHex[1] + n + diag)));
        img.data[i + 2] = Math.max(0, Math.min(255, Math.round(baseHex[2] + n + diag)));
        img.data[i + 3] = 92;
      }
    }
    ctx.putImageData(img, 0, 0);
    map.addImage(name, img, { pixelRatio: 1 });
  };
  makePattern('kmc-turf-grain', [28, 42, 31], 24, 9, 0x2d9c41);
  makePattern('kmc-asphalt-grain', [72, 76, 84], 26, 4, 0x71b3e9);
}

const INTERACTIVE_INDOOR_BUILDING_NAMES = [
  'Kakatiya Medical College Main Bldg',
  'KMC Skill Center',
  'Sports Auditorium',
];

function buildIndoorPreviewGeoJson() {
  const roomFeatures: Array<{
    type: 'Feature';
    properties: { buildingId: string; osmFeatureName: string; color: string; height: number; base: number };
    geometry: { type: 'Polygon'; coordinates: Array<Array<[number, number]>> };
  }> = [];
  const wallFeatures: Array<{
    type: 'Feature';
    properties: { buildingId: string; osmFeatureName: string; color: string; height: number; base: number };
    geometry: { type: 'Polygon'; coordinates: Array<Array<[number, number]>> };
  }> = [];

  for (const cfg of Object.values(INDOOR_BUILDINGS)) {
    const bp = cfg.floorBlueprints[0];
    if (!bp) continue;
    const gPois = cfg.roomPois.filter((p) => p.floor === 0 && p.footprintPolygon.length >= 3);
    for (const poi of gPois) {
      roomFeatures.push({
        type: 'Feature',
        properties: {
          buildingId: cfg.id,
          osmFeatureName: cfg.osmFeatureName,
          color: poi.fillColor || '#cfc5b4',
          base: 0.14,
          height: 1.05,
        },
        geometry: { type: 'Polygon', coordinates: [poi.footprintPolygon] },
      });
    }
    for (const w of bp.wallPolygons) {
      if (w.coords.length < 3) continue;
      wallFeatures.push({
        type: 'Feature',
        properties: {
          buildingId: cfg.id,
          osmFeatureName: cfg.osmFeatureName,
          color: w.color || '#d8d0be',
          base: 0.14,
          height: Math.min(2.8, Math.max(1.4, w.height)),
        },
        geometry: { type: 'Polygon', coordinates: [w.coords] },
      });
    }
  }
  return {
    rooms: { type: 'FeatureCollection' as const, features: roomFeatures },
    walls: { type: 'FeatureCollection' as const, features: wallFeatures },
  };
}

const INDOOR_PREVIEW_GEOJSON = buildIndoorPreviewGeoJson();

/** Return the enclosing building name if `pt` falls inside a KMC building footprint polygon. */
function findEnclosingCampusBuilding(pt: { lat: number; lng: number }): string | null {
  for (const feat of KMC_CAMPUS_BUILDINGS_GEOJSON.features) {
    const geom = feat.geometry as { type?: string; coordinates?: unknown };
    const name = String((feat.properties as { name?: string })?.name ?? '');
    if (!name) continue;
    if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      const outer = geom.coordinates[0] as ReadonlyArray<readonly [number, number]> | undefined;
      if (outer && outer.length >= 4 && isPointInsidePolygon(pt.lng, pt.lat, outer)) {
        return name;
      }
    } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      for (const poly of geom.coordinates as Array<Array<ReadonlyArray<readonly [number, number]>>>) {
        if (poly[0] && poly[0].length >= 4 && isPointInsidePolygon(pt.lng, pt.lat, poly[0])) {
          return name;
        }
      }
    }
  }
  return null;
}

/** Toggle flat 2D campus extrusions, translucent interactive shells, & multi-tier tree heights. */
function applyCampusOverview2dStyle(map: MapLibreMap, is2d: boolean): void {
  if (map.getLayer('buildings-3d')) {
    map.setPaintProperty('buildings-3d', 'fill-extrusion-height', is2d ? 0 : ['get', 'height']);
  }
  if (map.getLayer('buildings-3d-interactive')) {
    map.setPaintProperty('buildings-3d-interactive', 'fill-extrusion-height', is2d ? 0 : ['get', 'height']);
    map.setPaintProperty('buildings-3d-interactive', 'fill-extrusion-opacity', is2d ? 0.92 : 0.85);
  }
  for (const prevId of ['indoor-preview-rooms', 'indoor-preview-walls']) {
    if (map.getLayer(prevId)) {
      map.setLayoutProperty(prevId, 'visibility', is2d ? 'none' : 'visible');
    }
  }
  if (map.getLayer('signage-3d')) {
    map.setPaintProperty('signage-3d', 'fill-extrusion-height', is2d ? 0 : ['get', 'height']);
    map.setPaintProperty('signage-3d', 'fill-extrusion-base', is2d ? 0 : ['get', 'base']);
  }
  if (map.getLayer('tree-canopies-lower-3d')) {
    map.setPaintProperty('tree-canopies-lower-3d', 'fill-extrusion-height', is2d ? 0 : ['get', 'height']);
    map.setPaintProperty('tree-canopies-lower-3d', 'fill-extrusion-base', is2d ? 0 : ['get', 'base']);
  }
  for (const treeLayerId of ['tree-trunks-3d', 'tree-canopies-upper-3d']) {
    if (map.getLayer(treeLayerId)) {
      map.setLayoutProperty(treeLayerId, 'visibility', is2d ? 'none' : 'visible');
    }
  }
  if (map.getLayer('bg')) {
    map.setPaintProperty('bg', 'background-opacity', is2d ? 1 : 0);
  }
  if (map.getLayer('kakatiya-thoranam-3d')) {
    void import('../utils/thoranam3dLayer')
      .then(({ setThoranamAuraEnabled }) => {
        if (map.getStyle()) setThoranamAuraEnabled(map, !is2d);
      })
      .catch(() => {});
  }
}

function MapLibre3DStage({
  locations,
  categoryMap,
  delegatePos,
  delegateSource,
  delegateSpeedMps = null,
  userHeadingDeg,
  activeTarget,
  inAppRoute,
  tilt67,
  overview2dMode = false,
  headingDeg,
  headingCommandNonce = 0,
  zoomLevel,
  zoomCommandNonce,
  recenterNonce,
  followUser,
  onUserPanMap,
  pickerMode = false,
  pickedCoords = null,
  onPickCoords,
  showBlockIds = false,
  surveyWaypoints = [],
  surveyPins = [],
  avatarVariant = 'male',
  activeIndoorBuildingId = null,
  activeIndoorFloor = null,
  hybridIndoorRoute = null,
  focusSkillCenterNonce = 0,
  inspectedIndoorRoomId = null,
  onSelectIndoorRoom,
  onInspectSkillCenter,
  onSelectBuildingTag,
  onSelectLocation,
  onWebGlError,
}: {
  locations: MapLocation[];
  categoryMap: Map<string, MapCategory>;
  delegatePos: { lat: number; lng: number };
  delegateSource: string;
  delegateSpeedMps?: number | null;
  userHeadingDeg?: number | null;
  avatarVariant?: DelegateAvatarVariant;
  activeTarget: MapLocation | null;
  inAppRoute: InAppRouteResult | null;
  tilt67: boolean;
  overview2dMode?: boolean;
  headingDeg: number;
  headingCommandNonce?: number;
  zoomLevel: number;
  zoomCommandNonce: number;
  recenterNonce: number;
  followUser: boolean;
  onUserPanMap?: () => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (lat: number, lng: number) => void;
  showBlockIds?: boolean;
  surveyWaypoints?: Array<{ lat: number; lng: number }>;
  surveyPins?: SurveyOverlayPin[];
  activeIndoorBuildingId?: IndoorBuildingId | null;
  activeIndoorFloor?: IndoorFloorId | null;
  hybridIndoorRoute?: HybridIndoorRouteResult | null;
  focusSkillCenterNonce?: number;
  inspectedIndoorRoomId?: string | null;
  onSelectIndoorRoom?: (room: IndoorRoomPoi) => void;
  onInspectSkillCenter?: (buildingId: IndoorBuildingId) => void;
  onSelectBuildingTag?: (tag: CampusBuildingNavTarget) => void;
  onSelectLocation: (loc: MapLocation) => void;
  onWebGlError: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapStyleReadyRef = useRef(false);
  const latestSyncRouteRef = useRef<() => void>(() => {});
  const latestSyncIndoorRef = useRef<() => void>(() => {});
  const syncMarkerAltitudesRef = useRef<() => void>(() => {});
  const markersRef = useRef<MapLibreMarker[]>([]);
  const indoorMarkersRef = useRef<
    Array<{
      marker: MapLibreMarker;
      floorBaseM: number;
      btn: HTMLButtonElement;
      shortLabel: string;
      lng: number;
      lat: number;
      priority: number;
      collapsible: boolean;
      badgeColor: string;
      isHighlighted: boolean;
    }>
  >([]);
  const campusLabelMarkersRef = useRef<
    Array<{
      marker: MapLibreMarker;
      el: HTMLElement;
      fullLabel: string;
      compactLabel: string;
      kind: string;
      lng: number;
      lat: number;
      priority: number;
    }>
  >([]);
  const avatarMarkerRef = useRef<MapLibreMarker | null>(null);
  const headingMarkerRef = useRef<MapLibreMarker | null>(null);
  const pickHandlerRef = useRef(onPickCoords);
  pickHandlerRef.current = onPickCoords;
  const onWebGlErrorRef = useRef(onWebGlError);
  onWebGlErrorRef.current = onWebGlError;
  const onSelectLocationRef = useRef(onSelectLocation);
  onSelectLocationRef.current = onSelectLocation;
  const onSelectIndoorRoomRef = useRef(onSelectIndoorRoom);
  onSelectIndoorRoomRef.current = onSelectIndoorRoom;
  const onInspectSkillCenterRef = useRef(onInspectSkillCenter);
  onInspectSkillCenterRef.current = onInspectSkillCenter;
  const onSelectBuildingTagRef = useRef(onSelectBuildingTag);
  onSelectBuildingTagRef.current = onSelectBuildingTag;
  const activeIndoorBuildingIdRef = useRef(activeIndoorBuildingId);
  activeIndoorBuildingIdRef.current = activeIndoorBuildingId;
  const onUserPanMapRef = useRef(onUserPanMap);
  onUserPanMapRef.current = onUserPanMap;
  const pickerModeRef = useRef(pickerMode);
  pickerModeRef.current = pickerMode;
  const avatarStateRef = useRef<DelegateAvatarState>({
    lat: delegatePos.lat,
    lng: delegatePos.lng,
    headingDeg: userHeadingDeg ?? null,
    speedMps: delegateSpeedMps,
    variant: avatarVariant,
    isLive: false,
    visible: !overview2dMode && !pickerMode,
  });
  const avatarLayerMountedRef = useRef(false);
  const lastRecenterNonceRef = useRef(recenterNonce);
  const lastTargetIdRef = useRef(activeTarget?.id ?? null);
  const lastZoomNonceRef = useRef(zoomCommandNonce);
  const lastTiltRef = useRef(tilt67);
  const lastOverview2dRef = useRef<boolean | null>(null);
  const lastCameraSyncOverviewRef = useRef(overview2dMode);
  const overview2dRef = useRef(overview2dMode);
  overview2dRef.current = overview2dMode;
  const lastHeadingRef = useRef(headingDeg);
  const lastHeadingNonceRef = useRef(headingCommandNonce);
  const lastFocusSkillCenterNonceRef = useRef(focusSkillCenterNonce);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let unmounted = false;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: el,
        center: [delegatePos.lng, delegatePos.lat],
        zoom: zoomLevel,
        minZoom: overview2dMode ? OVERVIEW_2D_MIN_ZOOM : NAV_3D_MIN_ZOOM,
        maxZoom: MAP_MAX_ZOOM,
        maxPitch: 78,
        pixelRatio: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1,
        canvasContextAttributes: { alpha: true, antialias: true },
        transformConstrain: (lngLat, zoom) => {
          const next = constrainKmcCenter(lngLat.lng, lngLat.lat, zoom, overview2dRef.current);
          const center =
            next.lng === lngLat.lng && next.lat === lngLat.lat
              ? lngLat
              : new LngLat(next.lng, next.lat);
          return { center, zoom: next.zoom };
        },
        pitch: overview2dMode ? 0 : tilt67 ? TPP_DEFAULT_PITCH : 0,
        bearing: overview2dMode ? 0 : headingDeg,
        dragPan: { linearity: 0.12, maxSpeed: 1120, deceleration: 2000 },
        dragRotate: true,
        touchZoomRotate: true,
        pitchWithRotate: true,
        boxZoom: false,
        attributionControl: false,
        style: {
          version: 8,
          light: {
            anchor: 'viewport',
            color: '#ffebd4',
            intensity: 0.62,
            position: [1.35, 210, 38],
          },
          sky: undefined,
          sources: {
            'kmc-turf': { type: 'geojson', data: KMC_CAMPUS_TURF_GEOJSON },
            'kmc-roads': { type: 'geojson', data: KMC_CAMPUS_ROADS_GEOJSON },
            'kmc-buildings': { type: 'geojson', data: KMC_CAMPUS_BUILDINGS_GEOJSON },
            'kmc-signage': { type: 'geojson', data: KMC_CAMPUS_SIGNAGE_GEOJSON },
            'kmc-tree-trunks': { type: 'geojson', data: KMC_CAMPUS_TREE_TRUNKS_GEOJSON },
            'kmc-tree-canopies-lower': { type: 'geojson', data: KMC_CAMPUS_TREE_CANOPIES_LOWER_GEOJSON },
            'kmc-tree-canopies-upper': { type: 'geojson', data: KMC_CAMPUS_TREE_CANOPIES_UPPER_GEOJSON },
            'kmc-route': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            'kmc-route-dest': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            'kmc-survey-trail': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            'kmc-indoor-preview-rooms': { type: 'geojson', data: INDOOR_PREVIEW_GEOJSON.rooms },
            'kmc-indoor-preview-walls': { type: 'geojson', data: INDOOR_PREVIEW_GEOJSON.walls },
            'kmc-indoor-subfloors': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            'kmc-indoor-slab': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            'kmc-indoor-rooms': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            'kmc-indoor-stairs': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            'kmc-indoor-walls': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            'kmc-indoor-corridors': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            'kmc-indoor-barriers': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            'kmc-indoor-route': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
          },
          layers: [
            {
              id: 'bg',
              type: 'background',
              paint: {
                'background-color': '#131312',
                'background-opacity': overview2dMode ? 1 : 0,
              },
            },
            {
              id: 'turf-fill',
              type: 'fill',
              source: 'kmc-turf',
              paint: {
                'fill-color': [
                  'match',
                  ['get', 'kind'],
                  'fountain',
                  '#226ca6',
                  'cricket_oval',
                  '#4a4332',
                  'park',
                  '#203323',
                  '#181e19',
                ],
                'fill-opacity': 0.92,
              },
            },
            {
              id: 'roads-curb-outer',
              type: 'line',
              source: 'kmc-roads',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': '#383c43',
                'line-width': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  15.5,
                  ['case', ['==', ['get', 'kind'], 'footway'], 7.5, 14.5],
                  20.2,
                  ['case', ['==', ['get', 'kind'], 'footway'], 17, 36],
                ],
              },
            },
            {
              id: 'roads-casing',
              type: 'line',
              source: 'kmc-roads',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': '#1d2025',
                'line-width': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  15.5,
                  ['case', ['==', ['get', 'kind'], 'footway'], 6, 12],
                  20.2,
                  ['case', ['==', ['get', 'kind'], 'footway'], 14, 31],
                ],
              },
            },
            {
              id: 'roads-core',
              type: 'line',
              source: 'kmc-roads',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': ['case', ['==', ['get', 'kind'], 'footway'], '#737882', '#474c56'],
                'line-width': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  15.5,
                  ['case', ['==', ['get', 'kind'], 'footway'], 4.2, 8.4],
                  20.2,
                  ['case', ['==', ['get', 'kind'], 'footway'], 10.5, 25],
                ],
              },
            },
            {
              id: 'roads-centerline',
              type: 'line',
              source: 'kmc-roads',
              paint: {
                'line-color': '#d5cec0',
                'line-width': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  15.5,
                  ['case', ['==', ['get', 'kind'], 'footway'], 0, 1.1],
                  20.2,
                  ['case', ['==', ['get', 'kind'], 'footway'], 0, 2.8],
                ],
                'line-dasharray': [2.2, 2.2],
              },
            },
            {
              id: 'tree-canopy-shadow',
              type: 'fill',
              source: 'kmc-tree-canopies-lower',
              paint: {
                'fill-color': '#0b110c',
                'fill-opacity': 0.38,
              },
            },
            {
              id: 'buildings-3d',
              type: 'fill-extrusion',
              source: 'kmc-buildings',
              filter: ['!', ['in', ['get', 'name'], ['literal', INTERACTIVE_INDOOR_BUILDING_NAMES]]],
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-base': ['coalesce', ['get', 'base'], 0],
                'fill-extrusion-vertical-gradient': true,
                'fill-extrusion-opacity': 0.94,
              },
            },
            {
              id: 'indoor-preview-rooms',
              type: 'fill-extrusion',
              source: 'kmc-indoor-preview-rooms',
              layout: { visibility: overview2dMode ? 'none' : 'visible' },
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': 0.56,
              },
            },
            {
              id: 'indoor-preview-walls',
              type: 'fill-extrusion',
              source: 'kmc-indoor-preview-walls',
              layout: { visibility: overview2dMode ? 'none' : 'visible' },
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': 0.72,
              },
            },
            {
              id: 'buildings-3d-interactive',
              type: 'fill-extrusion',
              source: 'kmc-buildings',
              filter: ['in', ['get', 'name'], ['literal', INTERACTIVE_INDOOR_BUILDING_NAMES]],
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-base': ['coalesce', ['get', 'base'], 0],
                'fill-extrusion-vertical-gradient': true,
                'fill-extrusion-opacity': overview2dMode ? 0.92 : 0.85,
              },
            },
            {
              id: 'signage-3d',
              type: 'fill-extrusion',
              source: 'kmc-signage',
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-opacity': 0.98,
              },
            },
            {
              id: 'indoor-subfloors-3d',
              type: 'fill-extrusion',
              source: 'kmc-indoor-subfloors',
              paint: {
                'fill-extrusion-color': '#bfb4a1',
                'fill-extrusion-base': 0,
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': 0.72,
              },
            },
            {
              id: 'indoor-slab-3d',
              type: 'fill-extrusion',
              source: 'kmc-indoor-slab',
              paint: {
                'fill-extrusion-color': '#232529',
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': 0.97,
              },
            },
            {
              id: 'indoor-rooms-3d',
              type: 'fill-extrusion',
              source: 'kmc-indoor-rooms',
              paint: {
                'fill-extrusion-color': [
                  'case',
                  ['boolean', ['get', 'selected'], false],
                  '#9e2e26',
                  ['get', 'fillColor'],
                ],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': ['case', ['boolean', ['get', 'selected'], false], 0.96, 0.88],
              },
            },
            {
              id: 'indoor-stairs-3d',
              type: 'fill-extrusion',
              source: 'kmc-indoor-stairs',
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': 0.94,
              },
            },
            {
              id: 'indoor-corridors-3d',
              type: 'fill-extrusion',
              source: 'kmc-indoor-corridors',
              paint: {
                'fill-extrusion-color': '#52565f',
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': 0.9,
              },
            },
            {
              id: 'indoor-barriers-3d',
              type: 'fill-extrusion',
              source: 'kmc-indoor-barriers',
              paint: {
                'fill-extrusion-color': '#d83a2f',
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': 0.92,
              },
            },
            {
              id: 'indoor-walls-3d',
              type: 'fill-extrusion',
              source: 'kmc-indoor-walls',
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': 0.95,
              },
            },
            {
              id: 'indoor-route-3d',
              type: 'fill-extrusion',
              source: 'kmc-indoor-route',
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': 0.96,
              },
            },
            {
              id: 'tree-trunks-3d',
              type: 'fill-extrusion',
              source: 'kmc-tree-trunks',
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-opacity': 0.96,
              },
            },
            {
              id: 'tree-canopies-lower-3d',
              type: 'fill-extrusion',
              source: 'kmc-tree-canopies-lower',
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-opacity': 0.95,
              },
            },
            {
              id: 'tree-canopies-upper-3d',
              type: 'fill-extrusion',
              source: 'kmc-tree-canopies-upper',
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-opacity': 0.96,
              },
            },
            {
              id: 'route-outer-halo',
              type: 'line',
              source: 'kmc-route',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': '#ff4b3a',
                'line-width': ['interpolate', ['linear'], ['zoom'], 15.5, 11, 20.2, 22],
                'line-opacity': 0.24,
              },
            },
            {
              id: 'route-glow',
              type: 'line',
              source: 'kmc-route',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': '#d83a2f',
                'line-width': ['interpolate', ['linear'], ['zoom'], 15.5, 6.5, 20.2, 13.5],
                'line-opacity': 0.92,
              },
            },
            {
              id: 'route-core',
              type: 'line',
              source: 'kmc-route',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': '#f1ead9',
                'line-width': ['interpolate', ['linear'], ['zoom'], 15.5, 2.5, 20.2, 4.8],
                'line-dasharray': [1.6, 1.6],
              },
            },
            {
              id: 'route-dest-ring',
              type: 'circle',
              source: 'kmc-route-dest',
              paint: {
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 15.5, 8, 20.2, 18],
                'circle-color': 'rgba(216, 58, 47, 0.26)',
                'circle-stroke-color': '#ff5a47',
                'circle-stroke-width': 2.5,
                'circle-pitch-alignment': 'map',
              },
            },
            {
              id: 'survey-trail-line',
              type: 'line',
              source: 'kmc-survey-trail',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': '#3f9164',
                'line-width': 4,
              },
            },
          ],
        },
      });
    } catch {
      onWebGlErrorRef.current();
      return;
    }

    map.on('load', () => {
      mapStyleReadyRef.current = true;
      installProceduralGroundPatterns(map);
      if (map.hasImage('kmc-turf-grain') && !map.getLayer('turf-grain-overlay')) {
        map.addLayer(
          {
            id: 'turf-grain-overlay',
            type: 'fill',
            source: 'kmc-turf',
            filter: ['!=', ['get', 'kind'], 'fountain'],
            paint: {
              'fill-pattern': 'kmc-turf-grain',
              'fill-opacity': 0.65,
            },
          },
          'roads-curb-outer'
        );
      }
      if (map.hasImage('kmc-asphalt-grain') && !map.getLayer('roads-grain-overlay')) {
        map.addLayer(
          {
            id: 'roads-grain-overlay',
            type: 'line',
            source: 'kmc-roads',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-pattern': 'kmc-asphalt-grain',
              'line-width': [
                'interpolate',
                ['linear'],
                ['zoom'],
                15.5,
                ['case', ['==', ['get', 'kind'], 'footway'], 4.2, 8.4],
                20.2,
                ['case', ['==', ['get', 'kind'], 'footway'], 10.5, 25],
              ],
              'line-opacity': 0.55,
            },
          },
          'roads-centerline'
        );
      }
      latestSyncRouteRef.current();
      latestSyncIndoorRef.current();
      applyCampusOverview2dStyle(map, overview2dRef.current);
      if (overview2dRef.current) {
        map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
        fitCampusOverview2d(map, el.clientWidth, 0);
      } else {
        map.setPadding(getTppPadding(el.clientHeight));
      }
      void import('../utils/thoranam3dLayer')
        .then(({ createKalaThoranamCustomLayer, setThoranamAuraEnabled }) => {
          if (unmounted || !map.getStyle() || map.getLayer('kakatiya-thoranam-3d')) return;
          map.addLayer(
            createKalaThoranamCustomLayer(import.meta.env.BASE_URL ?? '/', !overview2dRef.current)
          );
          setThoranamAuraEnabled(map, !overview2dRef.current);
        })
        .catch(() => {
          // Graceful fallback if optional Three.js WebGL custom layer fails to initialize
        });
      if (!map.getLayer('delegate-avatar-3d')) {
        try {
          map.addLayer(createDelegateAvatarCustomLayer(avatarStateRef.current));
          avatarLayerMountedRef.current = true;
          setDelegateAvatarState(map, avatarStateRef.current);
        } catch {
          // Fallback cleanly to DOM marker when WebGL layer initialization fails
        }
      }
      if (!map.getLayer(JUNCTION_SIGNAGE_LAYER_ID)) {
        try {
          map.addLayer(
            createJunctionSignageCustomLayer(!overview2dRef.current && !pickerModeRef.current)
          );
        } catch {
          // Non-fatal fallback if optional 3D signage layer fails to initialize
        }
      }
      if (!map.getLayer(NRI_COMPOUND_LAYER_ID)) {
        try {
          map.addLayer(
            createNriCompoundCustomLayer(!overview2dRef.current && !pickerModeRef.current)
          );
        } catch {
          // Non-fatal fallback if optional 3D NRI compound/expo layer fails to initialize
        }
      }
    });

    map.on('click', (ev) => {
      if (pickerModeRef.current && pickHandlerRef.current) {
        pickHandlerRef.current(ev.lngLat.lat, ev.lngLat.lng);
      }
    });

    const handleBuildingClick = (ev: { features?: Array<{ properties?: Record<string, unknown> }> }) => {
      if (pickerModeRef.current) return;
      const feat = ev.features?.[0];
      const name = feat?.properties?.name as string | undefined;
      const targetMeta: Record<string, { label: string; indoorId: IndoorBuildingId }> = {
        'KMC Skill Center': { label: 'Skill Center', indoorId: 'kmc-skill-center' },
        'Kakatiya Medical College Main Bldg': { label: 'Main Building', indoorId: 'kmc-main-bldg' },
        'Sports Auditorium': { label: 'Sports Auditorium', indoorId: 'kmc-sports-auditorium' },
      };
      const hit = name ? targetMeta[name] : undefined;
      if (!hit) return;
      const tagTarget = findClickableBuildingByLabel(hit.label);
      if (tagTarget && onSelectBuildingTagRef.current) {
        onSelectBuildingTagRef.current(tagTarget);
      } else {
        onInspectSkillCenterRef.current?.(hit.indoorId);
      }
    };
    map.on('click', 'buildings-3d-interactive', handleBuildingClick);
    map.on('click', 'buildings-3d', handleBuildingClick);

    map.on('click', 'indoor-rooms-3d', (ev) => {
      if (pickerModeRef.current) return;
      const poiId = ev.features?.[0]?.properties?.id as string | undefined;
      if (!poiId) return;
      const poi = ALL_INDOOR_ROOM_POIS.find((p) => p.id === poiId);
      if (poi) {
        onSelectIndoorRoomRef.current?.(poi);
      }
    });

    map.on('mouseenter', 'buildings-3d-interactive', () => {
      if (!pickerModeRef.current) map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'buildings-3d-interactive', () => {
      map.getCanvas().style.cursor = '';
    });
    map.on('mousemove', 'buildings-3d', (ev) => {
      if (pickerModeRef.current) return;
      const name = ev.features?.[0]?.properties?.name as string | undefined;
      const isInteractiveIndoor =
        name === 'KMC Skill Center' ||
        name === 'Kakatiya Medical College Main Bldg' ||
        name === 'Sports Auditorium';
      map.getCanvas().style.cursor = isInteractiveIndoor ? 'pointer' : '';
    });

    map.on('mouseleave', 'buildings-3d', () => {
      map.getCanvas().style.cursor = '';
    });

    map.on('mouseenter', 'indoor-rooms-3d', () => {
      if (!pickerModeRef.current) map.getCanvas().style.cursor = 'pointer';
    });

    map.on('mouseleave', 'indoor-rooms-3d', () => {
      map.getCanvas().style.cursor = '';
    });

    // Keep elevated indoor POI pills locked to true floor height & collapse colliding pills smoothly on dense wings
    const syncMarkerAltitudes = () => {
      const pitchRad = (map.getPitch() * Math.PI) / 180;
      const zoom = map.getZoom();
      const pxPerM = (512 * Math.pow(2, zoom)) / (40075016.686 * Math.cos((18.0 * Math.PI) / 180));
      const placedBoxes: Array<{ l: number; r: number; t: number; b: number }> = [];
      const sorted = [...indoorMarkersRef.current].sort((a, b) => b.priority - a.priority);

      for (const entry of sorted) {
        const yShift = entry.floorBaseM > 0 ? -Math.round(entry.floorBaseM * pxPerM * Math.sin(pitchRad)) : 0;
        entry.marker.setOffset([0, yShift]);

        if (!entry.collapsible) continue;
        const proj = map.project([entry.lng, entry.lat]);
        const cx = proj.x;
        const cy = proj.y + yShift;
        const estW = Math.max(44, entry.shortLabel.length * 5.8 + 12);
        const estH = 18;
        const overlaps =
          !entry.isHighlighted &&
          placedBoxes.some(
            (b) => !(cx + estW / 2 < b.l || cx - estW / 2 > b.r || cy + estH / 2 < b.t || cy - estH / 2 > b.b)
          );

        if (overlaps) {
          entry.btn.textContent = '';
          entry.btn.style.width = '9px';
          entry.btn.style.height = '9px';
          entry.btn.style.padding = '0';
          entry.btn.style.borderRadius = '50%';
          entry.btn.style.background = entry.badgeColor;
        } else {
          entry.btn.textContent = entry.shortLabel;
          entry.btn.style.width = '';
          entry.btn.style.height = '';
          entry.btn.style.padding = '1px 4px';
          entry.btn.style.borderRadius = '4px';
          entry.btn.style.background = entry.isHighlighted ? '#d83a2f' : 'rgba(20, 20, 19, 0.94)';
          placedBoxes.push({ l: cx - estW / 2 - 2, r: cx + estW / 2 + 2, t: cy - estH / 2 - 2, b: cy + estH / 2 + 2 });
        }
      }

      const canvasW = map.getContainer().clientWidth || 1024;
      const compactMode = overview2dRef.current || zoom < 15.6;
      const rightLimit = compactMode ? canvasW - 58 : canvasW - 10;
      const campusPlacedBoxes: Array<{ l: number; r: number; t: number; b: number }> = [];
      const sortedCampus = [...campusLabelMarkersRef.current].sort((a, b) => b.priority - a.priority);

      for (const entry of sortedCampus) {
        const displayText = compactMode ? entry.compactLabel : entry.fullLabel;
        if (entry.el.textContent !== displayText) {
          entry.el.textContent = displayText;
        }
        entry.el.style.fontSize = compactMode
          ? entry.kind === 'major' || entry.kind === 'hospital'
            ? '9px'
            : '8px'
          : entry.kind === 'major' || entry.kind === 'hospital'
          ? '10px'
          : '9px';

        const lines = displayText.split('\n');
        const maxChars = Math.max(...lines.map((line) => line.length));
        const estW = maxChars * (compactMode ? 4.3 : 5.7) + (compactMode ? 6 : 12);
        const estH = lines.length * (compactMode ? 9.5 : 12) + (compactMode ? 4 : 6);
        const proj = map.project([entry.lng, entry.lat]);

        let xShift = 0;
        if (proj.x - estW / 2 < 8) {
          xShift = Math.min(58, 8 - (proj.x - estW / 2));
        } else if (proj.x + estW / 2 > rightLimit) {
          xShift = Math.max(-58, rightLimit - (proj.x + estW / 2));
        }
        entry.marker.setOffset([Math.round(xShift), 0]);

        const cx = proj.x + xShift;
        const cy = proj.y;
        const margin = compactMode ? 1 : 2;
        const overlaps = campusPlacedBoxes.some(
          (b) =>
            !(
              cx + estW / 2 + margin < b.l ||
              cx - estW / 2 - margin > b.r ||
              cy + estH / 2 + margin < b.t ||
              cy - estH / 2 - margin > b.b
            )
        );
        if (overlaps) {
          entry.el.style.visibility = 'hidden';
        } else {
          entry.el.style.visibility = 'visible';
          campusPlacedBoxes.push({
            l: cx - estW / 2 - margin,
            r: cx + estW / 2 + margin,
            t: cy - estH / 2 - margin,
            b: cy + estH / 2 + margin,
          });
        }
      }

      const roundedBearing = String(Math.round(map.getBearing()));
      if (el.dataset.bearing !== roundedBearing) {
        el.dataset.bearing = roundedBearing;
      }
      const roundedZoom = map.getZoom().toFixed(2);
      if (el.dataset.zoom !== roundedZoom) {
        el.dataset.zoom = roundedZoom;
      }
      const centerNow = map.getCenter();
      const centerKey = `${centerNow.lat.toFixed(6)},${centerNow.lng.toFixed(6)}`;
      if (el.dataset.center !== centerKey) {
        el.dataset.center = centerKey;
      }
      const roundedPitch = String(Math.round(map.getPitch()));
      if (el.dataset.pitch !== roundedPitch) {
        el.dataset.pitch = roundedPitch;
      }
    };
    const initialCenter = map.getCenter();
    el.dataset.bearing = String(Math.round(map.getBearing()));
    el.dataset.zoom = map.getZoom().toFixed(2);
    el.dataset.center = `${initialCenter.lat.toFixed(6)},${initialCenter.lng.toFixed(6)}`;
    el.dataset.pitch = String(Math.round(map.getPitch()));
    syncMarkerAltitudesRef.current = syncMarkerAltitudes;
    map.on('move', syncMarkerAltitudes);

    // Suppress canvas contextmenu & block mobile pull-to-refresh overscroll inside the map stage
    const preventContextMenu = (ev: MouseEvent) => ev.preventDefault();
    const preventPullToRefresh = (ev: TouchEvent) => {
      ev.preventDefault();
    };
    el.addEventListener('contextmenu', preventContextMenu);
    el.addEventListener('touchmove', preventPullToRefresh, { passive: false });

    // Free Left-Drag always pans; Right-drag / Ctrl+drag (native) + Shift/Alt+Left-drag rotate & tilt
    let modifierOrbitState: { startX: number; startY: number; startBearing: number; startPitch: number } | null = null;
    const onPointerDown = (ev: PointerEvent) => {
      if (ev.button === 0 && (ev.shiftKey || ev.altKey)) {
        ev.preventDefault();
        map.dragPan.disable();
        modifierOrbitState = {
          startX: ev.clientX,
          startY: ev.clientY,
          startBearing: map.getBearing(),
          startPitch: map.getPitch(),
        };
      }
    };
    const onPointerMove = (ev: PointerEvent) => {
      if (!modifierOrbitState) return;
      const dx = ev.clientX - modifierOrbitState.startX;
      const dy = ev.clientY - modifierOrbitState.startY;
      const nextBearing = modifierOrbitState.startBearing + dx * 0.36;
      const nextPitch = Math.max(0, Math.min(78, modifierOrbitState.startPitch - dy * 0.28));
      map.jumpTo({ bearing: nextBearing, pitch: nextPitch });
    };
    const onPointerUp = () => {
      if (!modifierOrbitState) return;
      modifierOrbitState = null;
      map.dragPan.enable();
    };
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    map.on('dragstart', () => {
      onUserPanMapRef.current?.();
    });

    map.on('error', () => {
      // Ignore non-fatal tile/source warnings
    });

    const resizeObs =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.resize();
          })
        : null;
    if (resizeObs) resizeObs.observe(el);

    // Reduce zoom sensitivity to 80% of MapLibre defaults for smoother exploration
    map.scrollZoom.setZoomRate(1 / 125);
    map.scrollZoom.setWheelZoomRate(1 / 562.5);
    mapRef.current = map;

    return () => {
      unmounted = true;
      mapStyleReadyRef.current = false;
      el.removeEventListener('contextmenu', preventContextMenu);
      el.removeEventListener('touchmove', preventPullToRefresh);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      resizeObs?.disconnect();
      headingMarkerRef.current?.remove();
      headingMarkerRef.current = null;
      avatarMarkerRef.current?.remove();
      avatarMarkerRef.current = null;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      indoorMarkersRef.current = [];
      campusLabelMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch cleanly between Interactive 2D Full-Campus Overview and 3D Street Navigation
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lastOverview2dRef.current === overview2dMode) return;
    const isInitialSync = lastOverview2dRef.current === null;
    lastOverview2dRef.current = overview2dMode;

    const applyMode = () => {
      const currentCenter = map.getCenter();
      const currentZoom = map.getZoom();
      map.setMinZoom(overview2dMode ? OVERVIEW_2D_MIN_ZOOM : NAV_3D_MIN_ZOOM);
      applyCampusOverview2dStyle(map, overview2dMode);
      setJunctionSignageVisible(map, !overview2dMode && !pickerMode);
      setNriCompoundVisible(map, !overview2dMode && !pickerMode);
      if (isInitialSync) {
        syncMarkerAltitudesRef.current();
        return;
      }
      if (overview2dMode) {
        map.stop();
        const flatPad = { top: 0, bottom: 0, left: 0, right: 0 };
        map.setPadding(flatPad);
        map.easeTo({
          center: currentCenter,
          zoom: currentZoom,
          pitch: 0,
          bearing: 0,
          padding: flatPad,
          duration: 350,
        });
      } else {
        map.stop();
        const pad = getTppPadding(containerRef.current?.clientHeight ?? 640);
        map.setPadding(pad);
        map.easeTo({
          center: currentCenter,
          zoom: Math.max(NAV_3D_MIN_ZOOM, currentZoom),
          pitch: tilt67 ? TPP_DEFAULT_PITCH : 0,
          bearing: headingDeg,
          padding: pad,
          duration: 400,
        });
      }
      syncMarkerAltitudesRef.current();
    };

    if (mapStyleReadyRef.current || map.isStyleLoaded()) {
      applyMode();
    }
  }, [overview2dMode]);

  // Sync camera tilt, bearing & explicit zoom buttons ONLY when explicitly changed (never reset manual PC drag bearing!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const modeJustChanged = lastCameraSyncOverviewRef.current !== overview2dMode;
    lastCameraSyncOverviewRef.current = overview2dMode;
    const zoomChanged = zoomCommandNonce !== lastZoomNonceRef.current;
    const tiltChanged = tilt67 !== lastTiltRef.current;
    const headingChanged =
      headingDeg !== lastHeadingRef.current || headingCommandNonce !== lastHeadingNonceRef.current;
    lastZoomNonceRef.current = zoomCommandNonce;
    lastTiltRef.current = tilt67;
    lastHeadingRef.current = headingDeg;
    lastHeadingNonceRef.current = headingCommandNonce;
    // Mode switches already animate pitch, bearing, padding, and preserved center/zoom in applyMode.
    if (modeJustChanged || (!zoomChanged && !tiltChanged && !headingChanged)) return;
    const easeOpts: { pitch?: number; bearing?: number; zoom?: number } = {};
    if (!overview2dMode && tiltChanged) {
      easeOpts.pitch = tilt67 ? TPP_DEFAULT_PITCH : 0;
    }
    if (headingChanged) {
      easeOpts.bearing = overview2dMode && headingDeg !== 0 ? 0 : headingDeg;
    }
    if (zoomChanged) {
      easeOpts.zoom = zoomLevel;
    }
    if (Object.keys(easeOpts).length === 0) return;
    map.easeTo({
      ...easeOpts,
      duration: 400,
    });
  }, [tilt67, headingDeg, headingCommandNonce, zoomLevel, zoomCommandNonce, overview2dMode]);

  // Recenter when Recenter is tapped, target changes, first live lock arrives, or Follow-Me moves with live GPS
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const targetChanged = (activeTarget?.id ?? null) !== lastTargetIdRef.current;
    const recenterTriggered = recenterNonce !== lastRecenterNonceRef.current;
    const movedWhileFollowing =
      followUser &&
      (delegateSource === 'gps_on_campus' || delegateSource === 'manual_anchor');
    if (!targetChanged && !recenterTriggered && !movedWhileFollowing) return;
    lastTargetIdRef.current = activeTarget?.id ?? null;
    lastRecenterNonceRef.current = recenterNonce;
    if (overview2dMode) {
      if (recenterTriggered) {
        fitCampusOverview2d(map, containerRef.current?.clientWidth ?? 1024, 450);
      }
      return;
    }
    const effectiveAvatarPos =
      delegateSource === 'gps_adjacent_outside' ? CAMPUS_GATE_PREVIEW_POS : delegatePos;
    const followPos = !pickerMode ? projectPointToNearestRoadSegment(effectiveAvatarPos, 14) : effectiveAvatarPos;
    const pad = getTppPadding(containerRef.current?.clientHeight ?? 640);
    const isHighSpeed = typeof delegateSpeedMps === 'number' && delegateSpeedMps >= 5.2;
    map.easeTo({
      center: [followPos.lng, followPos.lat],
      padding: pad,
      ...(recenterTriggered && !pickerMode
        ? { zoom: TPP_DEFAULT_ZOOM, pitch: TPP_DEFAULT_PITCH }
        : isHighSpeed && !pickerMode
          ? { zoom: Math.min(map.getZoom(), 19.0) }
          : {}),
      duration: targetChanged || recenterTriggered ? 525 : 375,
    });
  }, [recenterNonce, activeTarget?.id, delegatePos.lat, delegatePos.lng, delegateSource, delegateSpeedMps, followUser, overview2dMode, pickerMode]);

  // Sync In-App Walking Route & Survey Walk Polyline
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const updateRoute = () => {
      const src = map.getSource('kmc-route') as GeoJSONSource | undefined;
      if (src) {
        if (!inAppRoute || inAppRoute.path.length < 2) {
          src.setData({ type: 'FeatureCollection', features: [] });
        } else {
          src.setData({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: {},
                geometry: {
                  type: 'LineString',
                  coordinates: inAppRoute.path.map((p) => [p.lng, p.lat]),
                },
              },
            ],
          });
        }
      }

      const destSrc = map.getSource('kmc-route-dest') as GeoJSONSource | undefined;
      if (destSrc) {
        if (!activeTarget || !inAppRoute || inAppRoute.path.length < 2) {
          destSrc.setData({ type: 'FeatureCollection', features: [] });
        } else {
          const endPt = inAppRoute.path[inAppRoute.path.length - 1];
          destSrc.setData({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: {},
                geometry: { type: 'Point', coordinates: [endPt.lng, endPt.lat] },
              },
            ],
          });
        }
      }

      const trailSrc = map.getSource('kmc-survey-trail') as GeoJSONSource | undefined;
      if (trailSrc) {
        if (surveyWaypoints.length < 2) {
          trailSrc.setData({ type: 'FeatureCollection', features: [] });
        } else {
          trailSrc.setData({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: {},
                geometry: {
                  type: 'LineString',
                  coordinates: surveyWaypoints.map((p) => [p.lng, p.lat]),
                },
              },
            ],
          });
        }
      }
    };
    latestSyncRouteRef.current = updateRoute;
    if (mapStyleReadyRef.current || map.isStyleLoaded()) {
      updateRoute();
    }
  }, [inAppRoute, surveyWaypoints]);

  // Focus camera on active indoor building (Skill Center or Main Building) when inspecting/navigating
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (focusSkillCenterNonce !== lastFocusSkillCenterNonceRef.current) {
      lastFocusSkillCenterNonceRef.current = focusSkillCenterNonce;
      const cfg = INDOOR_BUILDINGS[activeIndoorBuildingIdRef.current ?? 'kmc-skill-center'];
      map.easeTo({ center: cfg.focusCenter, zoom: cfg.focusZoom, pitch: tilt67 ? 65 : 0, duration: 420 });
    }
  }, [focusSkillCenterNonce, tilt67]);

  // Sync Building Cutaway Filter, True 3D Floor Elevation, Staircase Steps & 3D Route Risers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const syncIndoor = () => {
      const activeCfg = activeIndoorBuildingId ? INDOOR_BUILDINGS[activeIndoorBuildingId] : null;
      if (map.getLayer('buildings-3d-interactive')) {
        if (activeCfg && activeIndoorFloor !== null && !pickerMode) {
          map.setFilter('buildings-3d-interactive', [
            'all',
            ['in', ['get', 'name'], ['literal', INTERACTIVE_INDOOR_BUILDING_NAMES]],
            ['!=', ['get', 'name'], activeCfg.osmFeatureName],
          ]);
        } else {
          map.setFilter('buildings-3d-interactive', [
            'in',
            ['get', 'name'],
            ['literal', INTERACTIVE_INDOOR_BUILDING_NAMES],
          ]);
        }
      }
      for (const prevId of ['indoor-preview-rooms', 'indoor-preview-walls']) {
        if (map.getLayer(prevId)) {
          if (activeCfg && activeIndoorFloor !== null && !pickerMode) {
            map.setFilter(prevId, ['!=', ['get', 'osmFeatureName'], activeCfg.osmFeatureName]);
          } else {
            map.setFilter(prevId, null);
          }
        }
      }

      const empty: { type: 'FeatureCollection'; features: [] } = {
        type: 'FeatureCollection',
        features: [],
      };
      const subfloorSrc = map.getSource('kmc-indoor-subfloors') as GeoJSONSource | undefined;
      const slabSrc = map.getSource('kmc-indoor-slab') as GeoJSONSource | undefined;
      const roomsSrc = map.getSource('kmc-indoor-rooms') as GeoJSONSource | undefined;
      const stairsSrc = map.getSource('kmc-indoor-stairs') as GeoJSONSource | undefined;
      const wallSrc = map.getSource('kmc-indoor-walls') as GeoJSONSource | undefined;
      const corrSrc = map.getSource('kmc-indoor-corridors') as GeoJSONSource | undefined;
      const barrSrc = map.getSource('kmc-indoor-barriers') as GeoJSONSource | undefined;
      const routeSrc = map.getSource('kmc-indoor-route') as GeoJSONSource | undefined;

      if (!activeCfg || activeIndoorFloor === null || pickerMode) {
        subfloorSrc?.setData(empty);
        slabSrc?.setData(empty);
        roomsSrc?.setData(empty);
        stairsSrc?.setData(empty);
        wallSrc?.setData(empty);
        corrSrc?.setData(empty);
        barrSrc?.setData(empty);
        routeSrc?.setData(empty);
        return;
      }

      const displayFloor: IndoorFloorId = activeCfg.supportedFloors.includes(activeIndoorFloor)
        ? activeIndoorFloor
        : activeCfg.supportedFloors[activeCfg.supportedFloors.length - 1];
      const elev = FLOOR_ELEVATION_CONFIG[displayFloor];
      const bp = activeCfg.floorBlueprints[displayFloor];
      if (!bp) {
        subfloorSrc?.setData(empty);
        slabSrc?.setData(empty);
        roomsSrc?.setData(empty);
        stairsSrc?.setData(empty);
        wallSrc?.setData(empty);
        corrSrc?.setData(empty);
        barrSrc?.setData(empty);
        routeSrc?.setData(empty);
        return;
      }

      subfloorSrc?.setData(
        elev.subfloorTopM > 0 && activeCfg.id === 'kmc-skill-center'
          ? {
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  properties: { height: elev.subfloorTopM },
                  geometry: { type: 'Polygon', coordinates: [activeCfg.outlineRing] },
                },
              ],
            }
          : empty
      );

      slabSrc?.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              base: Math.max(0, elev.baseM - 0.35),
              height: Number((elev.baseM + 0.02).toFixed(2)),
            },
            geometry: {
              type: 'Polygon',
              coordinates: [bp.floorSlabPolygon, ...(bp.floorSlabHoles ?? [])],
            },
          },
        ],
      });

      const floorPois = activeCfg.roomPois.filter((p) => p.floor === displayFloor);
      roomsSrc?.setData({
        type: 'FeatureCollection',
        features: floorPois.map((poi) => ({
          type: 'Feature',
          properties: {
            id: poi.id,
            fillColor: poi.fillColor,
            selected: activeTarget?.id === poi.id || inspectedIndoorRoomId === poi.id,
            base: elev.baseM,
            height: Number((elev.baseM + 0.14).toFixed(2)),
          },
          geometry: { type: 'Polygon', coordinates: [poi.footprintPolygon] },
        })),
      });

      const stairSteps =
        activeCfg.id === 'kmc-skill-center' ? buildFloorStairStepsPolygons(displayFloor) : [];
      stairsSrc?.setData({
        type: 'FeatureCollection',
        features: stairSteps.map((st) => ({
          type: 'Feature',
          properties: { base: st.base, height: st.height, color: st.color },
          geometry: { type: 'Polygon', coordinates: [st.coords] },
        })),
      });

      wallSrc?.setData({
        type: 'FeatureCollection',
        features: bp.wallPolygons.map((w) => ({
          type: 'Feature',
          properties: {
            color: w.color,
            base: elev.baseM,
            height: Number((elev.baseM + w.height).toFixed(2)),
          },
          geometry: { type: 'Polygon', coordinates: [w.coords] },
        })),
      });

      const corridorFeatures = bp.corridorLines.flatMap((lineCoords) =>
        extrudeLngLatPathToPolygons(lineCoords, 0.24).map((poly) => ({
          type: 'Feature' as const,
          properties: {
            base: Number((elev.baseM + 0.12).toFixed(2)),
            height: Number((elev.baseM + 0.2).toFixed(2)),
          },
          geometry: { type: 'Polygon' as const, coordinates: [poly] },
        }))
      );
      corrSrc?.setData({ type: 'FeatureCollection', features: corridorFeatures });

      const barrierFeatures = bp.barrierLines.flatMap((lineCoords) =>
        extrudeLngLatPathToPolygons(lineCoords, 0.28).map((poly) => ({
          type: 'Feature' as const,
          properties: {
            base: Number((elev.baseM + 0.12).toFixed(2)),
            height: Number((elev.baseM + 2.95).toFixed(2)),
          },
          geometry: { type: 'Polygon' as const, coordinates: [poly] },
        }))
      );
      barrSrc?.setData({ type: 'FeatureCollection', features: barrierFeatures });

      // 3D Indoor Route: render active-floor segments at full brightness + traversed lower/stair flights climbing in 3D
      const routeFeatures: Array<{
        type: 'Feature';
        properties: { base: number; height: number; color: string };
        geometry: { type: 'Polygon'; coordinates: [Array<[number, number]>] };
      }> = [];
      if (hybridIndoorRoute && hybridIndoorRoute.buildingId === activeCfg.id) {
        const floors: IndoorFloorId[] = activeCfg.supportedFloors;
        for (const fl of floors) {
          const flElev = FLOOR_ELEVATION_CONFIG[fl];
          const isCurrentFloor = fl === displayFloor;
          const segs = hybridIndoorRoute.floorPaths[fl] ?? [];
          for (const seg of segs) {
            const coords = seg.map((p): [number, number] => [p.lng, p.lat]);
            for (const poly of extrudeLngLatPathToPolygons(coords, isCurrentFloor ? 0.38 : 0.26)) {
              routeFeatures.push({
                type: 'Feature',
                properties: {
                  base: Number((flElev.baseM + 0.16).toFixed(2)),
                  height: Number((flElev.baseM + (isCurrentFloor ? 0.42 : 0.3)).toFixed(2)),
                  color: isCurrentFloor ? '#d83a2f' : '#991b1b',
                },
                geometry: { type: 'Polygon', coordinates: [poly] },
              });
            }
            if (isCurrentFloor) {
              for (const corePoly of extrudeLngLatPathToPolygons(coords, 0.14)) {
                routeFeatures.push({
                  type: 'Feature',
                  properties: {
                    base: Number((flElev.baseM + 0.36).toFixed(2)),
                    height: Number((flElev.baseM + 0.48).toFixed(2)),
                    color: '#f6f2e9',
                  },
                  geometry: { type: 'Polygon', coordinates: [corePoly] },
                });
              }
            }
          }
        }
        // Climbing 3D staircase risers & vertical Lift beam connecting traversed floors
        const verticalPrisms = buildVerticalRouteExtrusions(hybridIndoorRoute.transitions);
        for (const prism of verticalPrisms) {
          routeFeatures.push({
            type: 'Feature',
            properties: { base: prism.base, height: prism.height, color: prism.color },
            geometry: { type: 'Polygon', coordinates: [prism.coords] },
          });
        }
      }
      routeSrc?.setData({ type: 'FeatureCollection', features: routeFeatures });
    };
    latestSyncIndoorRef.current = syncIndoor;
    if (mapStyleReadyRef.current || map.isStyleLoaded()) {
      syncIndoor();
    }
  }, [activeIndoorBuildingId, activeIndoorFloor, activeTarget?.id, inspectedIndoorRoomId, hybridIndoorRoute, pickerMode]);

  // Incremental 60fps Update for Live Delegate Avatar Marker & Ground-Aligned Turn Arrow
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const isLiveBody =
      delegateSource === 'gps_on_campus' || delegateSource === 'manual_anchor';
    const dotColor = isLiveBody ? '#d83a2f' : '#c78b32';
    const show3dDoll = !overview2dMode && !pickerMode;
    // Preview amber doll at Main Gate apex when user is adjacent outside campus so it never vanishes off-screen
    const baseAvatarPos =
      delegateSource === 'gps_adjacent_outside'
        ? CAMPUS_GATE_PREVIEW_POS
        : delegatePos;
    const enclosingBuilding = show3dDoll ? findEnclosingCampusBuilding(baseAvatarPos) : null;
    const isIndoors = Boolean(enclosingBuilding);
    const roadSnap = show3dDoll && !isIndoors ? projectPointToNearestRoadSegment(baseAvatarPos, 14) : null;
    const dollPos = roadSnap && roadSnap.snapped ? { lat: roadSnap.lat, lng: roadSnap.lng } : baseAvatarPos;
    const dollHeading =
      typeof userHeadingDeg === 'number' && Number.isFinite(userHeadingDeg)
        ? userHeadingDeg
        : roadSnap?.snapped
          ? roadSnap.roadBearingDeg
          : null;
    const activeBuildingCfg = activeIndoorBuildingId ? INDOOR_BUILDINGS[activeIndoorBuildingId] : null;
    const avatarAltitudeM =
      isIndoors &&
      activeIndoorFloor !== null &&
      activeBuildingCfg &&
      enclosingBuilding === activeBuildingCfg.osmFeatureName
        ? FLOOR_ELEVATION_CONFIG[activeIndoorFloor].baseM
        : 0;

    if (map.getLayer('buildings-3d-interactive')) {
      if (!overview2dMode && !pickerMode && enclosingBuilding) {
        map.setPaintProperty('buildings-3d-interactive', 'fill-extrusion-opacity', [
          'case',
          ['==', ['get', 'name'], enclosingBuilding],
          0.3,
          0.85,
        ]);
      } else {
        map.setPaintProperty('buildings-3d-interactive', 'fill-extrusion-opacity', overview2dMode ? 0.92 : 0.85);
      }
    }

    avatarStateRef.current = {
      lat: dollPos.lat,
      lng: dollPos.lng,
      headingDeg: dollHeading,
      speedMps: delegateSpeedMps ?? null,
      altitudeM: avatarAltitudeM,
      indoors: isIndoors,
      variant: avatarVariant,
      isLive: isLiveBody,
      visible: show3dDoll,
    };
    setDelegateAvatarState(map, avatarStateRef.current);

    const hideDomDot = show3dDoll;
    if (typeof userHeadingDeg === 'number' && Number.isFinite(userHeadingDeg)) {
      const roundedHeading = Math.round(userHeadingDeg);
      const coneTestId = overview2dMode ? 'overview-heading-cone' : 'avatar-heading-cone';
      if (!headingMarkerRef.current) {
        const coneEl = document.createElement('div');
        coneEl.setAttribute('data-testid', coneTestId);
        coneEl.setAttribute('data-heading', String(roundedHeading));
        coneEl.style.width = '92px';
        coneEl.style.height = '92px';
        coneEl.style.pointerEvents = 'none';
        coneEl.innerHTML = createHeadingArrowSvg(dotColor);
        if (coneEl.firstElementChild instanceof HTMLElement || coneEl.firstElementChild instanceof SVGElement) {
          (coneEl.firstElementChild as HTMLElement).style.display = hideDomDot ? 'none' : '';
        }
        headingMarkerRef.current = new MapLibreMarker({
          element: coneEl,
          anchor: 'center',
          rotationAlignment: 'map',
          pitchAlignment: 'map',
        })
          .setLngLat([delegatePos.lng, delegatePos.lat])
          .setRotation(roundedHeading)
          .addTo(map);
      } else {
        const coneEl = headingMarkerRef.current.getElement();
        coneEl.setAttribute('data-testid', coneTestId);
        coneEl.setAttribute('data-heading', String(roundedHeading));
        if (coneEl.dataset.color !== dotColor) {
          coneEl.dataset.color = dotColor;
          coneEl.innerHTML = createHeadingArrowSvg(dotColor);
        }
        if (coneEl.firstElementChild instanceof HTMLElement || coneEl.firstElementChild instanceof SVGElement) {
          (coneEl.firstElementChild as HTMLElement).style.display = hideDomDot ? 'none' : '';
        }
        headingMarkerRef.current
          .setLngLat([delegatePos.lng, delegatePos.lat])
          .setRotation(roundedHeading);
      }
    } else if (headingMarkerRef.current) {
      headingMarkerRef.current.remove();
      headingMarkerRef.current = null;
    }

    const avatarTestId = overview2dMode ? 'overview-delegate-dot' : 'pogo-delegate-dot';
    if (!avatarMarkerRef.current) {
      const avatarEl = document.createElement('div');
      avatarEl.setAttribute('data-testid', avatarTestId);
      avatarEl.setAttribute('data-lat', delegatePos.lat.toFixed(6));
      avatarEl.setAttribute('data-lng', delegatePos.lng.toFixed(6));
      avatarEl.style.width = '46px';
      avatarEl.style.height = '46px';
      avatarEl.style.pointerEvents = 'none';
      avatarEl.innerHTML = `
        <div class="delegate-gps-pulse" style="width:46px;height:46px;left:50%;top:50%;border-color:${dotColor};display:${hideDomDot ? 'none' : 'block'};"></div>
        <div data-testid="delegate-avatar-core" style="position:absolute;left:50%;top:50%;width:16px;height:16px;border-radius:50%;background:${dotColor};border:3px solid #d3ccbb;box-shadow:0 0 12px rgba(216,58,47,0.9);transform:translate(-50%,-50%);display:${hideDomDot ? 'none' : 'block'};"></div>
      `;
      avatarMarkerRef.current = new MapLibreMarker({ element: avatarEl, anchor: 'center' })
        .setLngLat([delegatePos.lng, delegatePos.lat])
        .addTo(map);
    } else {
      avatarMarkerRef.current.setLngLat([delegatePos.lng, delegatePos.lat]);
      const el = avatarMarkerRef.current.getElement();
      el.setAttribute('data-testid', avatarTestId);
      el.setAttribute('data-lat', delegatePos.lat.toFixed(6));
      el.setAttribute('data-lng', delegatePos.lng.toFixed(6));
      const pulse = el.querySelector('.delegate-gps-pulse') as HTMLElement | null;
      const core = el.querySelector('[data-testid="delegate-avatar-core"]') as HTMLElement | null;
      if (pulse) {
        pulse.style.borderColor = dotColor;
        pulse.style.display = hideDomDot ? 'none' : 'block';
      }
      if (core) {
        core.style.background = dotColor;
        core.style.display = hideDomDot ? 'none' : 'block';
      }
    }
  }, [delegatePos.lat, delegatePos.lng, delegateSource, delegateSpeedMps, userHeadingDeg, overview2dMode, pickerMode, avatarVariant, activeIndoorBuildingId, activeIndoorFloor]);

  // Sync Campus Beacons, Block IDs & Survey Overlays
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    indoorMarkersRef.current = [];
    campusLabelMarkersRef.current = [];

    if (pickerMode && pickedCoords) {
      const pickEl = document.createElement('div');
      pickEl.setAttribute('data-testid', 'picked-coord-marker');
      pickEl.style.position = 'relative';
      pickEl.style.width = '12px';
      pickEl.style.height = '12px';
      pickEl.style.pointerEvents = 'none';
      pickEl.innerHTML = `
        <div style="width:12px;height:12px;border-radius:50%;background:#3f9164;border:2px solid #f6f2e9;box-shadow:0 0 8px rgba(0,0,0,0.9);"></div>
        <div style="position:absolute;left:50%;bottom:15px;transform:translateX(-50%);white-space:nowrap;background:#3f9164;color:#f6f2e9;border:1.5px solid #d3ccbb;border-radius:4px;padding:0.1rem 0.36rem;font-size:0.66rem;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.6);">Selected Pin</div>
      `;
      markersRef.current.push(
        new MapLibreMarker({ element: pickEl, anchor: 'center' })
          .setLngLat([pickedCoords.lng, pickedCoords.lat])
          .addTo(map)
      );
    }

    if (showBlockIds) {
      KMC_CAMPUS_BUILDINGS_GEOJSON.features.forEach((feat, idx) => {
        const ring: ReadonlyArray<readonly [number, number]> = feat.geometry.coordinates[0] ?? [];
        if (ring.length === 0) return;
        const avgLng = ring.reduce((s, c) => s + c[0], 0) / ring.length;
        const avgLat = ring.reduce((s, c) => s + c[1], 0) / ring.length;
        const idEl = document.createElement('div');
        idEl.style.background = 'rgba(18, 18, 17, 0.85)';
        idEl.style.border = '1px solid #747168';
        idEl.style.color = '#d3ccbb';
        idEl.style.fontSize = '0.6rem';
        idEl.style.fontFamily = 'var(--font-mono)';
        idEl.style.padding = '0 0.22rem';
        idEl.style.borderRadius = '2px';
        idEl.style.pointerEvents = 'none';
        idEl.textContent = `#B${idx + 1}`;
        markersRef.current.push(
          new MapLibreMarker({ element: idEl, anchor: 'center' })
            .setLngLat([avgLng, avgLat])
            .addTo(map)
        );
      });
    }

    surveyPins.forEach((sp, idx) => {
      const dotColor =
        sp.tag === 'tree'
          ? '#3f9164'
          : sp.tag === 'wrong_block'
          ? '#d83a2f'
          : sp.tag
          ? '#38bdf8'
          : '#d3ccbb';
      const displayLabel = sp.label?.trim() || (sp.tag ? sp.tag : `#${idx + 1}`);
      const spEl = document.createElement('div');
      spEl.style.position = 'relative';
      spEl.style.width = '10px';
      spEl.style.height = '10px';
      spEl.style.pointerEvents = 'none';
      const dot = document.createElement('div');
      dot.style.width = '10px';
      dot.style.height = '10px';
      dot.style.borderRadius = '50%';
      dot.style.background = dotColor;
      dot.style.border = '2px solid #f6f2e9';
      dot.style.boxShadow = '0 0 6px rgba(0,0,0,0.85)';
      const badge = document.createElement('div');
      badge.style.position = 'absolute';
      badge.style.left = '50%';
      badge.style.bottom = '13px';
      badge.style.transform = 'translateX(-50%)';
      badge.style.whiteSpace = 'nowrap';
      badge.style.background = dotColor;
      badge.style.color = '#121211';
      badge.style.border = '1px solid #d3ccbb';
      badge.style.borderRadius = '999px';
      badge.style.padding = '0.06rem 0.34rem';
      badge.style.fontSize = '0.6rem';
      badge.style.fontWeight = '800';
      badge.textContent = displayLabel;
      spEl.appendChild(dot);
      spEl.appendChild(badge);
      markersRef.current.push(
        new MapLibreMarker({ element: spEl, anchor: 'center' })
          .setLngLat([sp.lng, sp.lat])
          .addTo(map)
      );
    });

    // Render compact interactive indoor room badges locked to each floor's true 3D elevation
    const activeCfg = activeIndoorBuildingId ? INDOOR_BUILDINGS[activeIndoorBuildingId] : null;
    const displayFloor =
      activeCfg && activeIndoorFloor !== null
        ? activeCfg.supportedFloors.includes(activeIndoorFloor)
          ? activeIndoorFloor
          : activeCfg.supportedFloors[activeCfg.supportedFloors.length - 1]
        : null;
    if (activeCfg && displayFloor !== null && !pickerMode) {
      const floorBaseM = FLOOR_ELEVATION_CONFIG[displayFloor].baseM;
      const pitchRad = (map.getPitch() * Math.PI) / 180;
      const pxPerM = (512 * Math.pow(2, map.getZoom())) / (40075016.686 * Math.cos((18.0 * Math.PI) / 180));
      const initialOffsetY = floorBaseM > 0 ? -Math.round(floorBaseM * pxPerM * Math.sin(pitchRad)) : 0;

      const isMainBldg = activeCfg.id === 'kmc-main-bldg';
      const floorPois = activeCfg.roomPois.filter((p) => p.floor === displayFloor);
      for (const poi of floorPois) {
        const isTarget = activeTarget?.id === poi.id;
        const isInspected = inspectedIndoorRoomId === poi.id;
        const isHighlighted = isTarget || isInspected;
        const badgeColor = isTarget
          ? '#d83a2f'
          : isInspected
          ? '#f6f2e9'
          : poi.kind === 'lift'
          ? '#38bdf8'
          : poi.kind === 'stair'
          ? '#c78b32'
          : poi.kind === 'canteen' || poi.kind === 'entrance'
          ? '#10b981'
          : poi.kind === 'lab'
          ? '#c9656f'
          : '#747168';
        const priority = isHighlighted
          ? 100
          : poi.id === 'poi-mb-principal' || poi.id === 'poi-mb-vrdl' || poi.id === 'poi-mb-way-skill'
          ? 50
          : poi.kind === 'entrance' || poi.kind === 'hall'
          ? 30
          : poi.kind === 'lab'
          ? 20
          : 10;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-testid', `indoor-poi-${poi.id}`);
        btn.title = `${poi.name} — ${poi.signageCue}`;
        btn.style.zIndex = '6';
        btn.style.background = isTarget ? '#d83a2f' : isInspected ? '#2f2d2a' : 'rgba(20, 20, 19, 0.94)';
        btn.style.border = `1.5px solid ${badgeColor}`;
        btn.style.color = '#f6f2e9';
        btn.style.borderRadius = '4px';
        btn.style.padding = isMainBldg ? '1px 4px' : '2px 6px';
        btn.style.fontSize = isMainBldg ? '9px' : '10px';
        btn.style.fontWeight = isHighlighted ? '800' : '600';
        btn.style.whiteSpace = 'nowrap';
        btn.style.cursor = 'pointer';
        btn.style.boxShadow = isInspected ? '0 0 0 2px rgba(246,242,233,0.45), 0 3px 8px rgba(0,0,0,0.85)' : '0 2px 6px rgba(0,0,0,0.8)';
        btn.textContent = poi.shortLabel;
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          onSelectIndoorRoomRef.current?.(poi);
        });
        const marker = new MapLibreMarker({ element: btn, anchor: 'center', offset: [0, initialOffsetY] })
          .setLngLat([poi.lng, poi.lat])
          .addTo(map);
        markersRef.current.push(marker);
        indoorMarkersRef.current.push({
          marker,
          floorBaseM,
          btn,
          shortLabel: poi.shortLabel,
          lng: poi.lng,
          lat: poi.lat,
          priority,
          collapsible: isMainBldg,
          badgeColor,
          isHighlighted,
        });
      }
      syncMarkerAltitudesRef.current();
    }

    // Offline-safe Campus Landmark, Hospital & Boundary Labels (hidden over open indoor cutaway)
    if (!showBlockIds) {
      for (const feat of KMC_BUILDING_LABELS_GEOJSON.features) {
        const [lng, lat] = feat.geometry.coordinates;
        const { label, kind } = feat.properties;
        const activeTitle =
          activeIndoorFloor !== null && activeIndoorBuildingId
            ? INDOOR_BUILDINGS[activeIndoorBuildingId].shortTitle
            : null;
        if (activeTitle && label.toLowerCase().includes(activeTitle.toLowerCase().replace(' building', ''))) {
          continue;
        }
        const tagTarget = findClickableBuildingByLabel(label);
        const isBuildingSelected = Boolean(tagTarget && activeTarget?.id === tagTarget.id);
        const tagEl = document.createElement(tagTarget && !pickerMode ? 'button' : 'div');
        if (tagEl instanceof HTMLButtonElement) {
          tagEl.type = 'button';
          tagEl.setAttribute('data-testid', `building-tag-${tagTarget!.slug}`);
          tagEl.title = `${tagTarget!.name} — Tap for Directions`;
          tagEl.style.pointerEvents = 'auto';
          tagEl.style.cursor = 'pointer';
          tagEl.style.zIndex = '5';
          tagEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            onSelectBuildingTagRef.current?.(tagTarget!);
          });
        } else {
          tagEl.style.pointerEvents = 'none';
        }
        tagEl.style.whiteSpace = 'pre-line';
        tagEl.style.textAlign = 'center';
        tagEl.style.lineHeight = '1.15';
        tagEl.style.fontSize = kind === 'major' || kind === 'hospital' ? '10px' : '9px';
        tagEl.style.fontWeight = kind === 'major' || kind === 'hospital' ? '700' : '600';
        tagEl.style.padding = tagTarget && !pickerMode ? '2px 6px' : '1px 5px';
        tagEl.style.borderRadius = '4px';
        tagEl.style.border = isBuildingSelected
          ? '1px solid #d83a2f'
          : kind === 'hospital'
          ? '1px solid rgba(216, 58, 47, 0.45)'
          : '1px solid rgba(116, 113, 104, 0.55)';
        tagEl.style.background = isBuildingSelected
          ? 'rgba(216, 58, 47, 0.92)'
          : 'rgba(19, 19, 18, 0.88)';
        tagEl.style.color = isBuildingSelected
          ? '#f8f3e9'
          : kind === 'hospital'
          ? '#f3b7b2'
          : '#ded8c8';
        tagEl.textContent = label;
        const meta = CAMPUS_OVERVIEW_LABEL_META[label] ?? { compact: label, priority: 35 };
        const labelMarker = new MapLibreMarker({ element: tagEl, anchor: 'center' })
          .setLngLat([lng, lat])
          .addTo(map);
        markersRef.current.push(labelMarker);
        campusLabelMarkersRef.current.push({
          marker: labelMarker,
          el: tagEl,
          fullLabel: label,
          compactLabel: meta.compact,
          kind,
          lng,
          lat,
          priority: meta.priority,
        });
      }
      syncMarkerAltitudesRef.current();
    }

    // Campus PokéStop / Gym Beacons (centered dot at ground coordinate + tower rising up)
    for (const loc of locations) {
      const isTarget = activeTarget?.id === loc.id;
      const cat = categoryMap.get(loc.category_id);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'pogo-beacon';
      el.setAttribute('data-testid', `pogo-beacon-${loc.id}`);
      el.style.zIndex = '2';
      el.style.border = 'none';
      el.style.background = 'transparent';
      el.style.padding = '0';

      const anchorDot = document.createElement('div');
      anchorDot.className = 'pogo-beacon-anchor';
      anchorDot.style.background = isTarget ? '#d83a2f' : cat?.color_hex ?? '#d83a2f';

      const tower = document.createElement('div');
      tower.className = 'pogo-beacon-tower';

      const label = document.createElement('div');
      label.className = 'pogo-beacon-label';
      label.textContent = loc.name.length > 18 ? `${loc.name.slice(0, 16)}…` : loc.name;

      const head = document.createElement('div');
      head.className = `pogo-beacon-head ${isTarget ? 'active' : ''}`;
      head.style.borderColor = isTarget ? '#d3ccbb' : cat?.color_hex ?? '#d3ccbb';
      head.textContent = loc.is_hotspot ? '★' : '●';
      head.style.color = '#d3ccbb';
      head.style.fontSize = '12px';

      const stem = document.createElement('div');
      stem.className = 'pogo-beacon-stem';

      tower.appendChild(label);
      tower.appendChild(head);
      tower.appendChild(stem);
      el.appendChild(anchorDot);
      el.appendChild(tower);
      el.addEventListener('click', (ev) => {
        if (pickerModeRef.current) {
          if (pickHandlerRef.current) {
            ev.stopPropagation();
            pickHandlerRef.current(loc.latitude, loc.longitude);
          }
          return;
        }
        ev.stopPropagation();
        onSelectLocationRef.current(loc);
      });

      markersRef.current.push(
        new MapLibreMarker({ element: el, anchor: 'center' })
          .setLngLat([loc.longitude, loc.latitude])
          .addTo(map)
      );
    }
  }, [
    locations,
    categoryMap,
    activeTarget?.id,
    pickerMode,
    pickedCoords,
    showBlockIds,
    surveyPins,
    activeIndoorBuildingId,
    activeIndoorFloor,
    inspectedIndoorRoomId,
  ]);

  return (
    <div
      ref={containerRef}
      className={overview2dMode ? 'overview-map-stage' : undefined}
      style={{
        width: '100%',
        height: '100%',
        touchAction: 'none',
        background: overview2dMode
          ? '#131312'
          : 'radial-gradient(ellipse 95% 40% at 50% 24%, rgba(168, 52, 40, 0.42) 0%, rgba(74, 24, 24, 0.24) 48%, rgba(12, 16, 28, 0) 78%), linear-gradient(180deg, #060912 0%, #11182c 14%, #3c1b1d 22%, #6e2923 28%, #1d1415 40%, #121211 100%)',
      }}
      data-testid={overview2dMode ? 'zoomed-out-overview-map' : 'pogo-webgl-stage'}
    />
  );
}

// ---------------------------------------------------------------------------
// 3. Static Zoomed-Out Campus Overview (0° Top-Down & Admin Flat Picker)
// ---------------------------------------------------------------------------
function ZoomedOutCampusOverview({
  locations,
  categoryMap,
  delegatePos,
  delegateSource,
  userHeadingDeg,
  activeTarget,
  inAppRoute,
  pickedCoords,
  projectToOverview,
  unprojectFromOverview,
  onSelectLocation,
  pickerMode,
  onPickCoords,
  showBlockIds = false,
  surveyWaypoints = [],
  surveyPins = [],
  activeIndoorBuildingId = null,
  activeIndoorFloor = null,
  hybridIndoorRoute = null,
  onSelectIndoorRoom,
  onSelectBuildingTag,
  boundsRef,
  zoomLevel,
  recenterNonce,
}: {
  locations: MapLocation[];
  categoryMap: Map<string, MapCategory>;
  delegatePos: { lat: number; lng: number };
  delegateSource: string;
  delegateSpeedMps?: number | null;
  userHeadingDeg?: number | null;
  activeTarget: MapLocation | null;
  inAppRoute: InAppRouteResult | null;
  pickedCoords?: { lat: number; lng: number } | null;
  projectToOverview: (lat: number, lng: number) => { xPct: number; yPct: number };
  unprojectFromOverview: (xRatio: number, yRatio: number) => { lat: number; lng: number };
  onSelectLocation: (loc: MapLocation) => void;
  pickerMode: boolean;
  onPickCoords?: (lat: number, lng: number) => void;
  showBlockIds?: boolean;
  surveyWaypoints?: Array<{ lat: number; lng: number }>;
  surveyPins?: SurveyOverlayPin[];
  activeIndoorBuildingId?: IndoorBuildingId | null;
  activeIndoorFloor?: IndoorFloorId | null;
  hybridIndoorRoute?: HybridIndoorRouteResult | null;
  onSelectIndoorRoom?: (room: IndoorRoomPoi) => void;
  onSelectBuildingTag?: (tag: CampusBuildingNavTarget) => void;
  boundsRef: { minLat: number; maxLat: number; minLng: number; maxLng: number; latSpan: number; lngSpan: number };
  zoomLevel: number;
  recenterNonce: number;
}) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 360, h: 520 });
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number; moved: boolean }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const sync = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setCanvasSize({ w: r.width, h: r.height });
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setPanOffset({ x: 0, y: 0 });
  }, [recenterNonce]);

  const campusAspect = useMemo(() => {
    const cosLat = Math.cos((18.0 * Math.PI) / 180);
    return (boundsRef.lngSpan * cosLat) / Math.max(0.0005, boundsRef.latSpan);
  }, [boundsRef]);

  const stageDims = useMemo(() => {
    const padW = Math.max(120, canvasSize.w - 16);
    const padH = Math.max(120, canvasSize.h - 16);
    let w = padW;
    let h = w / campusAspect;
    if (h > padH) {
      h = padH;
      w = h * campusAspect;
    }
    return { w: Math.round(w), h: Math.round(h) };
  }, [canvasSize, campusAspect]);

  const overviewScale = Math.max(0.95, 1 + (zoomLevel - 16.5) * 0.38);

  const me = projectToOverview(delegatePos.lat, delegatePos.lng);
  const isPickedOnCampus =
    pickedCoords &&
    pickedCoords.lat >= boundsRef.minLat - 1e-5 &&
    pickedCoords.lat <= boundsRef.maxLat + 1e-5 &&
    pickedCoords.lng >= boundsRef.minLng - 1e-5 &&
    pickedCoords.lng <= boundsRef.maxLng + 1e-5;
  const picked = pickedCoords && isPickedOnCampus ? projectToOverview(pickedCoords.lat, pickedCoords.lng) : null;
  const routePoints = (inAppRoute?.path ?? [])
    .map((pt) => {
      const p = projectToOverview(pt.lat, pt.lng);
      return `${p.xPct},${p.yPct}`;
    })
    .join(' ');
  const surveyPoints = surveyWaypoints
    .filter(
      (pt) =>
        pt.lat >= boundsRef.minLat &&
        pt.lat <= boundsRef.maxLat &&
        pt.lng >= boundsRef.minLng &&
        pt.lng <= boundsRef.maxLng
    )
    .map((pt) => {
      const p = projectToOverview(pt.lat, pt.lng);
      return `${p.xPct},${p.yPct}`;
    })
    .join(' ');
  const isLiveBody =
    delegateSource === 'gps_on_campus' ||
    delegateSource === 'simulated_walk' ||
    delegateSource === 'manual_anchor';
  const avatarColor = isLiveBody ? '#d83a2f' : '#c78b32';

  const onCampusSurveyPins = surveyPins.filter(
    (sp) =>
      sp.lat >= boundsRef.minLat &&
      sp.lat <= boundsRef.maxLat &&
      sp.lng >= boundsRef.minLng &&
      sp.lng <= boundsRef.maxLng
  );
  const offCampusSurveyCount = surveyPins.length - onCampusSurveyPins.length;

  return (
    <div
      ref={outerRef}
      className="overview-map-canvas"
      data-testid="zoomed-out-overview-map"
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        dragRef.current = {
          active: true,
          startX: e.clientX,
          startY: e.clientY,
          origX: panOffset.x,
          origY: panOffset.y,
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        if (Math.hypot(dx, dy) > 6) {
          dragRef.current.moved = true;
          setPanOffset({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
        }
      }}
      onPointerUp={() => {
        dragRef.current.active = false;
      }}
      onClick={(e) => {
        if (dragRef.current.moved) {
          dragRef.current.moved = false;
          return;
        }
        if (!pickerMode || !onPickCoords || !stageRef.current) return;
        const rect = stageRef.current.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const xRatio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        const yRatio = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
        const coords = unprojectFromOverview(xRatio, yRatio);
        onPickCoords(coords.lat, coords.lng);
      }}
    >
      {offCampusSurveyCount > 0 && (
        <div
          style={{
            position: 'absolute',
            left: '0.6rem',
            top: '3.6rem',
            zIndex: 20,
            background: 'rgba(20,20,19,0.9)',
            border: '1px solid rgba(199, 139, 50, 0.5)',
            color: '#e5c085',
            borderRadius: 4,
            padding: '0.16rem 0.45rem',
            fontSize: '0.68rem',
            pointerEvents: 'none',
          }}
        >
          {offCampusSurveyCount} off-campus pin(s) outside KMC bounds
        </div>
      )}
      <div
        ref={stageRef}
        className="overview-map-stage"
        style={{
          width: `${stageDims.w}px`,
          height: `${stageDims.h}px`,
          transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${overviewScale})`,
        }}
      >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      >
        <defs>
          <pattern id="grid" width="8" height="8" patternUnits="userSpaceOnUse">
            <path d="M 8 0 L 0 0 0 8" fill="none" stroke="#222220" strokeWidth="0.25" />
          </pattern>
        </defs>
        <rect width="100" height="100" fill="url(#grid)" />

        {/* KMC Campus Grounds Turf & Central Park */}
        {KMC_CAMPUS_TURF_GEOJSON.features.map((feat, idx) => {
          const outer = feat.geometry.coordinates[0] ?? [];
          const pts = outer
            .map(([lng, lat]) => {
              const p = projectToOverview(lat, lng);
              return `${p.xPct.toFixed(2)},${p.yPct.toFixed(2)}`;
            })
            .join(' ');
          const kind = feat.properties.kind;
          const turfFill =
            kind === 'fountain'
              ? '#226ca6'
              : kind === 'cricket_oval'
              ? '#453f2f'
              : kind === 'park'
              ? '#1f3222'
              : '#161e17';
          return (
            <polygon
              key={`turf-${idx}`}
              points={pts}
              fill={turfFill}
              stroke={kind === 'park' ? '#2c4230' : kind === 'fountain' ? '#4fa2df' : undefined}
              strokeWidth={kind === 'park' || kind === 'fountain' ? '0.25' : undefined}
            />
          );
        })}

        {/* Projected Real OSM Campus Buildings & Roads */}
        {KMC_CAMPUS_BUILDINGS_GEOJSON.features.map((feat, idx) => {
          const outer = feat.geometry.coordinates[0] ?? [];
          const pts = outer
            .map(([lng, lat]) => {
              const p = projectToOverview(lat, lng);
              return `${p.xPct.toFixed(2)},${p.yPct.toFixed(2)}`;
            })
            .join(' ');
          const isMain = feat.properties.name.includes('Main Bldg');
          return (
            <polygon
              key={`bld-${idx}`}
              points={pts}
              fill={feat.properties.color ?? (isMain ? '#9e9480' : '#232220')}
              stroke={isMain ? '#e2dac6' : '#747168'}
              strokeWidth={isMain ? '0.45' : '0.28'}
            />
          );
        })}

        {KMC_CAMPUS_ROADS_GEOJSON.features.map((feat, idx) => {
          const pts = feat.geometry.coordinates
            .map(([lng, lat]) => {
              const p = projectToOverview(lat, lng);
              return `${p.xPct.toFixed(2)},${p.yPct.toFixed(2)}`;
            })
            .join(' ');
          return (
            <polyline
              key={`road-${idx}`}
              points={pts}
              fill="none"
              stroke="#535861"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}

        {/* Verified Surveyed Campus Trees (Top-Down Green Canopies) */}
        {KMC_CAMPUS_TREES_META.map((tree) => {
          const pos = projectToOverview(tree.lat, tree.lng);
          const rx = tree.kind === 'ashoka_column' ? 0.55 : 0.95;
          return (
            <g key={tree.id}>
              <circle cx={pos.xPct} cy={pos.yPct} r={rx} fill="#1f4a31" stroke="#0d1911" strokeWidth="0.18" opacity="0.92" />
              <circle cx={pos.xPct} cy={pos.yPct} r={rx * 0.55} fill="#2e6a47" opacity="0.9" />
            </g>
          );
        })}

        {KMC_BUILDING_LABELS_GEOJSON.features.map((feat, idx) => {
          const [lng, lat] = feat.geometry.coordinates;
          const center = projectToOverview(lat, lng);
          const { label, kind } = feat.properties;
          const singleLine = label.replace(/\n/g, ' ');
          const tagTarget = findClickableBuildingByLabel(label);
          const clickable = Boolean(tagTarget && !pickerMode);
          return (
            <text
              key={`lbl-${idx}`}
              x={center.xPct}
              y={center.yPct}
              textAnchor="middle"
              fill={
                tagTarget && activeTarget?.id === tagTarget.id
                  ? '#ff6b5f'
                  : kind === 'hospital'
                  ? '#f3b7b2'
                  : '#d3ccbb'
              }
              fontSize={kind === 'major' ? '2.0' : '1.45'}
              fontWeight="bold"
              opacity={0.95}
              style={{ cursor: clickable ? 'pointer' : undefined }}
              data-testid={clickable ? `building-tag-${tagTarget!.slug}` : undefined}
              onClick={
                clickable
                  ? (ev) => {
                      ev.stopPropagation();
                      onSelectBuildingTag?.(tagTarget!);
                    }
                  : undefined
              }
            >
              {singleLine}
            </text>
          );
        })}

        {showBlockIds &&
          KMC_CAMPUS_BUILDINGS_GEOJSON.features.map((feat, idx) => {
            const outer: ReadonlyArray<readonly [number, number]> = feat.geometry.coordinates[0] ?? [];
            if (outer.length === 0) return null;
            const avgLat = outer.reduce((s, c) => s + c[1], 0) / outer.length;
            const avgLng = outer.reduce((s, c) => s + c[0], 0) / outer.length;
            const center = projectToOverview(avgLat, avgLng);
            return (
              <text
                key={`bid-${idx}`}
                x={center.xPct}
                y={center.yPct}
                textAnchor="middle"
                fill="#e5c085"
                fontSize="1.65"
                fontWeight="bold"
              >
                {`#B${idx + 1}`}
              </text>
            );
          })}

        {surveyWaypoints.length >= 2 && (
          <polyline
            points={surveyPoints}
            fill="none"
            stroke="#3f9164"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {routePoints && (
          <polyline
            points={routePoints}
            fill="none"
            stroke="#d83a2f"
            strokeWidth="1.2"
            strokeDasharray="2.2 1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Active Building Indoor Corridors, Walls & Active Floor Route in Overview */}
        {(() => {
          const ovCfg = activeIndoorBuildingId ? INDOOR_BUILDINGS[activeIndoorBuildingId] : null;
          if (!ovCfg || activeIndoorFloor === null || pickerMode) return null;
          const ovFloor: IndoorFloorId = ovCfg.supportedFloors.includes(activeIndoorFloor)
            ? activeIndoorFloor
            : ovCfg.supportedFloors[ovCfg.supportedFloors.length - 1];
          const ovBp = ovCfg.floorBlueprints[ovFloor];
          if (!ovBp) return null;
          return (
            <>
              {ovBp.corridorLines.map((line, i) => {
                const pts = line
                  .map(([lng, lat]) => {
                    const p = projectToOverview(lat, lng);
                    return `${p.xPct.toFixed(2)},${p.yPct.toFixed(2)}`;
                  })
                  .join(' ');
                return (
                  <polyline
                    key={`sc-corr-${i}`}
                    points={pts}
                    fill="none"
                    stroke="#858176"
                    strokeWidth="0.45"
                    strokeDasharray="0.9 0.6"
                  />
                );
              })}
              {ovBp.barrierLines.map((line, i) => {
                const pts = line
                  .map(([lng, lat]) => {
                    const p = projectToOverview(lat, lng);
                    return `${p.xPct.toFixed(2)},${p.yPct.toFixed(2)}`;
                  })
                  .join(' ');
                return (
                  <polyline
                    key={`sc-barr-${i}`}
                    points={pts}
                    fill="none"
                    stroke="#d83a2f"
                    strokeWidth="0.7"
                  />
                );
              })}
              {(hybridIndoorRoute?.buildingId === ovCfg.id
                ? hybridIndoorRoute.floorPaths[ovFloor] ?? []
                : []
              ).map((seg, i) => {
                const pts = seg
                  .map((pt) => {
                    const p = projectToOverview(pt.lat, pt.lng);
                    return `${p.xPct.toFixed(2)},${p.yPct.toFixed(2)}`;
                  })
                  .join(' ');
                return (
                  <polyline
                    key={`sc-inroute-${i}`}
                    points={pts}
                    fill="none"
                    stroke="#d83a2f"
                    strokeWidth="1.05"
                    strokeDasharray="1.4 0.9"
                    strokeLinecap="round"
                  />
                );
              })}
            </>
          );
        })()}
      </svg>

      {(() => {
        const ovCfg = activeIndoorBuildingId ? INDOOR_BUILDINGS[activeIndoorBuildingId] : null;
        if (!ovCfg || activeIndoorFloor === null || pickerMode) return null;
        const ovFloor: IndoorFloorId = ovCfg.supportedFloors.includes(activeIndoorFloor)
          ? activeIndoorFloor
          : ovCfg.supportedFloors[ovCfg.supportedFloors.length - 1];
        return ovCfg.roomPois
          .filter((poi) => poi.floor === ovFloor)
          .map((poi) => {
            const pos = projectToOverview(poi.lat, poi.lng);
            const isTarget = activeTarget?.id === poi.id;
            return (
              <button
                key={`ov-${poi.id}`}
                type="button"
                onClick={(ev) => {
                  ev.stopPropagation();
                  if (poi.isDestination) onSelectIndoorRoom?.(poi);
                }}
                title={`${poi.name} — ${poi.signageCue}`}
                style={{
                  position: 'absolute',
                  left: `${pos.xPct}%`,
                  top: `${pos.yPct}%`,
                  transform: 'translate(-50%, -50%)',
                  zIndex: 14,
                  background: isTarget ? '#d83a2f' : 'rgba(20, 20, 19, 0.88)',
                  border: `1px solid ${isTarget ? '#f6f2e9' : '#747168'}`,
                  color: '#f6f2e9',
                  borderRadius: '2px',
                  padding: '0 0.2rem',
                  fontSize: '0.52rem',
                  fontWeight: 700,
                  cursor: poi.isDestination ? 'pointer' : 'default',
                  whiteSpace: 'nowrap',
                }}
              >
                {poi.shortLabel}
              </button>
            );
          });
      })()}

      {onCampusSurveyPins.map((sp, idx) => {
        const pos = projectToOverview(sp.lat, sp.lng);
        const dotColor =
          sp.tag === 'tree'
            ? '#3f9164'
            : sp.tag === 'wrong_block'
            ? '#d83a2f'
            : sp.tag
            ? '#38bdf8'
            : '#d3ccbb';
        const displayLabel = sp.label?.trim() || (sp.tag ? sp.tag : `#${idx + 1}`);
        const alignShift = pos.xPct < 14 ? '0%' : pos.xPct > 86 ? '-100%' : '-50%';
        return (
          <div
            key={sp.id}
            style={{
              position: 'absolute',
              left: `${pos.xPct}%`,
              top: `${pos.yPct}%`,
              width: 10,
              height: 10,
              transform: 'translate(-50%, -50%)',
              zIndex: 15,
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: dotColor,
                border: '2px solid #f6f2e9',
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: '50%',
                bottom: '12px',
                transform: `translateX(${alignShift})`,
                background: dotColor,
                color: '#121211',
                border: '1px solid #d3ccbb',
                borderRadius: '3px',
                padding: '0 0.25rem',
                fontSize: '0.58rem',
                fontWeight: 800,
                whiteSpace: 'nowrap',
              }}
            >
              {displayLabel}
            </div>
          </div>
        );
      })}

      <div
        data-testid="overview-delegate-dot"
        data-lat={delegatePos.lat.toFixed(6)}
        data-lng={delegatePos.lng.toFixed(6)}
        style={{
          position: 'absolute',
          left: `${me.xPct}%`,
          top: `${me.yPct}%`,
          width: 46,
          height: 46,
          transform: 'translate(-50%, -50%)',
          zIndex: 12,
          pointerEvents: 'none',
        }}
      >
        {typeof userHeadingDeg === 'number' && Number.isFinite(userHeadingDeg) && (
          <div
            data-testid="overview-heading-cone"
            data-heading={String(Math.round(userHeadingDeg))}
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: 82,
              height: 82,
              transform: `translate(-50%, -50%) rotate(${Math.round(userHeadingDeg)}deg)`,
              pointerEvents: 'none',
            }}
            dangerouslySetInnerHTML={{ __html: createHeadingArrowSvg(avatarColor) }}
          />
        )}
        <div
          className="delegate-gps-pulse"
          style={{ width: 46, height: 46, left: '50%', top: '50%', borderColor: avatarColor }}
        />
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: 14,
            height: 14,
            borderRadius: '50%',
            background: avatarColor,
            border: '2px solid #d3ccbb',
            transform: 'translate(-50%, -50%)',
          }}
        />
      </div>

      {pickerMode && picked && (
        <div
          data-testid="picked-coord-marker"
          style={{
            position: 'absolute',
            left: `${picked.xPct}%`,
            top: `${picked.yPct}%`,
            width: 12,
            height: 12,
            transform: 'translate(-50%, -50%)',
            zIndex: 18,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              width: 12,
              height: 12,
              borderRadius: '50%',
              background: '#3f9164',
              border: '2px solid #f6f2e9',
              boxShadow: '0 0 6px rgba(0,0,0,0.85)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: '50%',
              bottom: '14px',
              transform: `translateX(${picked.xPct < 15 ? '-10%' : picked.xPct > 85 ? '-90%' : '-50%'})`,
              background: '#3f9164',
              color: '#f6f2e9',
              border: '2px solid #d3ccbb',
              borderRadius: '4px',
              padding: '0.12rem 0.36rem',
              fontSize: '0.64rem',
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            Selected Pin
          </div>
        </div>
      )}

      {locations
        .filter((loc) => isInsideKmcCampus(loc.latitude, loc.longitude) || (loc.latitude >= boundsRef.minLat && loc.latitude <= boundsRef.maxLat))
        .map((loc) => {
        const pos = projectToOverview(loc.latitude, loc.longitude);
        const isTarget = activeTarget?.id === loc.id;
        const cat = categoryMap.get(loc.category_id);
        return (
          <button
            key={loc.id}
            type="button"
            onClick={(e) => {
              if (pickerMode) return;
              e.stopPropagation();
              onSelectLocation(loc);
            }}
            data-testid={`overview-pin-${loc.id}`}
            style={{
              position: 'absolute',
              left: `${pos.xPct}%`,
              top: `${pos.yPct}%`,
              transform: 'translate(-50%, -50%)',
              zIndex: isTarget ? 15 : 10,
              background: isTarget ? '#d83a2f' : '#1d1d1c',
              border: `2px solid ${isTarget ? '#d3ccbb' : cat?.color_hex ?? '#747168'}`,
              color: '#d3ccbb',
              borderRadius: '4px',
              padding: '0.2rem 0.42rem',
              fontSize: '0.68rem',
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {loc.is_hotspot ? '★ ' : ''}
            {loc.name.length > 20 ? `${loc.name.slice(0, 18)}…` : loc.name}
          </button>
        );
      })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Unified Dual-Mode Map Component
// ---------------------------------------------------------------------------
export function KmcCampusMap({
  categories,
  locations,
  delegatePoints = 0,
  delegateLabel = 'Delegate',
  avatarVariant = 'male',
  height = '490px',
  fullScreen = false,
  onCloseMap,
  closeLabel = 'Card',
  onToggleFullScreen,
  pickerMode = false,
  pickedCoords = null,
  onPickCoords,
  showBlockIds = false,
  surveyWaypoints = [],
  surveyPins = [],
  allow3DPicker = false,
  hideLocations = false,
  studioHeaderActions,
  studioOverlayContent,
  hasBottomSheet = false,
  onLiveGpsFix,
}: KmcCampusMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const googleMapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined;
  const googleMapsConfigured = Boolean(apiKey && !apiKey.includes('your-restricted-google-maps'));

  const [radarOpen, setRadarOpen] = useState<boolean>(false);
  const [tilt67, setTilt67] = useState<boolean>(!pickerMode || allow3DPicker);
  const [zoomLevel, setZoomLevel] = useState<number>(pickerMode ? 17.5 : TPP_DEFAULT_ZOOM);
  const [zoomCommandNonce] = useState<number>(0);
  const [recenterNonce, setRecenterNonce] = useState<number>(0);
  const [followUser, setFollowUser] = useState<boolean>(true);
  const [gpsPromptDismissed, setGpsPromptDismissed] = useState<boolean>(false);
  const [statusBannerDismissed, setStatusBannerDismissed] = useState<boolean>(false);
  const [showPermissionSteps, setShowPermissionSteps] = useState<boolean>(false);
  const [manualAnchorOpen, setManualAnchorOpen] = useState<boolean>(false);
  const [focusSkillCenterNonce, setFocusSkillCenterNonce] = useState<number>(0);
  const [inspectedIndoorPoi, setInspectedIndoorPoi] = useState<IndoorRoomPoi | null>(null);
  const [selectedBuildingTag, setSelectedBuildingTag] = useState<CampusBuildingNavTarget | null>(null);
  const [directionsState, setDirectionsState] = useState<'minimized' | 'peek' | 'expanded'>('peek');
  const [webglFailed, setWebglFailed] = useState<boolean>(false);
  const [googleSteps, setGoogleSteps] = useState<Array<{ instruction: string; distanceMeters: number }> | null>(null);
  const hasAutoCenteredRef = useRef<boolean>(false);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filteredLocations = useMemo(() => {
    if (hideLocations) return [];
    return locations;
  }, [locations, hideLocations]);

  const {
    viewMode,
    setViewMode,
    activeTarget,
    activeIndoorBuildingId,
    setActiveIndoorBuildingId,
    activeIndoorFloor,
    setActiveIndoorFloor,
    hybridIndoorRoute,
    setTargetId,
    rawGps,
    delegatePosition,
    gpsFixMethod,
    gpsAcquiringSeconds,
    manualAnchorPos,
    setManualCampusAnchor,
    gpsError,
    gpsErrorCode,
    gpsPermissionState,
    compassPermissionState,
    allowCoarseFallback,
    enableCoarseFallback,
    requestCompassPermission,
    userHeadingDeg,
    gpsQuality,
    offCampusDistanceKm,
    isArrived,
    refreshGps,
    inAppRoute,
    navigationBlockedReason,
    navMetrics,
    campusAnchor,
    bounds,
    projectToOverview,
    unprojectFromOverview,
  } = useCampusNavigation(locations);

  useEffect(() => {
    if (rawGps) {
      onLiveGpsFix?.(rawGps);
    }
  }, [rawGps, onLiveGpsFix]);

  useEffect(() => {
    if (!fullScreen || typeof document === 'undefined') return;
    document.body.classList.add('map-overscroll-lock');
    return () => {
      document.body.classList.remove('map-overscroll-lock');
    };
  }, [fullScreen]);

  useEffect(() => {
    if (
      (delegatePosition.source === 'gps_on_campus' || delegatePosition.source === 'manual_anchor') &&
      !hasAutoCenteredRef.current
    ) {
      hasAutoCenteredRef.current = true;
      setRecenterNonce((n) => n + 1);
    }
    if (delegatePosition.source === 'gps_on_campus') {
      setStatusBannerDismissed(false);
    }
  }, [delegatePosition.source]);

  const anchorPresets = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ lat: number; lng: number; label: string }> = [];
    for (const loc of locations.slice(0, 6)) {
      if (!seen.has(loc.name)) {
        seen.add(loc.name);
        list.push({ lat: loc.latitude, lng: loc.longitude, label: loc.name });
      }
    }
    for (const spot of DEFAULT_INDOOR_ANCHOR_SPOTS) {
      if (!seen.has(spot.label)) {
        seen.add(spot.label);
        list.push({ ...spot });
      }
    }
    return list;
  }, [locations]);

  useEffect(() => {
    if (pickerMode && !allow3DPicker) {
      setViewMode('zoomed_overview');
      setTilt67(false);
    }
  }, [pickerMode, allow3DPicker, setViewMode]);

  useEffect(() => {
    setGoogleSteps(null);
  }, [activeTarget?.id]);

  // Camera bearing stays strictly manual/static; gyroscope & course heading only rotate the character.
  const effectiveHeading = DEFAULT_CAMPUS_BEARING_DEG;

  const activeSteps = googleSteps && googleSteps.length > 0 ? googleSteps : inAppRoute?.steps ?? [];
  const nextStep = activeSteps[0] ?? null;

  const handleSelectLocation = useCallback(
    (loc: MapLocation) => {
      setTargetId(loc.id);
      setDirectionsState('expanded');
      setSelectedBuildingTag(null);
      setRadarOpen(false);
    },
    [setTargetId]
  );

  const handleInspectBuildingTag = useCallback((tag: CampusBuildingNavTarget) => {
    setSelectedBuildingTag(tag);
    setInspectedIndoorPoi(null);
    setRadarOpen(false);
    setDirectionsState((prev) => (prev === 'expanded' ? 'minimized' : prev));
  }, []);

  const handleNavigateToBuilding = useCallback(
    (tag: CampusBuildingNavTarget) => {
      setTargetId(tag.id);
      setDirectionsState('expanded');
      setSelectedBuildingTag(null);
      setRadarOpen(false);
    },
    [setTargetId]
  );

  const handleInspectIndoorPoi = useCallback(
    (room: IndoorRoomPoi) => {
      setSelectedBuildingTag(null);
      setInspectedIndoorPoi(room);
      setActiveIndoorBuildingId(room.buildingId);
      setActiveIndoorFloor(room.floor);
    },
    [setActiveIndoorBuildingId, setActiveIndoorFloor]
  );

  const handleInspectSkillCenter = useCallback(
    (buildingId: IndoorBuildingId = 'kmc-skill-center') => {
      setInspectedIndoorPoi(null);
      setActiveIndoorBuildingId(buildingId);
      setActiveIndoorFloor((prev) =>
        buildingId === 'kmc-main-bldg' || buildingId === 'kmc-sports-auditorium'
          ? 0
          : prev === null
          ? 0
          : prev
      );
      setFocusSkillCenterNonce((n) => n + 1);
    },
    [setActiveIndoorBuildingId, setActiveIndoorFloor]
  );

  const handleToggleSkillCenterFloors = useCallback(() => {
    setActiveIndoorFloor((prev) => {
      if (prev === null) {
        setActiveIndoorBuildingId((currBldg) => currBldg ?? 'kmc-skill-center');
        setFocusSkillCenterNonce((n) => n + 1);
        return 0;
      }
      setInspectedIndoorPoi(null);
      setActiveIndoorBuildingId(null);
      return null;
    });
  }, [setActiveIndoorBuildingId, setActiveIndoorFloor]);

  const handleWebGlError = useCallback(() => {
    setWebglFailed(true);
  }, []);

  return (
    <div
      className={fullScreen ? 'pogo-fullscreen' : 'map-viewport'}
      style={fullScreen ? undefined : { height }}
      data-testid="kmc-campus-map"
    >
      {/* Top Floating Pokemon GO / Studio HUD */}
      <div className="pogo-hud-top">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.45rem',
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
            borderLeft: '3px solid var(--accent-crimson)',
            borderRadius: '4px',
            padding: '0.35rem 0.5rem',
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              display: 'flex',
              gap: '0.3rem',
              alignItems: 'center',
              justifyContent: pickerMode ? 'space-between' : 'flex-start',
              width: pickerMode ? '100%' : 'auto',
              flexWrap: 'nowrap',
            }}
          >
            {onCloseMap && (
              <button
                type="button"
                className="btn"
                style={{ padding: '0.3rem 0.52rem', fontSize: '0.73rem', flexShrink: 0 }}
                onClick={onCloseMap}
                aria-label={closeLabel}
                title={closeLabel}
                data-testid="close-campus-map-btn"
              >
                <ArrowLeft size={15} />
              </button>
            )}
            <div style={{ display: 'flex', gap: '0.28rem', alignItems: 'center', flexShrink: 0 }}>
              <button
                type="button"
                className={`btn ${viewMode === 'pokemon_nav' ? 'btn-primary' : 'btn-ghost'}`}
                style={{ padding: '0.28rem 0.62rem', fontSize: '0.73rem', fontWeight: 800, letterSpacing: '0.03em' }}
                onClick={() => {
                  setViewMode('pokemon_nav');
                  setTilt67(true);
                }}
                aria-label="3D Nav"
                title="3D View"
                data-testid="map-mode-pogo-btn"
              >
                3D
              </button>
              <button
                type="button"
                className={`btn ${viewMode === 'zoomed_overview' ? 'btn-primary' : 'btn-ghost'}`}
                style={{ padding: '0.28rem 0.62rem', fontSize: '0.73rem', fontWeight: 800, letterSpacing: '0.03em' }}
                onClick={() => {
                  setViewMode('zoomed_overview');
                  setTilt67(false);
                }}
                aria-label="Overview"
                title="2D Overview"
                data-testid="map-mode-overview-btn"
              >
                2D
              </button>
              {onToggleFullScreen && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '0.3rem 0.5rem', fontSize: '0.73rem' }}
                  onClick={onToggleFullScreen}
                  aria-label={fullScreen ? 'Exit Full View' : 'Full Screen Map'}
                  title={fullScreen ? 'Exit Full View' : 'Full Screen Map'}
                  data-testid="toggle-map-fullscreen-btn"
                >
                  {fullScreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
              )}
            </div>
          </div>
        </div>

        {studioHeaderActions}

        {pickerMode && (
          <div
            data-testid="studio-gps-telemetry"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.4rem',
              padding: '0.2rem 0.45rem',
              borderRadius: '4px',
              background: 'rgba(22, 22, 21, 0.9)',
              border: `1px solid ${
                delegatePosition.source === 'gps_on_campus'
                  ? 'rgba(63, 145, 100, 0.45)'
                  : 'rgba(199, 139, 50, 0.5)'
              }`,
              fontSize: '0.68rem',
              color: 'var(--text-secondary)',
            }}
          >
            <span className="mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {rawGps
                ? typeof rawGps.acc === 'number' && rawGps.acc > MAX_VALID_CAMPUS_GPS_ACCURACY_M
                  ? `Approx ±${Math.round(rawGps.acc)}m • Enable Precise GPS`
                  : `${rawGps.lat.toFixed(5)}, ${rawGps.lng.toFixed(5)} • ±${
                      typeof rawGps.acc === 'number' ? Math.round(rawGps.acc) : '?'
                    }m${userHeadingDeg !== null ? ` • ${formatCardinalHeading(userHeadingDeg)}` : ''}${
                      !isInsideKmcCampus(rawGps.lat, rawGps.lng) ? ' • Off-KMC' : ''
                    }`
                : gpsError
                ? `GPS: ${gpsError}`
                : 'Acquiring live GPS…'}
            </span>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '0.14rem 0.34rem', flexShrink: 0 }}
              onClick={() => {
                requestCompassPermission();
                refreshGps();
              }}
              aria-label="Refresh Live GPS"
              title="Refresh Live GPS"
              data-testid="studio-refresh-gps-btn"
            >
              <RefreshCw size={12} />
            </button>
          </div>
        )}

        {/* Non-Blocking Cross-Browser Permission & Precision Helper with Enable + No Thanks */}
        {!gpsPromptDismissed &&
          (gpsPermissionState === 'denied' ||
            gpsErrorCode === 'PERMISSION_DENIED' ||
            delegatePosition.source === 'gps_coarse_approximate' ||
            gpsErrorCode === 'POSITION_UNAVAILABLE' ||
            gpsErrorCode === 'TIMEOUT' ||
            compassPermissionState === 'prompt') && (
          <div
            data-testid="location-permission-prompt"
            style={{
              display: 'grid',
              gap: '0.32rem',
              padding: '0.36rem 0.52rem',
              borderRadius: '4px',
              background: 'rgba(22, 22, 21, 0.94)',
              border: '1px solid rgba(216, 58, 47, 0.45)',
              borderLeft: '3px solid var(--accent-crimson)',
              fontSize: '0.71rem',
              color: 'var(--text-secondary)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span style={{ flex: '1 1 170px' }}>
                {gpsPermissionState === 'denied' || gpsErrorCode === 'PERMISSION_DENIED'
                  ? 'Location blocked — enable Precise Location for live GPS & compass arrow.'
                  : delegatePosition.source === 'gps_coarse_approximate'
                  ? `Only Approximate GPS (±${Math.round(delegatePosition.accuracyMeters ?? 2000)}m) active — enable Precise Location.`
                  : compassPermissionState === 'prompt'
                  ? 'Tap Enable to unlock live GPS and turn-direction compass arrow.'
                  : 'Precise GPS unavailable — enable Location permission or use basic map.'}
              </span>
              <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '0.18rem 0.5rem', fontSize: '0.68rem' }}
                  onClick={() => {
                    requestCompassPermission();
                    refreshGps();
                    setFollowUser(true);
                    setRecenterNonce((n) => n + 1);
                    if (
                      gpsPermissionState === 'denied' ||
                      gpsErrorCode === 'PERMISSION_DENIED' ||
                      delegatePosition.source === 'gps_coarse_approximate'
                    ) {
                      setShowPermissionSteps(true);
                    }
                  }}
                  data-testid="enable-precise-gps-btn"
                >
                  Enable
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '0.18rem 0.48rem', fontSize: '0.68rem' }}
                  onClick={() => {
                    setGpsPromptDismissed(true);
                    setShowPermissionSteps(false);
                    enableCoarseFallback();
                  }}
                  data-testid="dismiss-gps-prompt-btn"
                >
                  No thanks
                </button>
              </div>
            </div>
            {showPermissionSteps && (
              <div
                data-testid="permission-steps-hint"
                style={{ fontSize: '0.66rem', color: 'var(--text-muted)', lineHeight: 1.35 }}
              >
                Chrome / Brave: tap the address-bar icon → Permissions → Location → Precise. Safari (iOS): tap AA / Settings → Website Settings → Location → Allow.
              </div>
            )}
          </div>
        )}

        {/* Strict KMC-Only Geofence / GPS Status Chip + Indoor Spot Override */}
        {!pickerMode && !statusBannerDismissed && (
          <div style={{ display: 'grid', gap: '0.28rem' }}>
            <div
              data-testid="geofence-status-banner"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.4rem',
                flexWrap: 'wrap',
                padding: '0.26rem 0.55rem',
                borderRadius: '4px',
                background: 'rgba(22, 22, 21, 0.9)',
                border: `1px solid ${
                  delegatePosition.source === 'gps_on_campus' || delegatePosition.source === 'manual_anchor'
                    ? 'rgba(63, 145, 100, 0.45)'
                    : 'rgba(199, 139, 50, 0.55)'
                }`,
                fontSize: '0.71rem',
                color: 'var(--text-secondary)',
              }}
            >
              <span>
                {delegatePosition.source === 'gps_off_campus_preview' &&
                  `Outside KMC campus (${offCampusDistanceKm ?? '—'} km away) — Previewing routes from Main Gate`}
                {delegatePosition.source === 'gps_adjacent_outside' &&
                  'Outside KMC campus — Navigation disabled from external areas (no route into campus)'}
                {delegatePosition.source === 'gps_coarse_approximate' &&
                  `${allowCoarseFallback ? 'Basic Map' : 'Approximate GPS'} (±${Math.round(delegatePosition.accuracyMeters ?? 2000)}m) — ${
                    allowCoarseFallback ? 'Low-accuracy mode' : 'Enable Precise Location'
                  }`}
                {delegatePosition.source === 'manual_anchor' &&
                  `Pinned at ${manualAnchorPos?.label ?? 'Campus Spot'} • Indoor Mode${
                    userHeadingDeg !== null ? ` • ${formatCardinalHeading(userHeadingDeg)}` : ''
                  }`}
                {delegatePosition.source === 'campus_gate_fallback' &&
                  (allowCoarseFallback
                    ? 'Basic Map — Previewing KMC campus from Main Gate'
                    : gpsError
                    ? `GPS (${gpsError}) — Previewing from Gate`
                    : gpsAcquiringSeconds >= 6
                    ? `Slow GNSS indoors (${gpsAcquiringSeconds}s) — Set Spot or enable Wi-Fi`
                    : `Acquiring GPS (${gpsAcquiringSeconds}s) — Scanning GNSS & Wi-Fi…`)}
                {delegatePosition.source === 'gps_on_campus' &&
                  `On KMC Campus • ${gpsFixMethod === 'fused' ? 'Wi-Fi/Fused' : 'Live GPS'} ±${Math.round(
                    delegatePosition.accuracyMeters ?? 10
                  )}m${userHeadingDeg !== null ? ` • ${formatCardinalHeading(userHeadingDeg)}` : ''}`}
              </span>
              {delegatePosition.source !== 'gps_on_campus' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexShrink: 0, flexWrap: 'wrap' }}>
                  {(delegatePosition.source === 'gps_off_campus_preview' ||
                    delegatePosition.source === 'gps_adjacent_outside' ||
                    delegatePosition.source === 'gps_coarse_approximate') && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '0.12rem 0.48rem', fontSize: '0.68rem' }}
                      onClick={() =>
                        window.open(
                          'https://www.google.com/maps/dir/?api=1&destination=17.99742,79.58867',
                          '_blank',
                          'noopener,noreferrer'
                        )
                      }
                      data-testid="open-maps-to-kmc-btn"
                    >
                      Open Maps to KMC
                    </button>
                  )}
                  {(delegatePosition.source === 'campus_gate_fallback' ||
                    delegatePosition.source === 'gps_coarse_approximate' ||
                    delegatePosition.source === 'manual_anchor') && (
                    <button
                      type="button"
                      className={`btn ${manualAnchorOpen ? 'btn-primary' : 'btn-ghost'}`}
                      style={{ padding: '0.1rem 0.42rem', fontSize: '0.68rem' }}
                      onClick={() => setManualAnchorOpen((v) => !v)}
                      data-testid="toggle-manual-anchor-btn"
                    >
                      {delegatePosition.source === 'manual_anchor' ? 'Change' : 'Set Spot'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: '0.1rem 0.42rem', fontSize: '0.68rem' }}
                    onClick={() => {
                      setManualAnchorOpen(false);
                      setStatusBannerDismissed(false);
                      requestCompassPermission();
                      refreshGps();
                    }}
                    data-testid="retry-gps-btn"
                  >
                    {delegatePosition.source === 'manual_anchor' ? 'Use Live GPS' : 'Retry GPS'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: '0.1rem 0.28rem', lineHeight: 1 }}
                    onClick={() => {
                      setManualAnchorOpen(false);
                      setStatusBannerDismissed(true);
                    }}
                    aria-label="Dismiss location notice"
                    title="Dismiss"
                    data-testid="dismiss-geofence-banner-btn"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
              {delegatePosition.source === 'gps_on_campus' && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '0.1rem 0.26rem', lineHeight: 1, flexShrink: 0 }}
                  onClick={() => setStatusBannerDismissed(true)}
                  aria-label="Dismiss location notice"
                  title="Dismiss"
                  data-testid="dismiss-geofence-banner-btn"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {manualAnchorOpen && (
              <div
                data-testid="manual-anchor-picker"
                style={{
                  display: 'flex',
                  gap: '0.3rem',
                  flexWrap: 'wrap',
                  padding: '0.32rem 0.48rem',
                  borderRadius: '4px',
                  background: 'rgba(22, 22, 21, 0.94)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {anchorPresets.map((spot) => (
                  <button
                    key={spot.label}
                    type="button"
                    className={`btn ${manualAnchorPos?.label === spot.label ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ padding: '0.16rem 0.46rem', fontSize: '0.68rem' }}
                    onClick={() => {
                      setManualCampusAnchor(spot);
                      setManualAnchorOpen(false);
                      setFollowUser(true);
                      setRecenterNonce((n) => n + 1);
                    }}
                    data-testid={`manual-anchor-${spot.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                  >
                    {spot.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTarget && navigationBlockedReason && !inAppRoute && !pickerMode && (
          <div className="pogo-turn-banner" data-testid="outside-campus-no-route-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
              <Navigation2 size={18} color="#f59e0b" style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#f6f2e9' }}>
                  No walking route into KMC campus from here
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                  {navigationBlockedReason} — Enter through KMC Main Gate or open Maps.
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '0.24rem 0.5rem', flexShrink: 0 }}
              onClick={() => setTargetId(null)}
              title="Stop navigating"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Compact Google Maps-Style Next-Turn Pill (NO nested list, NO accidental X delete) */}
        {activeTarget && nextStep && !pickerMode && (
          <div
            className={`pogo-nav-pill ${directionsState === 'minimized' ? 'minimized' : ''}`}
            data-testid="inapp-turn-banner"
            onClick={() =>
              setDirectionsState((prev) => (prev === 'minimized' ? 'peek' : 'minimized'))
            }
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0, flex: 1 }}>
              <Navigation2
                size={directionsState === 'minimized' ? 14 : 17}
                color={isArrived ? '#3f9164' : 'var(--accent-crimson)'}
                style={{ flexShrink: 0 }}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: directionsState === 'minimized' ? '0.73rem' : '0.82rem',
                    lineHeight: 1.2,
                    color: '#f6f2e9',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {isArrived ? `Arrived at ${activeTarget.name}!` : nextStep.instruction}
                  </span>
                  {gpsQuality === 'weak' && (
                    <span
                      className="pill"
                      style={{
                        fontSize: '0.6rem',
                        padding: '0.06rem 0.3rem',
                        borderColor: '#f59e0b',
                        color: '#f59e0b',
                        flexShrink: 0,
                      }}
                      data-testid="weak-gps-badge"
                    >
                      Weak GPS
                    </span>
                  )}
                </div>
                {directionsState !== 'minimized' && (
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.08rem' }}>
                    {isArrived
                      ? `Within ${navMetrics?.distanceLabel} of destination`
                      : `${formatDistance(nextStep.distanceMeters)} • Total ${navMetrics?.distanceLabel} (~${navMetrics?.walkMinutes} min)`}
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '0.18rem 0.32rem', flexShrink: 0 }}
              onClick={(ev) => {
                ev.stopPropagation();
                setDirectionsState((prev) => (prev === 'minimized' ? 'peek' : 'minimized'));
              }}
              aria-label={directionsState === 'minimized' ? 'Show directions' : 'Collapse directions'}
              title={directionsState === 'minimized' ? 'Show directions' : 'Collapse directions'}
              data-testid="toggle-turn-collapse-btn"
            >
              {directionsState === 'minimized' ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
            </button>
          </div>
        )}

        {/* Active Indoor Floor Cutaway Context Strip */}
        {(() => {
          const activeCfg = activeIndoorBuildingId ? INDOOR_BUILDINGS[activeIndoorBuildingId] : null;
          if (!activeCfg || activeIndoorFloor === null || pickerMode) return null;
          const displayFloor: IndoorFloorId = activeCfg.supportedFloors.includes(activeIndoorFloor)
            ? activeIndoorFloor
            : activeCfg.supportedFloors[activeCfg.supportedFloors.length - 1];
          const bp = activeCfg.floorBlueprints[displayFloor];
          if (!bp) return null;
          return (
            <div
              data-testid="indoor-floor-banner"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.45rem',
                flexWrap: 'wrap',
                padding: '0.25rem 0.55rem',
                borderRadius: '4px',
                background: 'rgba(20, 20, 19, 0.92)',
                border: '1px solid rgba(216, 58, 47, 0.45)',
                fontSize: '0.7rem',
                color: '#f6f2e9',
              }}
            >
              <span>
                <strong>
                  {activeCfg.shortTitle} • {bp.title} ({bp.code})
                </strong>
                <span style={{ color: 'var(--text-muted)' }}> — Tap any room or doorway</span>
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
                <button
                  type="button"
                  className={`btn ${activeCfg.id === 'kmc-main-bldg' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ padding: '0.1rem 0.36rem', fontSize: '0.64rem' }}
                  onClick={() => handleInspectSkillCenter('kmc-main-bldg')}
                  data-testid="switch-indoor-main-bldg-btn"
                >
                  Main Bldg (G)
                </button>
                <button
                  type="button"
                  className={`btn ${activeCfg.id === 'kmc-skill-center' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ padding: '0.1rem 0.36rem', fontSize: '0.64rem' }}
                  onClick={() => handleInspectSkillCenter('kmc-skill-center')}
                  data-testid="switch-indoor-skill-center-btn"
                >
                  Skill Center
                </button>
                <button
                  type="button"
                  className={`btn ${activeCfg.id === 'kmc-sports-auditorium' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ padding: '0.1rem 0.36rem', fontSize: '0.64rem' }}
                  onClick={() => handleInspectSkillCenter('kmc-sports-auditorium')}
                  data-testid="switch-indoor-sports-aud-btn"
                >
                  Sports Aud (G)
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '0.1rem 0.36rem', fontSize: '0.66rem', flexShrink: 0 }}
                  onClick={() => {
                    setInspectedIndoorPoi(null);
                    setActiveIndoorBuildingId(null);
                    setActiveIndoorFloor(null);
                  }}
                  data-testid="close-indoor-cutaway-btn"
                >
                  Exit 3D
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Right Vertical HUD Rail */}
      <div
        className={`pogo-hud-rail ${hasBottomSheet ? 'sheet-open' : ''} ${
          activeTarget && nextStep && !pickerMode && directionsState === 'peek'
            ? 'sheet-peek'
            : activeTarget && nextStep && !pickerMode && directionsState === 'expanded'
              ? 'sheet-expanded'
              : ''
        }`}
      >
        <button
          type="button"
          className={`pogo-rail-btn ${followUser && delegatePosition.source === 'gps_on_campus' ? 'active' : ''}`}
          title={followUser ? 'Following Live GPS (Tap to Recenter)' : 'Recenter & Follow GPS'}
          onClick={() => {
            requestCompassPermission();
            setFollowUser(true);
            refreshGps();
            if (viewMode === 'pokemon_nav' && !pickerMode) {
              setTilt67(true);
              setZoomLevel(TPP_DEFAULT_ZOOM);
            }
            setRecenterNonce((n) => n + 1);
          }}
          data-testid="map-recenter-btn"
        >
          <Crosshair size={16} />
        </button>
        {!pickerMode && (
          <>
            <button
              type="button"
              className={`pogo-rail-btn ${activeIndoorFloor !== null ? 'active' : ''}`}
              title={activeIndoorFloor !== null ? 'Hide Indoor Floor Blueprint' : 'Toggle Indoor Floor Cutaway'}
              onClick={handleToggleSkillCenterFloors}
              data-testid="toggle-skillcenter-floors-btn"
            >
              <Building2 size={15} />
            </button>
            {activeIndoorFloor !== null && activeIndoorBuildingId && (
              <div
                data-testid="indoor-floor-selector"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                  background: 'rgba(20, 20, 19, 0.92)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '6px',
                  padding: '2px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.6)',
                }}
              >
                {INDOOR_BUILDINGS[activeIndoorBuildingId].supportedFloors.map((flId) => {
                  const flLabel = flId === 0 ? 'G' : `${flId}F`;
                  const isActive = activeIndoorFloor === flId;
                  return (
                    <button
                      key={flId}
                      type="button"
                      data-testid={`floor-btn-${flId}`}
                      onClick={() => setActiveIndoorFloor(flId)}
                      style={{
                        minWidth: 32,
                        height: 26,
                        borderRadius: '4px',
                        border: 'none',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        background: isActive ? 'var(--accent-crimson)' : 'transparent',
                        color: isActive ? '#f6f2e9' : 'var(--text-secondary)',
                      }}
                    >
                      {flLabel}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Main Map Engine */}
      {(() => {
        const renderGoogleStage = (flatPicker: boolean) => (
          <APIProvider apiKey={apiKey!}>
            <GoogleVectorNavStage
              locations={filteredLocations}
              delegatePos={delegatePosition}
              delegateSource={delegatePosition.source}
              activeTarget={activeTarget}
              inAppRoute={inAppRoute}
              tilt67={flatPicker ? false : tilt67}
              headingDeg={flatPicker ? 0 : effectiveHeading}
              zoomLevel={flatPicker ? 17 : zoomLevel}
              pickerMode={flatPicker ? true : pickerMode}
              pickedCoords={pickedCoords}
              onSelectLocation={handleSelectLocation}
              onPickCoords={onPickCoords}
              onStepsResolved={setGoogleSteps}
              campusAnchor={campusAnchor}
              mapId={googleMapId}
              followUser={followUser}
              recenterNonce={recenterNonce}
            />
          </APIProvider>
        );

        const renderOverviewStage = () => (
          <ZoomedOutCampusOverview
            locations={filteredLocations}
            categoryMap={categoryMap}
            delegatePos={delegatePosition}
            delegateSource={delegatePosition.source}
            userHeadingDeg={userHeadingDeg}
            activeTarget={activeTarget}
            inAppRoute={inAppRoute}
            pickedCoords={pickedCoords}
            projectToOverview={projectToOverview}
            unprojectFromOverview={unprojectFromOverview}
            onSelectLocation={handleSelectLocation}
            pickerMode={pickerMode}
            onPickCoords={onPickCoords}
            showBlockIds={showBlockIds}
            surveyWaypoints={surveyWaypoints}
            surveyPins={surveyPins}
            activeIndoorBuildingId={activeIndoorBuildingId}
            activeIndoorFloor={activeIndoorFloor}
            hybridIndoorRoute={hybridIndoorRoute}
            onSelectBuildingTag={handleInspectBuildingTag}
            boundsRef={bounds}
            zoomLevel={zoomLevel}
            recenterNonce={recenterNonce}
          />
        );

        const is2DOverview = viewMode === 'zoomed_overview' || (pickerMode && !allow3DPicker);
        if (googleMapsConfigured && activeIndoorFloor === null) {
          return renderGoogleStage(is2DOverview);
        }
        if (!webglFailed) {
          return (
            <MapLibre3DStage
              locations={filteredLocations}
              categoryMap={categoryMap}
              delegatePos={delegatePosition}
              delegateSource={delegatePosition.source}
              delegateSpeedMps={delegatePosition.speedMps ?? null}
              userHeadingDeg={userHeadingDeg}
              avatarVariant={avatarVariant}
              activeTarget={activeTarget}
              inAppRoute={inAppRoute}
              tilt67={is2DOverview ? false : tilt67}
              overview2dMode={is2DOverview}
              headingDeg={is2DOverview ? 0 : effectiveHeading}
              zoomLevel={zoomLevel}
              zoomCommandNonce={zoomCommandNonce}
              recenterNonce={recenterNonce}
              followUser={followUser}
              onUserPanMap={() => setFollowUser(false)}
              pickerMode={pickerMode}
              pickedCoords={pickedCoords}
              onPickCoords={onPickCoords}
              showBlockIds={showBlockIds}
              surveyWaypoints={surveyWaypoints}
              surveyPins={surveyPins}
              activeIndoorBuildingId={activeIndoorBuildingId}
              activeIndoorFloor={activeIndoorFloor}
              hybridIndoorRoute={hybridIndoorRoute}
              focusSkillCenterNonce={focusSkillCenterNonce}
              inspectedIndoorRoomId={inspectedIndoorPoi?.id ?? null}
              onSelectIndoorRoom={handleInspectIndoorPoi}
              onInspectSkillCenter={handleInspectSkillCenter}
              onSelectBuildingTag={handleInspectBuildingTag}
              onSelectLocation={handleSelectLocation}
              onWebGlError={handleWebGlError}
            />
          );
        }

        return renderOverviewStage();
      })()}

      {studioOverlayContent}

      {/* Interactive Building Action Card (Tag Click -> Directions / Floor Plan) */}
      {selectedBuildingTag && !pickerMode && (
        <div
          data-testid="building-nav-card"
          style={{
            position: 'absolute',
            left: '0.65rem',
            bottom: '4.35rem',
            zIndex: 29,
            width: 'min(320px, calc(100vw - 4.4rem))',
            background: 'rgba(22, 22, 21, 0.96)',
            border: '1px solid var(--border-subtle)',
            borderLeft: '3px solid var(--accent-crimson)',
            borderRadius: '6px',
            padding: '0.62rem 0.72rem',
            boxShadow: '0 8px 22px rgba(0, 0, 0, 0.72)',
            display: 'grid',
            gap: '0.42rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.45rem' }}>
            <div style={{ minWidth: 0 }}>
              <strong style={{ fontSize: '0.86rem', color: '#f6f2e9', display: 'block' }}>
                {selectedBuildingTag.name}
              </strong>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                {selectedBuildingTag.subtitle}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '0.14rem 0.34rem', flexShrink: 0 }}
              onClick={() => setSelectedBuildingTag(null)}
              aria-label="Close building details"
              data-testid="close-building-card-btn"
            >
              <X size={13} />
            </button>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '0.28rem 0.65rem', fontSize: '0.74rem' }}
              onClick={() => handleNavigateToBuilding(selectedBuildingTag)}
              data-testid="building-directions-btn"
            >
              <Navigation2 size={13} /> Directions
            </button>
            {selectedBuildingTag.indoorBuildingId && (
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0.28rem 0.58rem', fontSize: '0.73rem' }}
                onClick={() => {
                  const id = selectedBuildingTag.indoorBuildingId!;
                  setSelectedBuildingTag(null);
                  handleInspectSkillCenter(id);
                }}
                data-testid="building-floorplan-btn"
              >
                <Building2 size={13} /> Floor Plan
              </button>
            )}
          </div>
        </div>
      )}

      {/* Interactive Room / Lift / Stair Inspector Card (Browse Only — No Indoor Directions) */}
      {inspectedIndoorPoi && activeIndoorFloor !== null && !pickerMode && (
        <div
          data-testid="indoor-room-inspector"
          style={{
            position: 'absolute',
            left: '0.65rem',
            bottom: '4.35rem',
            zIndex: 25,
            width: 'min(336px, calc(100vw - 4.4rem))',
            background: 'rgba(22, 22, 21, 0.96)',
            border: '1px solid var(--border-subtle)',
            borderLeft: '3px solid var(--accent-crimson)',
            borderRadius: '6px',
            padding: '0.58rem 0.68rem',
            boxShadow: '0 8px 22px rgba(0, 0, 0, 0.72)',
            display: 'grid',
            gap: '0.36rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.4rem' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '0.82rem', color: '#f6f2e9' }}>{inspectedIndoorPoi.name}</strong>
                <span className="badge badge-crimson" style={{ fontSize: '0.64rem', padding: '0.06rem 0.34rem' }}>
                  {inspectedIndoorPoi.floor === 0 ? 'G' : `${inspectedIndoorPoi.floor}F`}
                </span>
              </div>
              <div style={{ fontSize: '0.7rem', color: '#e5c085', marginTop: '0.16rem', lineHeight: 1.35 }}>
                {inspectedIndoorPoi.signageCue}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '0.14rem 0.34rem', flexShrink: 0 }}
              onClick={() => setInspectedIndoorPoi(null)}
              aria-label="Close room details"
              data-testid="close-indoor-inspector-btn"
            >
              <X size={13} />
            </button>
          </div>

          {inspectedIndoorPoi.connectedFloors && inspectedIndoorPoi.connectedFloors.length > 0 && (
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
              {inspectedIndoorPoi.connectedFloors.map((targetFl) => {
                const flLabel = targetFl === 0 ? 'G' : `${targetFl}F`;
                const isCurrent = activeIndoorFloor === targetFl;
                return (
                  <button
                    key={targetFl}
                    type="button"
                    disabled={isCurrent}
                    className={`btn ${isCurrent ? 'btn-ghost' : 'btn-primary'}`}
                    style={{
                      padding: '0.22rem 0.5rem',
                      fontSize: '0.71rem',
                      opacity: isCurrent ? 0.55 : 1,
                    }}
                    onClick={() => {
                      setActiveIndoorFloor(targetFl);
                      const matched = ALL_INDOOR_ROOM_POIS.find(
                        (p) =>
                          p.buildingId === inspectedIndoorPoi.buildingId &&
                          p.floor === targetFl &&
                          p.shortLabel === inspectedIndoorPoi.shortLabel
                      );
                      if (matched) setInspectedIndoorPoi(matched);
                    }}
                    data-testid={`inspector-jump-floor-${targetFl}`}
                  >
                    {isCurrent ? `On ${flLabel}` : `Take to ${flLabel}`}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {!googleMapsConfigured && (
        <div
          style={{
            position: 'absolute',
            left: '0.5rem',
            bottom: pickerMode ? '3.6rem' : '4.7rem',
            zIndex: 14,
            fontSize: '0.62rem',
            color: 'var(--text-muted)',
            background: 'rgba(18, 18, 17, 0.72)',
            padding: '0.1rem 0.35rem',
            borderRadius: '3px',
            pointerEvents: 'none',
          }}
        >
          © OpenStreetMap • Overture Maps
        </div>
      )}

      {/* Nearby Campus Buildings Drawer (Clean Minimal Divider List) */}
      {radarOpen && !pickerMode && (
        <div className="pogo-radar-drawer" data-testid="pogo-radar-drawer">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '0.4rem', borderBottom: '1px solid rgba(255,255,255,0.08)', marginBottom: '0.1rem' }}>
            <strong style={{ fontSize: '0.8rem', letterSpacing: '0.02em', color: '#f4eee0' }}>Campus Buildings</strong>
            <button type="button" className="btn btn-ghost" style={{ padding: '0.15rem 0.3rem' }} onClick={() => setRadarOpen(false)} aria-label="Close buildings list">
              <X size={14} />
            </button>
          </div>
          <div className="pogo-radar-list">
            {KMC_DROPDOWN_BUILDINGS.map((b) => {
              const isSelected = activeTarget?.id === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  className={`pogo-radar-row ${isSelected ? 'active' : ''}`}
                  data-testid={`radar-building-${b.slug}`}
                  onClick={() => handleNavigateToBuilding(b)}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: 'var(--accent-crimson)',
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {b.name}
                    </span>
                  </span>
                  <Navigation2
                    size={13}
                    fill="var(--accent-crimson)"
                    style={{
                      color: 'var(--accent-crimson)',
                      transform: 'rotate(45deg)',
                      flexShrink: 0,
                    }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Google Maps-Style Route Sheet (Peek / Expanded; separate Collapse vs End) */}
      {activeTarget && nextStep && !pickerMode && directionsState !== 'minimized' && !radarOpen && (
        <div
          className={`pogo-route-sheet ${directionsState}`}
          data-testid="route-directions-sheet"
        >
          <button
            type="button"
            className="pogo-sheet-handle"
            onClick={() =>
              setDirectionsState((prev) => (prev === 'expanded' ? 'peek' : 'expanded'))
            }
            aria-label={directionsState === 'expanded' ? 'Collapse steps' : 'Expand steps'}
          />
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.42rem', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '0.96rem', color: isArrived ? '#4ade80' : '#f6f2e9' }}>
                  {isArrived ? 'Arrived' : `${navMetrics?.walkMinutes ?? 1} min`}
                </strong>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                  {navMetrics?.distanceLabel}
                </span>
              </div>
              <div
                style={{
                  fontSize: '0.71rem',
                  color: 'var(--text-muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {activeTarget.name}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexShrink: 0 }}>
              {activeSteps.length > 0 && (
                <button
                  type="button"
                  className={`btn ${directionsState === 'expanded' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ padding: '0.26rem 0.56rem', fontSize: '0.72rem' }}
                  onClick={() =>
                    setDirectionsState((prev) => (prev === 'expanded' ? 'peek' : 'expanded'))
                  }
                  data-testid="toggle-directions-steps-btn"
                >
                  {directionsState === 'expanded' ? (
                    <>
                      Hide <ChevronDown size={13} />
                    </>
                  ) : (
                    <>
                      Steps <ChevronUp size={13} />
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0.26rem 0.52rem', fontSize: '0.72rem', color: '#f3a19b' }}
                onClick={() => {
                  setTargetId(null);
                  setDirectionsState('peek');
                }}
                title="End navigation"
                data-testid="end-route-btn"
              >
                End
              </button>
            </div>
          </div>

          {directionsState === 'expanded' && activeSteps.length > 0 && (
            <ol className="pogo-steps-timeline" data-testid="building-directions-steps">
              {activeSteps.map((st, idx) => (
                <li key={`dir-${idx}`} className={idx === 0 ? 'current-step' : undefined}>
                  <span className="pogo-step-dot">{idx + 1}</span>
                  <span>{st.instruction}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem', whiteSpace: 'nowrap' }}>
                    {formatDistance(st.distanceMeters)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {/* Bottom Page-4 Style Pokemon GO HUD */}
      {!pickerMode && (
        <div
          className="pogo-hud-bottom"
          style={
            activeTarget && nextStep && directionsState !== 'minimized' && !radarOpen
              ? { display: 'none' }
              : undefined
          }
        >
          <div className="pogo-avatar-pill">
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: '50%',
                background: 'var(--accent-crimson)',
                color: '#f6f2e9',
                fontWeight: 800,
                fontSize: '0.78rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {delegateLabel.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, lineHeight: 1.1 }}>
                {delegateLabel.split(' ').slice(0, 2).join(' ')}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{delegatePoints} XP</div>
            </div>
          </div>

          <button
            type="button"
            className="pogo-target-pill"
            onClick={() => {
              if (activeTarget && directionsState === 'minimized') {
                setDirectionsState('peek');
              } else {
                setRadarOpen((v) => !v);
              }
            }}
            data-testid="pogo-radar-trigger-btn"
          >
            <MapPin size={14} color="var(--accent-crimson)" />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {activeTarget
                ? `${navMetrics?.walkMinutes} min • ${navMetrics?.distanceLabel}`
                : `${KMC_DROPDOWN_BUILDINGS.length} Buildings`}
            </span>
            {activeTarget && directionsState === 'minimized' && <ChevronUp size={13} />}
          </button>
        </div>
      )}
    </div>
  );
}
