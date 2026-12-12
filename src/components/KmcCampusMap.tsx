import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as MapLibreMap,
  Marker as MapLibreMarker,
  setWorkerUrl,
  type GeoJSONSource,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

setWorkerUrl(maplibreWorkerUrl);
import { APIProvider, Map as GoogleMap, Marker, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { Maximize2, Minimize2, ArrowLeft, Compass, Crosshair, Filter, Flame, Footprints, Layers, MapPin, Minus, Navigation2, Plus, RefreshCw, Rotate3d, X } from 'lucide-react';
import type { MapCategory, MapLocation } from '../types/domain';
import {
  MAX_VALID_CAMPUS_GPS_ACCURACY_M,
  formatCardinalHeading,
  formatDistance,
  isInsideKmcCampus,
  useCampusNavigation,
  type RawGpsSample,
} from '../hooks/useCampusNavigation';
import type { InAppRouteResult } from '../utils/campusRouter';
import {
  KMC_CAMPUS_BUILDINGS_GEOJSON,
  KMC_CAMPUS_ROADS_GEOJSON,
  KMC_CAMPUS_TURF_GEOJSON,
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

const DEFAULT_INDOOR_ANCHOR_SPOTS = [
  { lat: 17.99876, lng: 79.58955, label: 'KMC Main Gate' },
  { lat: 18.00095, lng: 79.59088, label: 'Academic Block' },
  { lat: 18.00222, lng: 79.59153, label: 'Kakatiya Auditorium' },
  { lat: 18.00228, lng: 79.59122, label: 'KMC Skill Center' },
  { lat: 18.00038, lng: 79.59028, label: 'Central Library' },
] as const;

function createHeadingArrowSvg(colorHex: string): string {
  const gradId = colorHex === '#d83a2f' ? 'kmcConeRed' : 'kmcConeAmber';
  return `<svg width="92" height="92" viewBox="0 0 92 92" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;pointer-events:none;">
    <defs>
      <radialGradient id="${gradId}" cx="46" cy="46" r="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${colorHex}" stop-opacity="0.52" />
        <stop offset="68%" stop-color="${colorHex}" stop-opacity="0.22" />
        <stop offset="100%" stop-color="${colorHex}" stop-opacity="0" />
      </radialGradient>
    </defs>
    <path d="M46 46 L24 9 A42 42 0 0 1 68 9 Z" fill="url(#${gradId})" />
    <path d="M46 17 L39.5 29.5 L46 26.8 L52.5 29.5 Z" fill="#f6f2e9" stroke="#161615" stroke-width="1.3" stroke-linejoin="round" />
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
function MapLibre3DStage({
  locations,
  categoryMap,
  delegatePos,
  delegateSource,
  userHeadingDeg,
  activeTarget,
  inAppRoute,
  tilt67,
  headingDeg,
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
  onSelectLocation,
  onWebGlError,
}: {
  locations: MapLocation[];
  categoryMap: Map<string, MapCategory>;
  delegatePos: { lat: number; lng: number };
  delegateSource: string;
  userHeadingDeg?: number | null;
  activeTarget: MapLocation | null;
  inAppRoute: InAppRouteResult | null;
  tilt67: boolean;
  headingDeg: number;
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
  onSelectLocation: (loc: MapLocation) => void;
  onWebGlError: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const avatarMarkerRef = useRef<MapLibreMarker | null>(null);
  const headingMarkerRef = useRef<MapLibreMarker | null>(null);
  const pickHandlerRef = useRef(onPickCoords);
  pickHandlerRef.current = onPickCoords;
  const onWebGlErrorRef = useRef(onWebGlError);
  onWebGlErrorRef.current = onWebGlError;
  const onSelectLocationRef = useRef(onSelectLocation);
  onSelectLocationRef.current = onSelectLocation;
  const onUserPanMapRef = useRef(onUserPanMap);
  onUserPanMapRef.current = onUserPanMap;
  const pickerModeRef = useRef(pickerMode);
  pickerModeRef.current = pickerMode;
  const lastRecenterNonceRef = useRef(recenterNonce);
  const lastTargetIdRef = useRef(activeTarget?.id ?? null);
  const lastZoomNonceRef = useRef(zoomCommandNonce);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: el,
        center: [delegatePos.lng, delegatePos.lat],
        zoom: zoomLevel,
        minZoom: 15.8,
        maxZoom: 20.5,
        maxBounds: [
          [79.5855, 17.9955],
          [79.5960, 18.0055],
        ],
        pitch: tilt67 ? 65 : 0,
        bearing: headingDeg,
        attributionControl: false,
        style: {
          version: 8,
          sources: {
            'kmc-turf': { type: 'geojson', data: KMC_CAMPUS_TURF_GEOJSON },
            'kmc-roads': { type: 'geojson', data: KMC_CAMPUS_ROADS_GEOJSON },
            'kmc-buildings': { type: 'geojson', data: KMC_CAMPUS_BUILDINGS_GEOJSON },
            'kmc-route': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            'kmc-survey-trail': {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
          },
          layers: [
            {
              id: 'bg',
              type: 'background',
              paint: { 'background-color': '#131312' },
            },
            {
              id: 'turf-fill',
              type: 'fill',
              source: 'kmc-turf',
              paint: { 'fill-color': '#181e19', 'fill-opacity': 0.9 },
            },
            {
              id: 'roads-casing',
              type: 'line',
              source: 'kmc-roads',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: { 'line-color': '#2c2b28', 'line-width': 18 },
            },
            {
              id: 'roads-core',
              type: 'line',
              source: 'kmc-roads',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: { 'line-color': '#42403a', 'line-width': 11 },
            },
            {
              id: 'roads-centerline',
              type: 'line',
              source: 'kmc-roads',
              paint: {
                'line-color': '#747168',
                'line-width': 1.5,
                'line-dasharray': [2, 2],
              },
            },
            {
              id: 'buildings-3d',
              type: 'fill-extrusion',
              source: 'kmc-buildings',
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-base': 0,
                'fill-extrusion-opacity': 0.92,
              },
            },
            {
              id: 'route-glow',
              type: 'line',
              source: 'kmc-route',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': '#d83a2f',
                'line-width': 9,
                'line-opacity': 0.88,
              },
            },
            {
              id: 'route-core',
              type: 'line',
              source: 'kmc-route',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': '#d3ccbb',
                'line-width': 3,
                'line-dasharray': [1.5, 1.5],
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

    map.on('click', (ev) => {
      if (pickerModeRef.current && pickHandlerRef.current) {
        pickHandlerRef.current(ev.lngLat.lat, ev.lngLat.lng);
      }
    });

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

    mapRef.current = map;

    return () => {
      resizeObs?.disconnect();
      headingMarkerRef.current?.remove();
      headingMarkerRef.current = null;
      avatarMarkerRef.current?.remove();
      avatarMarkerRef.current = null;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Sync camera tilt, bearing & explicit zoom buttons WITHOUT overriding user's manual pan or pinch zoom
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const zoomChanged = zoomCommandNonce !== lastZoomNonceRef.current;
    lastZoomNonceRef.current = zoomCommandNonce;
    map.easeTo({
      pitch: tilt67 ? 65 : 0,
      bearing: headingDeg,
      ...(zoomChanged ? { zoom: zoomLevel } : {}),
      duration: 320,
    });
  }, [tilt67, headingDeg, zoomLevel, zoomCommandNonce]);

  // Recenter when Recenter is tapped, target changes, first live lock arrives, or Follow-Me moves with live GPS
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const targetChanged = (activeTarget?.id ?? null) !== lastTargetIdRef.current;
    const recenterTriggered = recenterNonce !== lastRecenterNonceRef.current;
    const movedWhileFollowing = followUser && delegateSource === 'gps_on_campus';
    if (!targetChanged && !recenterTriggered && !movedWhileFollowing) return;
    lastTargetIdRef.current = activeTarget?.id ?? null;
    lastRecenterNonceRef.current = recenterNonce;
    map.easeTo({
      center: [delegatePos.lng, delegatePos.lat],
      duration: targetChanged || recenterTriggered ? 420 : 280,
    });
  }, [recenterNonce, activeTarget?.id, delegatePos.lat, delegatePos.lng, delegateSource, followUser]);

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
    if (map.isStyleLoaded()) updateRoute();
    else map.once('load', updateRoute);
  }, [inAppRoute, surveyWaypoints]);

  // Incremental 60fps Update for Live Delegate Avatar Marker & Ground-Aligned Turn Arrow
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const isLiveBody =
      delegateSource === 'gps_on_campus' ||
      delegateSource === 'simulated_walk' ||
      delegateSource === 'manual_anchor';
    const dotColor = isLiveBody ? '#d83a2f' : '#c78b32';

    if (typeof userHeadingDeg === 'number' && Number.isFinite(userHeadingDeg)) {
      const roundedHeading = Math.round(userHeadingDeg);
      if (!headingMarkerRef.current) {
        const coneEl = document.createElement('div');
        coneEl.setAttribute('data-testid', 'avatar-heading-cone');
        coneEl.setAttribute('data-heading', String(roundedHeading));
        coneEl.style.width = '92px';
        coneEl.style.height = '92px';
        coneEl.style.pointerEvents = 'none';
        coneEl.innerHTML = createHeadingArrowSvg(dotColor);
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
        coneEl.setAttribute('data-heading', String(roundedHeading));
        if (coneEl.dataset.color !== dotColor) {
          coneEl.dataset.color = dotColor;
          coneEl.innerHTML = createHeadingArrowSvg(dotColor);
        }
        headingMarkerRef.current
          .setLngLat([delegatePos.lng, delegatePos.lat])
          .setRotation(roundedHeading);
      }
    } else if (headingMarkerRef.current) {
      headingMarkerRef.current.remove();
      headingMarkerRef.current = null;
    }

    if (!avatarMarkerRef.current) {
      const avatarEl = document.createElement('div');
      avatarEl.style.width = '46px';
      avatarEl.style.height = '46px';
      avatarEl.style.pointerEvents = 'none';
      avatarEl.innerHTML = `
        <div class="delegate-gps-pulse" style="width:46px;height:46px;left:50%;top:50%;border-color:${dotColor};"></div>
        <div data-testid="delegate-avatar-core" style="position:absolute;left:50%;top:50%;width:16px;height:16px;border-radius:50%;background:${dotColor};border:3px solid #d3ccbb;box-shadow:0 0 12px rgba(216,58,47,0.9);transform:translate(-50%,-50%);"></div>
      `;
      avatarMarkerRef.current = new MapLibreMarker({ element: avatarEl, anchor: 'center' })
        .setLngLat([delegatePos.lng, delegatePos.lat])
        .addTo(map);
    } else {
      avatarMarkerRef.current.setLngLat([delegatePos.lng, delegatePos.lat]);
      const el = avatarMarkerRef.current.getElement();
      const pulse = el.querySelector('.delegate-gps-pulse') as HTMLElement | null;
      const core = el.querySelector('[data-testid="delegate-avatar-core"]') as HTMLElement | null;
      if (pulse) pulse.style.borderColor = dotColor;
      if (core) core.style.background = dotColor;
    }
  }, [delegatePos.lat, delegatePos.lng, delegateSource, userHeadingDeg]);

  // Sync Campus Beacons, Block IDs & Survey Overlays
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (pickerMode && pickedCoords) {
      const pickEl = document.createElement('div');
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

    // Campus PokéStop / Gym Beacons (centered dot at ground coordinate + tower rising up)
    for (const loc of locations) {
      const isTarget = activeTarget?.id === loc.id;
      const cat = categoryMap.get(loc.category_id);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'pogo-beacon';
      el.setAttribute('data-testid', `pogo-beacon-${loc.id}`);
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
  ]);

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%' }}
      data-testid="pogo-webgl-stage"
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
  boundsRef,
  zoomLevel,
  recenterNonce,
}: {
  locations: MapLocation[];
  categoryMap: Map<string, MapCategory>;
  delegatePos: { lat: number; lng: number };
  delegateSource: string;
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
              fill={isMain ? '#252523' : '#232220'}
              stroke={isMain ? '#d3ccbb' : '#747168'}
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
              stroke="#2f2e2b"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}

        {KMC_CAMPUS_BUILDINGS_GEOJSON.features
          .filter((f) =>
            [
              'Kakatiya Medical College Main Bldg',
              'KMC Skill Center',
              'Ladies Hostel',
              'Alumni Building',
            ].includes(f.properties.name)
          )
          .map((feat, idx) => {
            const outer = feat.geometry.coordinates[0] ?? [];
            const avgLat = outer.reduce((s, c) => s + c[1], 0) / Math.max(1, outer.length);
            const avgLng = outer.reduce((s, c) => s + c[0], 0) / Math.max(1, outer.length);
            const center = projectToOverview(avgLat, avgLng);
            const shortName =
              feat.properties.name === 'Kakatiya Medical College Main Bldg'
                ? 'KMC Main Bldg'
                : feat.properties.name === 'KMC Skill Center'
                ? 'Skill Center'
                : feat.properties.name;
            return (
              <text
                key={`lbl-${idx}`}
                x={center.xPct}
                y={center.yPct}
                textAnchor="middle"
                fill="#d3ccbb"
                fontSize="2.1"
                fontWeight="bold"
              >
                {shortName}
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
      </svg>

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
              width: 78,
              height: 78,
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

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [filterOpen, setFilterOpen] = useState<boolean>(false);
  const [radarOpen, setRadarOpen] = useState<boolean>(false);
  const [tilt67, setTilt67] = useState<boolean>(!pickerMode || allow3DPicker);
  const [zoomLevel, setZoomLevel] = useState<number>(pickerMode ? 17.5 : 18.8);
  const [zoomCommandNonce, setZoomCommandNonce] = useState<number>(0);
  const [recenterNonce, setRecenterNonce] = useState<number>(0);
  const [followUser, setFollowUser] = useState<boolean>(true);
  const [gpsPromptDismissed, setGpsPromptDismissed] = useState<boolean>(false);
  const [showPermissionSteps, setShowPermissionSteps] = useState<boolean>(false);
  const [manualAnchorOpen, setManualAnchorOpen] = useState<boolean>(false);
  const [manualHeading, setManualHeading] = useState<number | null>(null);
  const [webglFailed, setWebglFailed] = useState<boolean>(false);
  const [googleSteps, setGoogleSteps] = useState<Array<{ instruction: string; distanceMeters: number }> | null>(null);
  const hasAutoCenteredRef = useRef<boolean>(false);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filteredLocations = useMemo(() => {
    if (hideLocations) return [];
    if (selectedCategory === 'all') return locations;
    if (selectedCategory === 'hotspots') return locations.filter((l) => l.is_hotspot);
    return locations.filter((l) => l.category_id === selectedCategory);
  }, [locations, selectedCategory, hideLocations]);

  const {
    viewMode,
    setViewMode,
    activeTarget,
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
    navMetrics,
    stepWalkAlongRoute,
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
    if (
      (delegatePosition.source === 'gps_on_campus' || delegatePosition.source === 'manual_anchor') &&
      !hasAutoCenteredRef.current
    ) {
      hasAutoCenteredRef.current = true;
      setRecenterNonce((n) => n + 1);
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

  const effectiveHeading =
    manualHeading !== null
      ? manualHeading
      : viewMode === 'pokemon_nav' && navMetrics
      ? Math.round(navMetrics.bearingDeg)
      : 0;

  const activeSteps = googleSteps && googleSteps.length > 0 ? googleSteps : inAppRoute?.steps ?? [];
  const nextStep = activeSteps[0] ?? null;

  const handleSelectLocation = useCallback(
    (loc: MapLocation) => {
      setTargetId(loc.id);
      setRadarOpen(false);
      setManualHeading(null);
    },
    [setTargetId]
  );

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
                style={{ padding: '0.3rem 0.56rem', fontSize: '0.73rem' }}
                onClick={() => {
                  setViewMode('pokemon_nav');
                  setTilt67(true);
                }}
                aria-label="3D Nav"
                title="3D Nav"
                data-testid="map-mode-pogo-btn"
              >
                <Compass size={15} />
              </button>
              <button
                type="button"
                className={`btn ${viewMode === 'zoomed_overview' ? 'btn-primary' : 'btn-ghost'}`}
                style={{ padding: '0.3rem 0.56rem', fontSize: '0.73rem' }}
                onClick={() => {
                  setViewMode('zoomed_overview');
                  setTilt67(false);
                }}
                aria-label="Overview"
                title="Overview"
                data-testid="map-mode-overview-btn"
              >
                <Layers size={15} />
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

          {!pickerMode && (
            <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
              <select
                className="select"
                style={{ width: 'auto', maxWidth: 165, padding: '0.25rem 0.45rem', fontSize: '0.74rem' }}
                value={activeTarget?.id ?? ''}
                onChange={(e) => {
                  const nextId = e.target.value || null;
                  setTargetId(nextId);
                  setManualHeading(null);
                }}
                data-testid="map-nav-target-select"
              >
                <option value="">{locations.length === 0 ? 'No venues added yet' : 'Navigate to...'}</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.is_hotspot ? '★ ' : ''}
                    {loc.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className={`btn ${filterOpen ? 'btn-primary' : 'btn-ghost'}`}
                style={{ padding: '0.28rem 0.5rem', fontSize: '0.74rem' }}
                onClick={() => setFilterOpen((v) => !v)}
                title="Filter categories"
              >
                <Filter size={13} />
              </button>
            </div>
          )}
        </div>

        {studioHeaderActions}

        {/* Clean Popover Category Filter (zero horizontal scrollbar) */}
        {filterOpen && (
          <div
            className="card"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.35rem',
              padding: '0.5rem',
              background: 'var(--bg-panel)',
            }}
          >
            <button
              type="button"
              className={`btn ${selectedCategory === 'all' ? 'btn-primary' : ''}`}
              style={{ padding: '0.24rem 0.55rem', fontSize: '0.72rem' }}
              onClick={() => { setSelectedCategory('all'); setFilterOpen(false); }}
            >
              All ({locations.length})
            </button>
            <button
              type="button"
              className={`btn ${selectedCategory === 'hotspots' ? 'btn-primary' : ''}`}
              style={{ padding: '0.24rem 0.55rem', fontSize: '0.72rem' }}
              onClick={() => { setSelectedCategory('hotspots'); setFilterOpen(false); }}
            >
              <Flame size={12} /> Hotspots
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`btn ${selectedCategory === cat.id ? 'btn-primary' : ''}`}
                style={{ padding: '0.24rem 0.55rem', fontSize: '0.72rem' }}
                onClick={() => { setSelectedCategory(cat.id); setFilterOpen(false); }}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}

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
        {!pickerMode && (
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
                    delegatePosition.source === 'gps_coarse_approximate') && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '0.12rem 0.48rem', fontSize: '0.68rem' }}
                      onClick={() =>
                        window.open(
                          'https://www.google.com/maps/dir/?api=1&destination=17.99876,79.58955',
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
                      requestCompassPermission();
                      refreshGps();
                    }}
                    data-testid="retry-gps-btn"
                  >
                    {delegatePosition.source === 'manual_anchor' ? 'Use Live GPS' : 'Retry GPS'}
                  </button>
                </div>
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

        {/* Live In-App Turn-by-Turn Navigation Banner (NO external links) */}
        {activeTarget && nextStep && !pickerMode && (
          <div className="pogo-turn-banner" data-testid="inapp-turn-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
              <Navigation2 size={18} color={isArrived ? '#3f9164' : 'var(--accent-crimson)'} style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '0.84rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span>{isArrived ? `Arrived at ${activeTarget.name}!` : nextStep.instruction}</span>
                  {gpsQuality === 'weak' && (
                    <span className="pill" style={{ fontSize: '0.62rem', padding: '0.08rem 0.35rem', borderColor: '#f59e0b', color: '#f59e0b' }} data-testid="weak-gps-badge">
                      Weak GPS
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                  {isArrived
                    ? `Within ${navMetrics?.distanceLabel} of destination`
                    : `Step: ${formatDistance(nextStep.distanceMeters)} • Total: ${navMetrics?.distanceLabel} (~${navMetrics?.walkMinutes} min walk)`}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
              <button
                type="button"
                className="btn"
                style={{ padding: '0.24rem 0.5rem', fontSize: '0.72rem' }}
                onClick={stepWalkAlongRoute}
                title="Simulate walking along path"
                data-testid="simulate-walk-step-btn"
              >
                <Footprints size={12} /> Step
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0.24rem 0.4rem' }}
                onClick={() => setTargetId(null)}
                title="End navigation"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right Vertical HUD Rail */}
      <div className={`pogo-hud-rail ${hasBottomSheet ? 'sheet-open' : ''}`}>
        <button
          type="button"
          className={`pogo-rail-btn ${followUser && delegatePosition.source === 'gps_on_campus' ? 'active' : ''}`}
          title={followUser ? 'Following Live GPS (Tap to Recenter)' : 'Recenter & Follow GPS'}
          onClick={() => {
            requestCompassPermission();
            setFollowUser(true);
            refreshGps();
            setManualHeading(null);
            setRecenterNonce((n) => n + 1);
          }}
          data-testid="map-recenter-btn"
        >
          <Crosshair size={16} />
        </button>
        {viewMode === 'pokemon_nav' && (
          <>
            <button
              type="button"
              className={`pogo-rail-btn ${tilt67 ? 'active' : ''}`}
              title="Toggle 65°/67.5° 3D Tilt"
              onClick={() => setTilt67((v) => !v)}
              data-testid="map-tilt-btn"
            >
              <Rotate3d size={16} />
            </button>
            <button
              type="button"
              className="pogo-rail-btn"
              title="Rotate Camera Compass"
              onClick={() => setManualHeading(((manualHeading ?? effectiveHeading) + 45) % 360)}
            >
              <Compass size={16} />
            </button>
          </>
        )}
        <button
          type="button"
          className="pogo-rail-btn"
          title="Zoom In"
          onClick={() => {
            setZoomLevel((z) => Math.min(20.5, z + 0.6));
            setZoomCommandNonce((n) => n + 1);
          }}
          data-testid="map-zoom-in-btn"
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          className="pogo-rail-btn"
          title="Zoom Out"
          onClick={() => {
            setZoomLevel((z) => Math.max(15.5, z - 0.6));
            setZoomCommandNonce((n) => n + 1);
          }}
          data-testid="map-zoom-out-btn"
        >
          <Minus size={15} />
        </button>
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
            boundsRef={bounds}
            zoomLevel={zoomLevel}
            recenterNonce={recenterNonce}
          />
        );

        if (viewMode === 'pokemon_nav' && (!pickerMode || allow3DPicker)) {
          if (googleMapsConfigured) return renderGoogleStage(false);
          if (!webglFailed) {
            return (
              <MapLibre3DStage
                locations={filteredLocations}
                categoryMap={categoryMap}
                delegatePos={delegatePosition}
                delegateSource={delegatePosition.source}
                userHeadingDeg={userHeadingDeg}
                activeTarget={activeTarget}
                inAppRoute={inAppRoute}
                tilt67={tilt67}
                headingDeg={effectiveHeading}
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
                onSelectLocation={handleSelectLocation}
                onWebGlError={handleWebGlError}
              />
            );
          }
          return renderOverviewStage();
        }

        if (googleMapsConfigured && pickerMode) {
          return renderGoogleStage(true);
        }

        return renderOverviewStage();
      })()}

      {studioOverlayContent}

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

      {/* Nearby Venues & Hotspots Radar Drawer (Center Pokéball Orb) */}
      {radarOpen && !pickerMode && (
        <div className="pogo-radar-drawer" data-testid="pogo-radar-drawer">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <strong>Nearby KMC Venues &amp; Hotspots</strong>
            <button type="button" className="btn btn-ghost" style={{ padding: '0.15rem 0.4rem' }} onClick={() => setRadarOpen(false)}>
              <X size={14} />
            </button>
          </div>
          <div style={{ display: 'grid', gap: '0.45rem' }}>
            {filteredLocations.map((loc) => (
              <button
                key={loc.id}
                type="button"
                className="card"
                style={{
                  padding: '0.55rem 0.7rem',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderLeft: activeTarget?.id === loc.id ? '3px solid var(--accent-crimson)' : undefined,
                }}
                onClick={() => handleSelectLocation(loc)}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                    {loc.is_hotspot ? '★ ' : ''}
                    {loc.name}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {categoryMap.get(loc.category_id)?.label} {loc.schedule_info ? `• ${loc.schedule_info}` : ''}
                  </div>
                </div>
                <span className="badge badge-crimson">Route</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Page-4 Style Pokemon GO HUD */}
      {!pickerMode && (
        <div className="pogo-hud-bottom">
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
            onClick={() => setRadarOpen((v) => !v)}
            data-testid="pogo-radar-trigger-btn"
          >
            <MapPin size={14} color="var(--accent-crimson)" />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {activeTarget
                ? `${navMetrics?.distanceLabel} (${navMetrics?.walkMinutes}m)`
                : `${filteredLocations.length} Nearby`}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
