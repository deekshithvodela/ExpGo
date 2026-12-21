import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Database,
  Download,
  Eye,
  Hash,
  ImagePlus,
  List,
  Loader2,
  MapPin,
  Navigation,
  Play,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { HdCameraModal } from '../../components/HdCameraModal';
import { KmcCampusMap } from '../../components/KmcCampusMap';
import { MAX_VALID_CAMPUS_GPS_ACCURACY_M, haversineMeters, type RawGpsSample } from '../../hooks/useCampusNavigation';
import { SANDBOX_SAMPLE_LOCATIONS } from '../../services/sandboxStore';
import { getSupabaseClient, isSandboxMode } from '../../services/supabaseClient';
import { createSurveyBundleZipBlob } from '../../services/surveyBundle';
import {
  clearAllSurveyStorage,
  deleteMediaRecord,
  getMediaRecord,
  loadSurveyDraftAsync,
  loadSurveyDraftSync,
  saveMediaFile,
  saveSurveyDraft,
  type PersistedSurveyPin,
  type RecordedBreadcrumb,
  type SurveyMediaItem,
  type SurveyTag,
} from '../../services/surveyStorage';
import type { MapCategory, MapLocation } from '../../types/domain';
import { slugify } from '../../utils/qr';

type MapToolPanel = 'add' | 'survey' | 'locations' | 'overlays' | null;

const ALLOWED_ICON_TYPES = new Set(['image/png', 'image/webp', 'image/jpeg']);

const LOCATION_TYPE_SUGGESTIONS = [
  'Academic Block',
  'Skill Center',
  'Hostel',
  'Auditorium',
  'Registration',
  'Food Counter',
  'Workshop Venue',
  'Game Stall',
  'Medical Assistance',
  'Campus Entrance',
];

function MediaThumbnail({ mediaId, alt }: { mediaId: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let revoked = false;
    let objUrl: string | null = null;
    getMediaRecord(mediaId).then((rec) => {
      if (!rec || revoked) return;
      objUrl = URL.createObjectURL(rec.blob);
      setUrl(objUrl);
    });
    return () => {
      revoked = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [mediaId]);

  if (!url) {
    return (
      <div
        style={{
          width: 40,
          height: 40,
          borderRadius: 4,
          background: 'var(--bg-inset)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '0.62rem',
          color: 'var(--text-muted)',
        }}
      >
        IMG
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={alt}
      width={40}
      height={40}
      style={{
        objectFit: 'cover',
        borderRadius: 4,
        border: '1px solid var(--border-subtle)',
      }}
    />
  );
}

interface GpsFixSample {
  lat: number;
  lng: number;
  accuracy: number;
  updatedAt: number;
  source?: 'warm_cache' | 'fresh_gps' | 'stale_cache';
}

function requestPosition(options: PositionOptions): Promise<GpsFixSample> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          updatedAt: Date.now(),
          source: 'fresh_gps',
        }),
      (err) => reject(new Error(err.message)),
      options
    );
  });
}

async function acquireGpsWithFallback(recentFix?: GpsFixSample | null): Promise<GpsFixSample> {
  const now = Date.now();
  if (recentFix && now - recentFix.updatedAt <= 15000 && recentFix.accuracy <= 85) {
    return { ...recentFix, source: 'warm_cache' };
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    if (
      recentFix &&
      now - recentFix.updatedAt <= 120000 &&
      recentFix.accuracy <= MAX_VALID_CAMPUS_GPS_ACCURACY_M
    ) {
      return { ...recentFix, source: 'stale_cache' };
    }
    throw new Error('Browser Geolocation API is unavailable.');
  }

  const validateAndReturn = (pos: GpsFixSample) => {
    if (pos.accuracy > MAX_VALID_CAMPUS_GPS_ACCURACY_M) {
      throw new Error(
        `Only Approximate GPS (±${Math.round(pos.accuracy)} m) active — enable Precise Location or tap map.`
      );
    }
    return pos;
  };

  try {
    // Race fresh GNSS against a staggered Wi-Fi/Fused fallback so indoor roofs resolve fast without blocking
    const gnssPromise = requestPosition({ enableHighAccuracy: true, timeout: 5500, maximumAge: 5000 });
    const delayedFusedPromise = new Promise<GpsFixSample>((resolve, reject) => {
      const timer = setTimeout(() => {
        requestPosition({ enableHighAccuracy: false, timeout: 4000, maximumAge: 30000 })
          .then(resolve)
          .catch(reject);
      }, 1500);
      gnssPromise
        .then(() => clearTimeout(timer))
        .catch(() => {
          // Allow staggered Fused request to execute as immediate recovery on GNSS error
        });
    });

    const winner = await Promise.any([
      gnssPromise.then(validateAndReturn),
      delayedFusedPromise.then(validateAndReturn),
    ]);
    return winner;
  } catch (aggErr) {
    if (
      recentFix &&
      Date.now() - recentFix.updatedAt <= 120000 &&
      recentFix.accuracy <= MAX_VALID_CAMPUS_GPS_ACCURACY_M
    ) {
      return { ...recentFix, source: 'stale_cache' };
    }
    if (aggErr instanceof AggregateError && aggErr.errors.length > 0) {
      const firstErr = aggErr.errors[0];
      if (firstErr instanceof Error) throw firstErr;
    }
    throw aggErr instanceof Error ? aggErr : new Error('Timeout expired');
  }
}

