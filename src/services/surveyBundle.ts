import JSZip from 'jszip';
import type { MapCategory, MapLocation } from '../types/domain';
import {
  getMediaRecord,
  type PersistedSurveyPin,
  type RecordedBreadcrumb,
} from './surveyStorage';

export interface SurveyBundleInput {
  trailName: string;
  breadcrumbs: RecordedBreadcrumb[];
  pins: PersistedSurveyPin[];
  locations: MapLocation[];
  categories: MapCategory[];
}

export function buildSurveyGeoJson(
  trailName: string,
  breadcrumbs: RecordedBreadcrumb[],
  pins: PersistedSurveyPin[],
  photoPathById: Record<string, string> = {}
) {
  const features: Array<Record<string, unknown>> = [];

  if (breadcrumbs.length > 0) {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'walk_track',
        name: trailName.trim() || 'KMC Surveyed Path',
        count: breadcrumbs.length,
        breadcrumbs,
      },
      geometry: {
        type: 'LineString',
        coordinates: breadcrumbs.map((b) => [b.lng, b.lat]),
      },
    });
  }

  for (const p of pins) {
    const mediaFiles = (p.photoIds ?? []).map((id) => photoPathById[id] ?? id);
    features.push({
      type: 'Feature',
      properties: {
        kind: 'survey_pin',
        id: p.id,
        tag: p.tag,
        label: p.label,
        photoFiles: mediaFiles,
        photoNames: p.photoNames ?? [],
        recordedAt: p.recordedAt,
      },
      geometry: {
        type: 'Point',
        coordinates: [p.lng, p.lat],
      },
    });
  }

  return {
    type: 'FeatureCollection' as const,
    exportedAt: new Date().toISOString(),
    features,
  };
}

async function blobToUint8Array(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(new Error('Failed reading media blob'));
    reader.readAsArrayBuffer(blob);
  });
}

export async function createSurveyBundleZipBlob(input: SurveyBundleInput): Promise<{
  blob: Blob;
  bytes: Uint8Array;
  filename: string;
  photoCount: number;
}> {
  const zip = new JSZip();
  const photosFolder = zip.folder('photos');
  const photoPathById: Record<string, string> = {};
  const exportedMediaManifest: Array<Record<string, unknown>> = [];

  const allPhotoIds = Array.from(new Set(input.pins.flatMap((p) => p.photoIds ?? [])));
  let photoIndex = 0;

  for (const mediaId of allPhotoIds) {
    const rec = await getMediaRecord(mediaId);
    if (!rec) continue;
    photoIndex += 1;
    const fileInZip = `${String(photoIndex).padStart(3, '0')}_${rec.meta.filename}`;
    photoPathById[mediaId] = `photos/${fileInZip}`;
    if (photosFolder) {
      const rawBytes = await blobToUint8Array(rec.blob);
      photosFolder.file(fileInZip, rawBytes);
    }
    exportedMediaManifest.push({
      id: mediaId,
      path: `photos/${fileInZip}`,
      mimeType: rec.meta.mimeType,
      sizeBytes: rec.meta.sizeBytes,
      capturedAt: rec.meta.capturedAt,
    });
  }

  const geojson = buildSurveyGeoJson(input.trailName, input.breadcrumbs, input.pins, photoPathById);
  zip.file('survey.geojson', JSON.stringify(geojson, null, 2));
  zip.file(
    'locations.json',
    JSON.stringify(
      {
        categories: input.categories,
        locations: input.locations,
      },
      null,
      2
    )
  );
  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        format: 'kriti-kmc-survey-bundle/v1',
        exportedAt: new Date().toISOString(),
        trailName: input.trailName.trim() || 'KMC Footpath Walk',
        walkPointCount: input.breadcrumbs.length,
        surveyPinCount: input.pins.length,
        savedLocationCount: input.locations.length,
        photoCount: exportedMediaManifest.length,
        photos: exportedMediaManifest,
      },
      null,
      2
    )
  );

  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/zip' });
  const slug = (input.trailName || 'kmc-survey').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  return {
    blob,
    bytes,
    filename: `${slug}-bundle-${stamp}.zip`,
    photoCount: exportedMediaManifest.length,
  };
}
