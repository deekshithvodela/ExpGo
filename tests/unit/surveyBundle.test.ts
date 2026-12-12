import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { createSurveyBundleZipBlob } from '../../src/services/surveyBundle';
import { clearAllSurveyStorage, saveMediaFile } from '../../src/services/surveyStorage';

describe('Survey Bundle Exporter (.zip + Media Blobs)', () => {
  it('packages survey.geojson, locations.json, manifest.json, and binary photo files into a zip', async () => {
    await clearAllSurveyStorage();
    const fakeJpg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])], {
      type: 'image/jpeg',
    });
    const mediaMeta = await saveMediaFile(fakeJpg, 'skill_center_tree.jpg');

    const { bytes, filename, photoCount } = await createSurveyBundleZipBlob({
      trailName: 'KMC Walk 1',
      breadcrumbs: [
        { lat: 18.0005, lng: 79.5906, accuracyMeters: 8, recordedAt: '2026-12-12T00:00:00.000Z' },
        { lat: 18.0012, lng: 79.5911, accuracyMeters: 9, recordedAt: '2026-12-12T00:00:20.000Z' },
      ],
      pins: [
        {
          id: 'sp-test-1',
          lat: 18.0022,
          lng: 79.5912,
          tag: 'tree',
          label: '#B14 Neem Tree',
          photoIds: [mediaMeta.id],
          photoNames: [mediaMeta.filename],
          recordedAt: '2026-12-12T00:00:30.000Z',
        },
      ],
      locations: [],
      categories: [],
    });

    expect(filename).toMatch(/\.zip$/);
    expect(photoCount).toBe(1);

    const parsedZip = await JSZip.loadAsync(bytes);
    const manifest = JSON.parse(await parsedZip.file('manifest.json')!.async('string'));
    const geojson = JSON.parse(await parsedZip.file('survey.geojson')!.async('string'));

    expect(manifest.photoCount).toBe(1);
    expect(manifest.walkPointCount).toBe(2);
    expect(manifest.surveyPinCount).toBe(1);
    expect(geojson.features).toHaveLength(2);
    expect(geojson.features[1].properties.photoFiles[0]).toBe('photos/001_skill_center_tree.jpg');
    expect(parsedZip.file('photos/001_skill_center_tree.jpg')).not.toBeNull();
    expect(parsedZip.file('locations.json')).not.toBeNull();

    await clearAllSurveyStorage();
  });

  it('allows optional empty tag without duplicating internal tag identifiers', async () => {
    await clearAllSurveyStorage();
    const { bytes } = await createSurveyBundleZipBlob({
      trailName: 'Flexible Pin Walk',
      breadcrumbs: [],
      pins: [
        {
          id: 'sp-empty-tag',
          lat: 18.0011,
          lng: 79.5909,
          tag: '',
          label: 'Library Courtyard',
          photoIds: [],
          recordedAt: '2026-12-12T00:05:00.000Z',
        },
      ],
      locations: [],
      categories: [],
    });
    const parsedZip = await JSZip.loadAsync(bytes);
    const geojson = JSON.parse(await parsedZip.file('survey.geojson')!.async('string'));
    expect(geojson.features).toHaveLength(1);
    expect(geojson.features[0].properties.tag).toBe('');
    expect(geojson.features[0].properties.label).toBe('Library Courtyard');
    await clearAllSurveyStorage();
  });
});