export function MapAdminTab({ onBackToMenu }: { onBackToMenu?: () => void } = {}) {
  const [categories, setCategories] = useState<MapCategory[]>([]);
  const [locations, setLocations] = useState<MapLocation[]>([]);
  const [activePanel, setActivePanel] = useState<MapToolPanel>(null);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth <= 820
  );
  const [fullScreenMap, setFullScreenMap] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth <= 820
  );

  // Add Location Form (Free-Text Location Type)
  const [locationTypeInput, setLocationTypeInput] = useState('Campus Landmark');
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [scheduleInfo, setScheduleInfo] = useState('');
  const [lat, setLat] = useState<string>('');
  const [lng, setLng] = useState<string>('');
  const [isHotspot, setIsHotspot] = useState(false);
  const [hotspotBadge, setHotspotBadge] = useState('');
  const [iconUrl, setIconUrl] = useState('');
  const [verifiedCoord, setVerifiedCoord] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [gpsAccNote, setGpsAccNote] = useState<string | null>(null);

  // Field Survey Recorder + IndexedDB Photo Persistence
  const [recordingWalk, setRecordingWalk] = useState(false);
  const [initialDraft] = useState(() => loadSurveyDraftSync());
  const [trailName, setTrailName] = useState(initialDraft.trailName);
  const [breadcrumbs, setBreadcrumbs] = useState<RecordedBreadcrumb[]>(initialDraft.breadcrumbs);
  const [surveyPins, setSurveyPins] = useState<PersistedSurveyPin[]>(initialDraft.pins);
  const [pendingMedia, setPendingMedia] = useState<SurveyMediaItem[]>([]);
  const [pendingSurveyCoords, setPendingSurveyCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [autoDropOnTap, setAutoDropOnTap] = useState(true);
  const [walkMinimized, setWalkMinimized] = useState(false);
  const [showHdCamera, setShowHdCamera] = useState(false);
  const [exportingBundle, setExportingBundle] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);

  // Clean-Slate Map Overlays (OFF by default)
  const [showBlockIds, setShowBlockIds] = useState(false);
  const [showSavedPins, setShowSavedPins] = useState(false);
  const [clickDropSurveyPin, setClickDropSurveyPin] = useState(false);
  const [surveyTag, setSurveyTag] = useState<SurveyTag>('');
  const [surveyFloor, setSurveyFloor] = useState<'' | 'G' | '1F' | '2F' | '3F'>('');
  const [surveyLabel, setSurveyLabel] = useState('');
  const recordingWalkRef = useRef(false);
  recordingWalkRef.current = recordingWalk;
  const lastGpsFixRef = useRef<GpsFixSample | null>(null);
  const lastPinDropRef = useRef<{ lat: number; lng: number; at: number } | null>(null);
  const surveyHydratedRef = useRef(false);

  const handleLiveGpsFix = useCallback((fix: RawGpsSample) => {
    const acc = typeof fix.acc === 'number' ? Math.round(fix.acc) : 15;
    if (acc > MAX_VALID_CAMPUS_GPS_ACCURACY_M) {
      if (recordingWalkRef.current) {
        setGpsAccNote(`Approximate GPS (±${acc} m) — enable Precise Location`);
      }
      return;
    }
    const sampleFix: GpsFixSample = {
      lat: fix.lat,
      lng: fix.lng,
      accuracy: acc,
      updatedAt: fix.updatedAt ?? Date.now(),
    };
    lastGpsFixRef.current = sampleFix;

    if (recordingWalkRef.current) {
      setGpsAccNote(
        acc > 30
          ? `Weak GPS ±${acc} m — tap map if pinpoint accuracy needed`
          : `Live GPS ±${acc} m`
      );
      if (acc <= 60) {
        const waypoint: RecordedBreadcrumb = {
          lat: Number(fix.lat.toFixed(7)),
          lng: Number(fix.lng.toFixed(7)),
          accuracyMeters: acc,
          recordedAt: new Date().toISOString(),
        };
        setBreadcrumbs((prev) => {
          const last = prev[prev.length - 1];
          if (last && haversineMeters(last, waypoint) < 5) return prev;
          return [...prev, waypoint];
        });
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      const mobile = window.innerWidth <= 820;
      setIsMobileViewport(mobile);
      if (mobile) setFullScreenMap(true);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Hydrate full draft from IndexedDB on mount before enabling auto-save
  useEffect(() => {
    let alive = true;
    loadSurveyDraftAsync().then((draft) => {
      if (!alive) return;
      surveyHydratedRef.current = true;
      if (draft.breadcrumbs.length > 0 || draft.pins.length > 0 || draft.trailName) {
        setTrailName(draft.trailName);
        setBreadcrumbs(draft.breadcrumbs);
        setSurveyPins(draft.pins);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  // Persist every walk & pin update automatically to IndexedDB + fallback localStorage
  useEffect(() => {
    if (!surveyHydratedRef.current) return;
    saveSurveyDraft({
      trailName,
      breadcrumbs,
      pins: surveyPins,
      updatedAt: new Date().toISOString(),
    });
  }, [trailName, breadcrumbs, surveyPins]);

  const loadData = useCallback(async () => {
    const supabase = getSupabaseClient();
    const [{ data: c, error: catErr }, { data: l, error: locErr }] = await Promise.all([
      supabase.from('map_categories').select('*').order('sort_order'),
      supabase.from('map_locations').select('*').order('name'),
    ]);
    if (catErr || locErr) {
      setMsg(catErr?.message || locErr?.message || 'Failed to load map data.');
      return;
    }
    setCategories((c ?? []) as MapCategory[]);
    setLocations((l ?? []) as MapLocation[]);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const togglePanel = (panel: Exclude<MapToolPanel, null>) => {
    setActivePanel((curr) => {
      const next = curr === panel ? null : panel;
      if (next === 'survey') setWalkMinimized(false);
      return next;
    });
  };

  const handleCaptureCurrentGps = async () => {
    if (locatingGps) return;
    setMsg(null);
    setLocatingGps(true);
    try {
      const fix = await acquireGpsWithFallback(lastGpsFixRef.current);
      lastGpsFixRef.current = fix;
      const nextLat = fix.lat.toFixed(6);
      const nextLng = fix.lng.toFixed(6);
      setLat(nextLat);
      setLng(nextLng);
      setVerifiedCoord(fix.accuracy <= 25);
      setGpsAccNote(`GPS locked: ${nextLat}, ${nextLng} (±${Math.round(fix.accuracy)} m)`);
      setMsg(`Captured GPS coordinates (±${Math.round(fix.accuracy)} m).`);
    } catch (err) {
      setMsg(
        `GPS unavailable (${err instanceof Error ? err.message : 'Timeout'}). Enable phone GPS or tap map directly.`
      );
    } finally {
      setLocatingGps(false);
    }
  };

  const toggleWalkRecording = () => {
    if (recordingWalk) {
      recordingWalkRef.current = false;
      setRecordingWalk(false);
      setMsg(`Walk recording stopped (${breadcrumbs.length} points saved in IndexedDB).`);
      return;
    }
    if ((typeof navigator === 'undefined' || !navigator.geolocation) && !lastGpsFixRef.current) {
      setMsg('Geolocation unavailable here — tap directly on the map inside Walk Mode to mark spots.');
      return;
    }
    recordingWalkRef.current = true;
    setRecordingWalk(true);
    const seed = lastGpsFixRef.current;
    if (seed && seed.accuracy <= 60) {
      const initialWp: RecordedBreadcrumb = {
        lat: Number(seed.lat.toFixed(7)),
        lng: Number(seed.lng.toFixed(7)),
        accuracyMeters: Math.round(seed.accuracy),
        recordedAt: new Date().toISOString(),
      };
      setBreadcrumbs((prev) => {
        const last = prev[prev.length - 1];
        if (last && haversineMeters(last, initialWp) < 5) return prev;
        return [...prev, initialWp];
      });
    }
    setMsg('Walk recording active — auto-saving waypoints (accepting outdoor fixes <= 60m, >= 5m apart).');
  };

  const handleAttachFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: SurveyMediaItem[] = [];
    for (const f of Array.from(files)) {
      const meta = await saveMediaFile(f, f.name);
      added.push(meta);
    }
    setPendingMedia((prev) => [...prev, ...added]);
    setMsg(`Attached ${added.length} photo(s) in IndexedDB. Drop a pin or tap map to link them.`);
  };

  const handleHdCameraCapture = async (blob: Blob, filename: string) => {
    setShowHdCamera(false);
    const meta = await saveMediaFile(blob, filename);
    setPendingMedia((prev) => [...prev, meta]);
    setMsg(`Captured HD photo (${(meta.sizeBytes / 1024).toFixed(0)} KB). Drop a pin or tap map to save it.`);
  };

  const addSurveyPinAt = (pinLat: number, pinLng: number) => {
    const fixedLat = Number(pinLat.toFixed(7));
    const fixedLng = Number(pinLng.toFixed(7));
    const now = Date.now();
    if (
      lastPinDropRef.current &&
      now - lastPinDropRef.current.at < 450 &&
      haversineMeters(lastPinDropRef.current, { lat: fixedLat, lng: fixedLng }) < 1.5
    ) {
      return;
    }
    lastPinDropRef.current = { lat: fixedLat, lng: fixedLng, at: now };

    const rawCleanLabel = surveyLabel.trim();
    const cleanLabel =
      surveyFloor && rawCleanLabel && !rawCleanLabel.startsWith(`[${surveyFloor}]`)
        ? `[${surveyFloor}] ${rawCleanLabel}`
        : surveyFloor && !rawCleanLabel
        ? `[${surveyFloor}]`
        : rawCleanLabel;
    const newPin: PersistedSurveyPin = {
      id: `sp-${now}-${Math.random().toString(36).slice(2, 6)}`,
      lat: fixedLat,
      lng: fixedLng,
      tag: surveyTag,
      label: cleanLabel,
      photoIds: pendingMedia.map((m) => m.id),
      photoNames: pendingMedia.map((m) => m.filename),
      recordedAt: new Date().toISOString(),
    };
    setSurveyPins((prev) => [...prev, newPin]);
    setPendingMedia([]);
    setSurveyLabel('');
    setPendingSurveyCoords({ lat: newPin.lat, lng: newPin.lng });
    const displayTag = newPin.tag ? `[${newPin.tag}]` : 'Untagged';
    setMsg(
      `Saved ${cleanLabel ? `"${cleanLabel}"` : displayTag} (${newPin.photoIds.length} photo(s)) at ${newPin.lat.toFixed(5)}, ${newPin.lng.toFixed(5)}.`
    );
  };

  const handleDropGpsSurveyPin = async () => {
    if (locatingGps) return;
    setMsg(null);
    setLocatingGps(true);
    try {
      const fix = await acquireGpsWithFallback(lastGpsFixRef.current);
      lastGpsFixRef.current = fix;
      const ageTag =
        fix.source === 'stale_cache'
          ? ` (${Math.max(1, Math.round((Date.now() - fix.updatedAt) / 1000))}s cached)`
          : '';
      const accRounded = Math.round(fix.accuracy);
      setGpsAccNote(`Live GPS ±${accRounded} m${ageTag}`);
      addSurveyPinAt(fix.lat, fix.lng);
      if (accRounded > 25) {
        setMsg(
          `Saved GPS pin at ${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)} (±${accRounded} m coarse — stay outdoors for sharper lock).`
        );
      }
    } catch (err) {
      setMsg(
        `GPS unavailable (${err instanceof Error ? err.message : 'Timeout'}). Enable phone GPS or tap map directly.`
      );
    } finally {
      setLocatingGps(false);
    }
  };

  const handleUndoLastPin = async () => {
    if (surveyPins.length === 0) return;
    const last = surveyPins[surveyPins.length - 1];
    for (const mid of last.photoIds ?? []) {
      await deleteMediaRecord(mid);
    }
    setSurveyPins((prev) => prev.slice(0, -1));
    setMsg(`Removed last pin "${last.label}".`);
  };

  const handleDeletePin = async (pin: PersistedSurveyPin) => {
    for (const mid of pin.photoIds ?? []) {
      await deleteMediaRecord(mid);
    }
    setSurveyPins((prev) => prev.filter((p) => p.id !== pin.id));
    setMsg(`Deleted survey pin "${pin.label}".`);
  };

  const handleClearSurveyDraft = async () => {
    setBreadcrumbs([]);
    setSurveyPins([]);
    setPendingMedia([]);
    setPendingSurveyCoords(null);
    await clearAllSurveyStorage();
    setMsg('Cleared all local walk waypoints, pins, and stored photos.');
  };

  const handleExportFullBundle = async () => {
    setExportingBundle(true);
    setMsg(null);
    try {
      const { blob, filename, photoCount } = await createSurveyBundleZipBlob({
        trailName,
        breadcrumbs,
        pins: surveyPins,
        locations,
        categories,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      setMsg(
        `Exported ${filename} (${breadcrumbs.length} walk pts, ${surveyPins.length} pins, ${locations.length} locations, ${photoCount} HD photos).`
      );
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Bundle export failed');
    } finally {
      setExportingBundle(false);
    }
  };

  const handleIconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_ICON_TYPES.has(file.type)) {
      setMsg('Invalid icon format. Only PNG, WEBP, or JPEG images are allowed.');
      return;
    }
    const ext = file.name.split('.').pop() || 'png';
    const filePath = `icons/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const supabase = getSupabaseClient();
    const { error } = await supabase.storage.from('map-icons').upload(filePath, file, {
      contentType: file.type,
      upsert: false,
    });
    if (error) {
      setMsg(error.message);
      return;
    }
    const { data: pub } = supabase.storage.from('map-icons').getPublicUrl(filePath);
    setIconUrl(pub.publicUrl);
    setMsg('Custom icon uploaded.');
  };

  const resolveOrCreateCategoryId = async (rawLabel: string): Promise<string> => {
    const label = rawLabel.trim() || 'Campus Landmark';
    const existing = categories.find(
      (c) => c.label.toLowerCase() === label.toLowerCase() || c.slug.toLowerCase() === label.toLowerCase()
    );
    if (existing) return existing.id;

    const slug = slugify(label, 'cat').replace(/-/g, '_');

    const supabase = getSupabaseClient();
    const { data: inserted, error } = await supabase
      .from('map_categories')
      .insert({
        slug,
        label,
        color_hex: '#38bdf8',
        default_icon_key: 'pin',
        sort_order: categories.length + 1,
        is_active: true,
      })
      .select()
      .single();

    if (!error && inserted && (inserted as MapCategory).id) {
      await loadData();
      return (inserted as MapCategory).id;
    }
    if (categories[0]?.id) return categories[0].id;
    throw new Error('Could not resolve location type category.');
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    if (
      !name.trim() ||
      !locationTypeInput.trim() ||
      lat.trim() === '' ||
      lng.trim() === '' ||
      Number.isNaN(parsedLat) ||
      Number.isNaN(parsedLng)
    ) {
      setMsg('Location name, type, and valid latitude/longitude coordinates are required.');
      return;
    }
    try {
      const catId = await resolveOrCreateCategoryId(locationTypeInput);
      const { error } = await getSupabaseClient().from('map_locations').insert({
        category_id: catId,
        name: name.trim(),
        subtitle: subtitle.trim() || locationTypeInput.trim(),
        description: description.trim(),
        schedule_info: scheduleInfo.trim(),
        latitude: parsedLat,
        longitude: parsedLng,
        custom_icon_url: iconUrl || null,
        is_hotspot: isHotspot,
        hotspot_badge_text: hotspotBadge.trim(),
        is_verified_coordinate: verifiedCoord,
        is_active: true,
      });
      if (error) {
        setMsg(error.message);
        return;
      }
      setName('');
      setSubtitle('');
      setDescription('');
      setScheduleInfo('');
      setIconUrl('');
      setIsHotspot(false);
      setHotspotBadge('');
      setMsg('Campus location saved to database.');
      setActivePanel('locations');
      await loadData();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to save location');
    }
  };

  const handleDeleteLocation = async (loc: MapLocation) => {
    setMsg(null);
    const { error } = await getSupabaseClient().from('map_locations').delete().eq('id', loc.id);
    if (error) {
      setMsg(error.message);
      return;
    }
    setMsg(`Deleted location "${loc.name}".`);
    await loadData();
  };

  const handleDeleteAllLocations = async () => {
    if (locations.length === 0) return;
    setMsg(null);
    const supabase = getSupabaseClient();
    for (const loc of locations) {
      const { error } = await supabase.from('map_locations').delete().eq('id', loc.id);
      if (error) {
        setMsg(error.message);
        await loadData();
        return;
      }
    }
    setMsg('Cleared all campus locations.');
    await loadData();
  };

  const handleLoadSampleLocations = async () => {
    setMsg(null);
    const supabase = getSupabaseClient();
    const catBySlug = new Map(categories.map((c) => [c.slug, c.id]));
    const fallbackId = categories[0]?.id ?? '';
    const slugMap: Record<string, string> = {
      'cat-reg': catBySlug.get('registration') ?? fallbackId,
      'cat-food': catBySlug.get('food') ?? fallbackId,
      'cat-aud': catBySlug.get('auditorium') ?? fallbackId,
      'cat-game': catBySlug.get('game_stall') ?? fallbackId,
      'cat-work': catBySlug.get('workshop') ?? fallbackId,
    };
    const rows = SANDBOX_SAMPLE_LOCATIONS.map((s) => ({
      category_id: slugMap[s.category_id] ?? fallbackId,
      name: s.name,
      subtitle: s.subtitle,
      description: s.description,
      schedule_info: s.schedule_info,
      latitude: s.latitude,
      longitude: s.longitude,
      custom_icon_url: null,
      is_hotspot: s.is_hotspot,
      hotspot_badge_text: s.hotspot_badge_text,
      is_verified_coordinate: s.is_verified_coordinate,
      is_active: true,
    }));
    const { error } = await supabase.from('map_locations').insert(rows);
    if (error) {
      setMsg(error.message);
      return;
    }
    setMsg(`Loaded ${rows.length} sample KMC locations.`);
    await loadData();
  };

  const pickedCoords =
    activePanel === 'survey' && pendingSurveyCoords
      ? pendingSurveyCoords
      : lat && lng && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng))
      ? { lat: Number(lat), lng: Number(lng) }
      : null;

  const studioHeaderActions = (
    <div style={{ display: 'grid', gap: '0.28rem' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          gap: '0.26rem',
          background: 'rgba(20, 20, 19, 0.9)',
          backdropFilter: 'blur(8px)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '4px',
          padding: '0.28rem',
        }}
      >
        <button
          type="button"
          className={`btn ${activePanel === 'survey' ? 'btn-primary' : ''}`}
          style={{ padding: '0.32rem 0.2rem', fontSize: '0.72rem', width: '100%' }}
          onClick={() => togglePanel('survey')}
          aria-label={`Walk & Survey (${breadcrumbs.length + surveyPins.length})`}
          title={`Walk & Survey (${breadcrumbs.length + surveyPins.length})`}
          data-testid="toggle-panel-survey-btn"
        >
          <Navigation size={14} />
          {breadcrumbs.length + surveyPins.length > 0 && (
            <span className="mono" style={{ fontSize: '0.68rem' }}>
              {breadcrumbs.length + surveyPins.length}
            </span>
          )}
        </button>
        <button
          type="button"
          className={`btn ${activePanel === 'add' ? 'btn-primary' : ''}`}
          style={{ padding: '0.32rem 0.2rem', fontSize: '0.72rem', width: '100%' }}
          onClick={() => togglePanel('add')}
          aria-label="Add Spot"
          title="Add Spot"
          data-testid="toggle-panel-add-btn"
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          className={`btn ${activePanel === 'locations' ? 'btn-primary' : ''}`}
          style={{ padding: '0.32rem 0.2rem', fontSize: '0.72rem', width: '100%' }}
          onClick={() => togglePanel('locations')}
          aria-label={`Saved Spots (${locations.length})`}
          title={`Saved Spots (${locations.length})`}
          data-testid="toggle-panel-locations-btn"
        >
          <List size={14} />
          {locations.length > 0 && (
            <span className="mono" style={{ fontSize: '0.68rem' }}>
              {locations.length}
            </span>
          )}
        </button>
        <button
          type="button"
          className={`btn ${activePanel === 'overlays' ? 'btn-primary' : ''}`}
          style={{ padding: '0.32rem 0.2rem', fontSize: '0.72rem', width: '100%' }}
          onClick={() => togglePanel('overlays')}
          aria-label="Map Overlays"
          title="Map Overlays"
          data-testid="toggle-panel-overlays-btn"
        >
          <Eye size={15} />
        </button>
        <button
          type="button"
          className="btn btn-emerald"
          style={{ padding: '0.32rem 0.2rem', fontSize: '0.72rem', width: '100%' }}
          disabled={exportingBundle}
          onClick={handleExportFullBundle}
          aria-label="Export ZIP Bundle"
          title="Export ZIP Bundle"
          data-testid="top-export-bundle-btn"
        >
          {exportingBundle ? <Loader2 size={14} className="spin-icon" /> : <Download size={15} />}
        </button>
      </div>

      {msg && (
        <div
          className="alert-banner alert-ok"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.45rem',
            padding: '0.26rem 0.5rem',
            fontSize: '0.72rem',
          }}
        >
          <span>{msg}</span>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: '0.1rem 0.25rem', color: 'var(--text-primary)' }}
            onClick={() => setMsg(null)}
            aria-label="Dismiss status"
          >
            <X size={12} />
          </button>
        </div>
      )}
    </div>
  );

  const studioOverlayContent = (
    <>
      {/* Streamlined Zero-Popup Bottom Action Pill Bar when no full sheet is open */}
      {activePanel === null && pickedCoords && (
        <div
          className="pogo-hud-bottom"
          style={{ justifyContent: 'center' }}
          data-testid="map-picked-action-bar"
        >
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.35rem',
              flexWrap: 'nowrap',
              background: 'rgba(20, 20, 19, 0.94)',
              backdropFilter: 'blur(8px)',
              border: '1px solid var(--border-strong)',
              borderLeft: '3px solid var(--accent-emerald)',
              borderRadius: '4px',
              padding: '0.34rem 0.5rem',
            }}
          >
            <span className="mono" style={{ fontSize: '0.71rem', color: 'var(--text-primary)' }}>
              {pickedCoords.lat.toFixed(5)}, {pickedCoords.lng.toFixed(5)}
            </span>
            <div style={{ display: 'flex', gap: '0.28rem', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-emerald"
                style={{ padding: '0.3rem 0.48rem' }}
                onClick={() => setActivePanel('add')}
                aria-label="Save Spot"
                title="Save Spot"
                data-testid="open-add-from-pin-btn"
              >
                <Plus size={14} />
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '0.3rem 0.48rem' }}
                onClick={() => {
                  addSurveyPinAt(pickedCoords.lat, pickedCoords.lng);
                }}
                aria-label="Drop Walk Pin"
                title="Drop Walk Pin"
              >
                <MapPin size={14} />
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0.28rem 0.4rem' }}
                onClick={() => {
                  setLat('');
                  setLng('');
                  setPendingSurveyCoords(null);
                }}
                aria-label="Clear selected pin"
                title="Clear pin"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {activePanel === null && !pickedCoords && (
        <div
          className="pogo-hud-bottom"
          style={{ justifyContent: 'space-between', alignItems: 'center' }}
        >
          <div
            style={{
              background: 'var(--bg-panel)',
              border: '1px solid var(--border-subtle)',
              borderLeft: '3px solid var(--accent-crimson)',
              borderRadius: '4px',
              padding: '0.3rem 0.55rem',
              fontSize: '0.72rem',
              color: 'var(--text-secondary)',
            }}
          >
            Tap map to drop pin or open Walk
          </div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '0.36rem 0.6rem' }}
            onClick={() => {
              setActivePanel('survey');
              setWalkMinimized(false);
            }}
            aria-label="Open Walk Mode"
            title="Walk Mode"
            data-testid="quick-open-walk-btn"
          >
            <Navigation size={15} />
          </button>
        </div>
      )}

      {/* Minimized Compact 1-Line Floating Walk Mode Bar (Mobile-First) */}
      {activePanel === 'survey' && walkMinimized && (
        <div
          className="pogo-hud-bottom"
          style={{ justifyContent: 'center' }}
          data-testid="walk-minimized-bar"
        >
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.32rem',
              flexWrap: 'nowrap',
              background: 'rgba(20, 20, 19, 0.94)',
              backdropFilter: 'blur(8px)',
              border: '1px solid var(--border-strong)',
              borderLeft: `3px solid ${recordingWalk ? 'var(--accent-crimson)' : 'var(--accent-emerald)'}`,
              borderRadius: '4px',
              padding: '0.34rem 0.48rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem' }}>
              <span className={`badge ${recordingWalk ? 'badge-crimson' : 'badge-emerald'}`} style={{ fontSize: '0.62rem' }}>
                {recordingWalk ? 'REC' : 'WALK'}
              </span>
              <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                {breadcrumbs.length}p • {surveyPins.length}📌
              </span>
            </div>
            <div style={{ display: 'flex', gap: '0.28rem', alignItems: 'center' }}>
              <button
                type="button"
                className={`btn ${recordingWalk ? 'btn-primary' : 'btn-emerald'}`}
                style={{ padding: '0.3rem 0.48rem' }}
                onClick={toggleWalkRecording}
                aria-label={recordingWalk ? 'Stop Walk' : 'Start Walk'}
                title={recordingWalk ? 'Stop Walk' : 'Start Walk'}
                data-testid="toggle-walk-recorder-btn"
              >
                {recordingWalk ? <Square size={14} /> : <Play size={14} />}
              </button>
              <button
                type="button"
                className="btn btn-emerald"
                style={{ padding: '0.3rem 0.48rem' }}
                disabled={locatingGps}
                onClick={handleDropGpsSurveyPin}
                aria-label="Drop GPS Pin"
                title="Drop GPS Pin"
                data-testid="drop-gps-survey-pin-btn"
              >
                {locatingGps ? <Loader2 size={14} className="spin-icon" /> : <Crosshair size={14} />}
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: '0.3rem 0.48rem' }}
                onClick={() => setShowHdCamera(true)}
                aria-label="HD Camera"
                title="HD Camera"
                data-testid="survey-camera-hd-btn"
              >
                <Camera size={14} color="var(--accent-crimson)" />
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '0.3rem 0.48rem' }}
                onClick={() => setWalkMinimized(false)}
                aria-label="Expand Walk"
                title="Expand Walk"
                data-testid="expand-walk-btn"
              >
                <ChevronUp size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drawer 1: Add Location Form (Floating Bottom Sheet inside Full Map) */}
      {activePanel === 'add' && (
        <form
          onSubmit={handleAddLocation}
          className="pogo-studio-sheet"
          style={{ display: 'grid', gap: '0.5rem' }}
          data-testid="add-location-form"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.88rem' }}>
              <MapPin size={16} color="var(--accent-crimson)" /> Add Campus Location
            </strong>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '0.24rem 0.42rem' }}
              onClick={() => setActivePanel(null)}
              aria-label="Close Add Location"
              title="Close"
            >
              <X size={14} />
            </button>
          </div>
          <div className="plasma-responsive-row">
            <div>
              <input
                className="input"
                list="kmc-location-types"
                placeholder="Location Type (e.g., Skill Center, Hostel)"
                value={locationTypeInput}
                onChange={(e) => setLocationTypeInput(e.target.value)}
                required
                data-testid="map-loc-type-input"
              />
              <datalist id="kmc-location-types">
                {LOCATION_TYPE_SUGGESTIONS.map((t) => (
                  <option key={t} value={t} />
                ))}
                {categories.map((c) => (
                  <option key={c.id} value={c.label} />
                ))}
              </datalist>
            </div>
            <input
              className="input"
              placeholder="Location Name (e.g., Skill Center Block)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              data-testid="map-loc-name-input"
            />
          </div>
          <div className="plasma-responsive-row">
            <input
              className="input"
              placeholder="Floor / Subtitle (optional)"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
            />
            <input
              className="input"
              placeholder="Hours / Notes (optional)"
              value={scheduleInfo}
              onChange={(e) => setScheduleInfo(e.target.value)}
            />
          </div>
          <textarea
            className="textarea"
            rows={2}
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
            <input
              className="input mono"
              placeholder="Latitude (tap map)"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              required
              data-testid="map-loc-lat-input"
            />
            <input
              className="input mono"
              placeholder="Longitude (tap map)"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              required
              data-testid="map-loc-lng-input"
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-emerald"
              style={{ padding: '0.34rem 0.55rem' }}
              disabled={locatingGps}
              onClick={handleCaptureCurrentGps}
              aria-label="Capture Current GPS"
              title="Capture Current GPS"
              data-testid="capture-gps-btn"
            >
              {locatingGps ? <Loader2 size={15} className="spin-icon" /> : <Crosshair size={15} />}
            </button>
            {gpsAccNote && <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{gpsAccNote}</span>}
          </div>

          <div style={{ display: 'grid', gap: '0.4rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <label className="btn" style={{ cursor: 'pointer', padding: '0.3rem 0.6rem', fontSize: '0.76rem' }}>
                <Upload size={14} /> Upload Custom Icon
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  style={{ display: 'none' }}
                  onChange={handleIconUpload}
                  data-testid="map-icon-file-input"
                />
              </label>
              {iconUrl && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    background: 'var(--bg-inset)',
                    padding: '0.25rem 0.45rem',
                    borderRadius: 4,
                    border: '1px solid var(--border-subtle)',
                  }}
                  data-testid="map-icon-preview"
                >
                  <img src={iconUrl} alt="Icon preview" width={24} height={24} style={{ objectFit: 'contain', borderRadius: 4 }} />
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Icon ready</span>
                  <button type="button" className="btn btn-ghost" style={{ padding: '0.1rem 0.35rem', fontSize: '0.7rem' }} onClick={() => setIconUrl('')}>
                    Clear
                  </button>
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem' }}>
              <input type="checkbox" checked={isHotspot} onChange={(e) => setIsHotspot(e.target.checked)} />
              Mark as Campus Hotspot
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem' }}>
              <input type="checkbox" checked={verifiedCoord} onChange={(e) => setVerifiedCoord(e.target.checked)} />
              Verified coordinate
            </label>
          </div>
          {isHotspot && (
            <input
              className="input"
              placeholder="Hotspot badge text (e.g., 2x XP Clue)"
              value={hotspotBadge}
              onChange={(e) => setHotspotBadge(e.target.value)}
            />
          )}

          <button type="submit" className="btn btn-emerald" data-testid="save-map-location-btn">
            <Plus size={15} /> Save Location
          </button>
        </form>
      )}

      {/* Drawer 2: Walk & Survey Studio (Single-Scroll Container + Compact Symbol Controls) */}
      {activePanel === 'survey' && !walkMinimized && (
        <div className="pogo-studio-sheet" style={{ display: 'grid', gap: '0.42rem' }} data-testid="field-gps-recorder">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem', flexWrap: 'nowrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap', minWidth: 0 }}>
              <Navigation size={15} color="var(--accent-crimson)" style={{ flexShrink: 0 }} />
              <span className="badge badge-cream" style={{ fontSize: '0.6rem' }} data-testid="survey-storage-badge">
                <Database size={10} /> IDB
              </span>
              <span className="badge badge-cream" style={{ fontSize: '0.6rem' }} data-testid="survey-breadcrumbs-count">
                {breadcrumbs.length}p
              </span>
              <span className="badge badge-crimson" style={{ fontSize: '0.6rem' }} data-testid="survey-pins-count">
                {surveyPins.length}📌
              </span>
            </div>
            <div style={{ display: 'flex', gap: '0.26rem', alignItems: 'center', flexShrink: 0 }}>
              <button
                type="button"
                className="btn"
                style={{ padding: '0.26rem 0.44rem' }}
                onClick={() => setWalkMinimized(true)}
                aria-label="Minimise Walk Panel"
                title="Minimise"
                data-testid="minimize-walk-btn"
              >
                <ChevronDown size={15} />
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0.26rem 0.44rem' }}
                onClick={() => setActivePanel(null)}
                aria-label="Close Walk Panel"
                title="Close"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Row 1: 1x4 Symbol-Only Walk Recording, GPS Pin, Export & Clear */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.32rem' }}>
            <button
              type="button"
              className={`btn ${recordingWalk ? 'btn-primary' : 'btn-emerald'}`}
              style={{ padding: '0.42rem 0.2rem', width: '100%' }}
              onClick={toggleWalkRecording}
              aria-label={recordingWalk ? 'Stop Walk Recording' : 'Start Walk Recording'}
              title={recordingWalk ? 'Stop Walk' : 'Start Walk'}
              data-testid="toggle-walk-recorder-btn"
            >
              {recordingWalk ? <Square size={15} /> : <Play size={15} />}
            </button>
            <button
              type="button"
              className="btn btn-emerald"
              style={{ padding: '0.42rem 0.2rem', width: '100%' }}
              disabled={locatingGps}
              onClick={handleDropGpsSurveyPin}
              aria-label="Drop Pin at GPS"
              title="Drop Pin at GPS"
              data-testid="drop-gps-survey-pin-btn"
            >
              {locatingGps ? <Loader2 size={15} className="spin-icon" /> : <Crosshair size={15} />}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '0.42rem 0.2rem', width: '100%' }}
              disabled={exportingBundle}
              onClick={handleExportFullBundle}
              aria-label="Export ZIP Bundle"
              title="Export ZIP Bundle"
              data-testid="export-walk-bundle-btn"
            >
              {exportingBundle ? <Loader2 size={15} className="spin-icon" /> : <Download size={15} />}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '0.42rem 0.2rem', width: '100%' }}
              disabled={breadcrumbs.length === 0 && surveyPins.length === 0 && pendingMedia.length === 0}
              onClick={handleClearSurveyDraft}
              aria-label="Clear Walk Draft"
              title="Clear All"
              data-testid="clear-survey-draft-btn"
            >
              <Trash2 size={15} />
            </button>
          </div>

          {/* Row 2: Compact Side-by-Side Tag & Label Inputs */}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.32rem' }}>
            <select
              className="select"
              style={{ padding: '0.36rem 0.45rem', fontSize: '0.78rem' }}
              value={surveyTag}
              onChange={(e) => setSurveyTag(e.target.value as SurveyTag)}
              data-testid="survey-pin-tag-select"
            >
              <option value="">Tag: None</option>
              <option value="tree">Tree / Hedge</option>
              <option value="wrong_block">Block → Tree</option>
              <option value="entrance">Entrance</option>
              <option value="indoor_floor">Indoor / Stair</option>
              <option value="landmark">Landmark</option>
            </select>
            <input
              className="input"
              style={{ padding: '0.36rem 0.5rem', fontSize: '0.78rem' }}
              placeholder="#Label / Block"
              value={surveyLabel}
              onChange={(e) => setSurveyLabel(e.target.value)}
              data-testid="survey-pin-label-input"
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginRight: '0.15rem' }}>Floor:</span>
            {(['', 'G', '1F', '2F', '3F'] as const).map((fl) => (
              <button
                key={fl || 'none'}
                type="button"
                className={`btn ${surveyFloor === fl ? 'btn-primary' : 'btn-ghost'}`}
                style={{ padding: '0.12rem 0.42rem', fontSize: '0.68rem' }}
                onClick={() => setSurveyFloor(fl)}
                data-testid={`survey-floor-chip-${fl || 'none'}`}
              >
                {fl || 'None'}
              </button>
            ))}
          </div>

          {/* Row 3: 1x5 Symbol-Only Media Capture & Pin Helpers */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '0.32rem' }}>
            <button
              type="button"
              className="btn"
              style={{ padding: '0.4rem 0.2rem', width: '100%' }}
              onClick={() => setShowHdCamera(true)}
              aria-label="HD Camera"
              title="HD Camera"
              data-testid="survey-camera-hd-btn"
            >
              <Camera size={15} color="var(--accent-crimson)" />
            </button>

            <label
              className="btn"
              style={{ cursor: 'pointer', padding: '0.4rem 0.2rem', width: '100%' }}
              aria-label="EXIF Camera"
              title="Device EXIF Camera"
            >
              <ImagePlus size={15} />
              <input
                type="file"
                accept="image/*"
                capture="environment"
                style={{ display: 'none' }}
                onChange={(e) => handleAttachFiles(e.target.files)}
                data-testid="survey-mobile-camera-input"
              />
            </label>

            <label
              className="btn"
              style={{ cursor: 'pointer', padding: '0.4rem 0.2rem', width: '100%' }}
              aria-label="Upload Photo"
              title="Upload Photo"
            >
              <Upload size={15} />
              <input
                type="file"
                accept="image/*"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => handleAttachFiles(e.target.files)}
                data-testid="survey-photo-upload-input"
              />
            </label>

            <button
              type="button"
              className={`btn ${autoDropOnTap ? 'btn-primary' : ''}`}
              style={{ padding: '0.4rem 0.2rem', width: '100%' }}
              onClick={() => setAutoDropOnTap((v) => !v)}
              aria-label={autoDropOnTap ? 'Tap Pin ON' : 'Tap Pin OFF'}
              title={autoDropOnTap ? 'Tap Pin: ON (auto-drop on tap)' : 'Tap Pin: OFF (select spot first)'}
              data-testid="walk-autodrop-toggle-btn"
            >
              <MapPin size={15} />
            </button>

            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '0.4rem 0.2rem', width: '100%' }}
              disabled={surveyPins.length === 0}
              onClick={handleUndoLastPin}
              aria-label="Undo Last Pin"
              title="Undo Last Pin"
              data-testid="undo-last-pin-btn"
            >
              <Undo2 size={15} />
            </button>
          </div>

          {!autoDropOnTap && pendingSurveyCoords && (
            <button
              type="button"
              className="btn btn-emerald"
              style={{ padding: '0.34rem 0.55rem', fontSize: '0.73rem' }}
              onClick={() => addSurveyPinAt(pendingSurveyCoords.lat, pendingSurveyCoords.lng)}
              aria-label="Pin Tapped Coords"
              title="Pin Tapped Coords"
              data-testid="pin-selected-map-spot-btn"
            >
              <MapPin size={14} />
              <span className="mono">
                {pendingSurveyCoords.lat.toFixed(5)}, {pendingSurveyCoords.lng.toFixed(5)}
              </span>
            </button>
          )}

          {pendingMedia.length > 0 && (
            <div
              style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}
              data-testid="pending-media-strip"
            >
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Queued Photos:</span>
              {pendingMedia.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    background: 'var(--bg-surface)',
                    padding: '0.18rem 0.38rem',
                    borderRadius: 4,
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <MediaThumbnail mediaId={m.id} alt={m.filename} />
                  <span className="mono" style={{ fontSize: '0.68rem' }}>{m.filename}</span>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: '0.1rem 0.25rem', fontSize: '0.68rem' }}
                    onClick={async () => {
                      await deleteMediaRecord(m.id);
                      setPendingMedia((prev) => prev.filter((x) => x.id !== m.id));
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          {surveyPins.length > 0 && (
            <div style={{ display: 'grid', gap: '0.32rem' }} data-testid="captured-pins-list">
              {surveyPins.map((pin, idx) => (
                <div
                  key={pin.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.45rem',
                    padding: '0.35rem 0.5rem',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 4,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                    {pin.photoIds?.[0] && <MediaThumbnail mediaId={pin.photoIds[0]} alt={pin.label || `Pin ${idx + 1}`} />}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.78rem' }}>
                        {pin.label || `Spot #${idx + 1}`}{' '}
                        {pin.tag && (
                          <span className="badge badge-cream" style={{ fontSize: '0.6rem' }}>
                            {pin.tag}
                          </span>
                        )}
                      </div>
                      <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        {pin.lat.toFixed(6)}, {pin.lng.toFixed(6)} • {pin.photoIds?.length ?? 0} photo(s)
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: '0.24rem 0.42rem' }}
                    onClick={() => handleDeletePin(pin)}
                    aria-label={`Delete pin ${pin.label || idx + 1}`}
                    title="Delete pin"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Drawer 3: Saved Locations Manager */}
      {activePanel === 'locations' && (
        <div className="pogo-studio-sheet table-wrap" data-testid="locations-manager-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
            <strong style={{ fontSize: '0.86rem' }}>Configured Locations ({locations.length})</strong>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {isSandboxMode && locations.length === 0 && (
                <button
                  type="button"
                  className="btn btn-emerald"
                  style={{ padding: '0.24rem 0.55rem', fontSize: '0.74rem' }}
                  onClick={handleLoadSampleLocations}
                  data-testid="load-sample-locations-btn"
                >
                  <Sparkles size={13} /> Load 5 Sample Venues
                </button>
              )}
              {locations.length > 0 && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '0.24rem 0.55rem', fontSize: '0.74rem' }}
                  onClick={handleDeleteAllLocations}
                  data-testid="delete-all-locations-btn"
                >
                  <Trash2 size={13} /> Delete All
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '0.24rem 0.45rem', fontSize: '0.72rem' }}
                onClick={() => setActivePanel(null)}
              >
                <X size={13} />
              </button>
            </div>
          </div>
          {locations.length === 0 ? (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', padding: '0.45rem 0' }}>
              No campus locations configured yet (clean slate). Tap the map or open <strong>Add Spot</strong>.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Coordinates</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {locations.map((loc) => (
                  <tr key={loc.id}>
                    <td>
                      <strong>{loc.name}</strong>
                      {loc.subtitle && <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{loc.subtitle}</div>}
                    </td>
                    <td className="mono">{loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: '0.18rem 0.45rem', fontSize: '0.72rem' }}
                          onClick={async () => {
                            const { error } = await getSupabaseClient()
                              .from('map_locations')
                              .update({ is_active: !loc.is_active })
                              .eq('id', loc.id);
                            if (error) {
                              setMsg(error.message);
                              return;
                            }
                            loadData();
                          }}
                        >
                          {loc.is_active ? 'Active' : 'Inactive'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '0.18rem 0.45rem', fontSize: '0.72rem' }}
                          onClick={() => handleDeleteLocation(loc)}
                          data-testid={`delete-map-loc-${loc.id}`}
                        >
                          <Trash2 size={12} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Drawer 4: Compact 1x4 Symbol-Only Map Overlays Bar */}
      {activePanel === 'overlays' && (
        <div
          className="pogo-studio-sheet"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.35rem', alignItems: 'center' }}
          data-testid="overlays-panel"
        >
          <button
            type="button"
            className={`btn ${showBlockIds ? 'btn-primary' : ''}`}
            style={{ width: '100%', padding: '0.42rem 0.2rem' }}
            onClick={() => setShowBlockIds((v) => !v)}
            aria-label={showBlockIds ? 'Hide #B1–B100 IDs' : 'Show #B1–B100 IDs'}
            title={showBlockIds ? 'Hide #B1–B100 IDs' : 'Show #B1–B100 IDs'}
            data-testid="toggle-block-ids-btn"
          >
            <Hash size={15} />
          </button>
          <button
            type="button"
            className={`btn ${showSavedPins ? 'btn-primary' : ''}`}
            style={{ width: '100%', padding: '0.42rem 0.2rem' }}
            onClick={() => setShowSavedPins((v) => !v)}
            aria-label={showSavedPins ? 'Hide Saved Spots' : 'Show Saved Spots'}
            title={showSavedPins ? 'Hide Saved Spots' : 'Show Saved Spots'}
            data-testid="toggle-saved-pins-btn"
          >
            <MapPin size={15} />
          </button>
          <button
            type="button"
            className={`btn ${clickDropSurveyPin ? 'btn-emerald' : ''}`}
            style={{ width: '100%', padding: '0.42rem 0.2rem' }}
            onClick={() => setClickDropSurveyPin((v) => !v)}
            aria-label={clickDropSurveyPin ? 'Tap drops Survey Pin' : 'Tap picks Spot'}
            title={clickDropSurveyPin ? 'Tap drops Survey Pin' : 'Tap picks Spot'}
            data-testid="toggle-survey-pin-click-btn"
          >
            <Crosshair size={15} />
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ width: '100%', padding: '0.42rem 0.2rem' }}
            onClick={() => setActivePanel(null)}
            aria-label="Close Overlays"
            title="Close"
          >
            <X size={15} />
          </button>
        </div>
      )}
    </>
  );

  return (
    <div style={{ minWidth: 0 }} data-testid="admin-map-tab">
      {showHdCamera && (
        <HdCameraModal
          onCapture={handleHdCameraCapture}
          onClose={() => setShowHdCamera(false)}
        />
      )}

      <KmcCampusMap
        categories={categories}
        locations={locations}
        height="calc(100vh - 115px)"
        fullScreen={fullScreenMap}
        onCloseMap={isMobileViewport ? onBackToMenu : fullScreenMap ? () => setFullScreenMap(false) : undefined}
        closeLabel={isMobileViewport ? 'Dashboards' : 'Exit Full'}
        onToggleFullScreen={isMobileViewport ? undefined : () => setFullScreenMap((v) => !v)}
        pickerMode={true}
        allow3DPicker={true}
        hideLocations={!showSavedPins}
        showBlockIds={showBlockIds}
        surveyWaypoints={breadcrumbs}
        surveyPins={surveyPins}
        pickedCoords={pickedCoords}
        studioHeaderActions={studioHeaderActions}
        studioOverlayContent={studioOverlayContent}
        hasBottomSheet={Boolean(activePanel && !(activePanel === 'survey' && walkMinimized))}
        onLiveGpsFix={handleLiveGpsFix}
        onPickCoords={(pickedLat, pickedLng) => {
          if (activePanel === 'survey') {
            setPendingSurveyCoords({ lat: pickedLat, lng: pickedLng });
            if (autoDropOnTap || clickDropSurveyPin) {
              addSurveyPinAt(pickedLat, pickedLng);
            }
            return;
          }
          setLat(pickedLat.toFixed(6));
          setLng(pickedLng.toFixed(6));
          if (clickDropSurveyPin) {
            addSurveyPinAt(pickedLat, pickedLng);
            return;
          }
        }}
      />
    </div>
  );
}
