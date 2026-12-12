export interface RecordedBreadcrumb {
  lat: number;
  lng: number;
  accuracyMeters: number;
  recordedAt: string;
}

export type SurveyTag = '' | 'tree' | 'wrong_block' | 'entrance' | 'indoor_floor' | 'landmark';

export interface SurveyMediaItem {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  capturedAt: string;
}

export interface PersistedSurveyPin {
  id: string;
  lat: number;
  lng: number;
  tag: SurveyTag | string;
  label: string;
  photoIds: string[];
  photoNames?: string[];
  recordedAt: string;
}

export interface PersistedSurveyDraft {
  trailName: string;
  breadcrumbs: RecordedBreadcrumb[];
  pins: PersistedSurveyPin[];
  updatedAt: string;
}

const DB_NAME = 'kriti_survey_db';
const DB_VERSION = 1;
const STORE_DRAFTS = 'drafts';
const STORE_MEDIA = 'media';
const DRAFT_KEY = 'active_survey_draft';
const FALLBACK_LS_KEY = 'kriti_field_survey_draft_v2';

const EMPTY_DRAFT: PersistedSurveyDraft = {
  trailName: 'KMC Footpath Walk',
  breadcrumbs: [],
  pins: [],
  updatedAt: new Date().toISOString(),
};

function openSurveyDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          db.createObjectStore(STORE_DRAFTS);
        }
        if (!db.objectStoreNames.contains(STORE_MEDIA)) {
          db.createObjectStore(STORE_MEDIA);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function loadSurveyDraftSync(): PersistedSurveyDraft {
  try {
    const raw = localStorage.getItem(FALLBACK_LS_KEY);
    if (!raw) return { ...EMPTY_DRAFT };
    const parsed = JSON.parse(raw);
    return {
      trailName: typeof parsed.trailName === 'string' ? parsed.trailName : 'KMC Footpath Walk',
      breadcrumbs: Array.isArray(parsed.breadcrumbs) ? parsed.breadcrumbs : [],
      pins: Array.isArray(parsed.pins) ? parsed.pins : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return { ...EMPTY_DRAFT };
  }
}

export async function loadSurveyDraftAsync(): Promise<PersistedSurveyDraft> {
  const syncFallback = loadSurveyDraftSync();
  const db = await openSurveyDb();
  if (!db) return syncFallback;
  return new Promise((resolve) => {
    const finish = (val: PersistedSurveyDraft) => {
      try {
        db.close();
      } catch {
        // ignore close failure
      }
      resolve(val);
    };
    try {
      const tx = db.transaction(STORE_DRAFTS, 'readonly');
      const req = tx.objectStore(STORE_DRAFTS).get(DRAFT_KEY);
      req.onsuccess = () => {
        const val = req.result as PersistedSurveyDraft | undefined;
        if (val && (Array.isArray(val.breadcrumbs) || Array.isArray(val.pins))) {
          finish(val);
        } else {
          finish(syncFallback);
        }
      };
      req.onerror = () => finish(syncFallback);
    } catch {
      finish(syncFallback);
    }
  });
}

export async function saveSurveyDraft(draft: PersistedSurveyDraft): Promise<void> {
  try {
    localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage quota errors on fallback copy
  }
  const db = await openSurveyDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const finish = () => {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    };
    try {
      const tx = db.transaction(STORE_DRAFTS, 'readwrite');
      tx.objectStore(STORE_DRAFTS).put(draft, DRAFT_KEY);
      tx.oncomplete = finish;
      tx.onerror = finish;
    } catch {
      finish();
    }
  });
}

const memoryBlobFallback = new Map<string, { blob: Blob; meta: SurveyMediaItem }>();

export async function saveMediaFile(file: Blob, filename: string): Promise<SurveyMediaItem> {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]+/g, '_') || `capture_${Date.now()}.jpg`;
  const id = `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const meta: SurveyMediaItem = {
    id,
    filename: safeName,
    mimeType: file.type || 'image/jpeg',
    sizeBytes: file.size,
    capturedAt: new Date().toISOString(),
  };

  memoryBlobFallback.set(id, { blob: file, meta });
  const db = await openSurveyDb();
  if (!db) return meta;

  await new Promise<void>((resolve) => {
    const finish = () => {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    };
    try {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).put({ blob: file, meta }, id);
      tx.oncomplete = finish;
      tx.onerror = finish;
    } catch {
      finish();
    }
  });
  return meta;
}

export async function getMediaRecord(
  id: string
): Promise<{ blob: Blob; meta: SurveyMediaItem } | null> {
  const db = await openSurveyDb();
  if (db) {
    const res = await new Promise<{ blob: Blob; meta: SurveyMediaItem } | null>((resolve) => {
      const finish = (val: { blob: Blob; meta: SurveyMediaItem } | null) => {
        try {
          db.close();
        } catch {
          // ignore
        }
        resolve(val);
      };
      try {
        const tx = db.transaction(STORE_MEDIA, 'readonly');
        const req = tx.objectStore(STORE_MEDIA).get(id);
        req.onsuccess = () => finish(req.result ?? null);
        req.onerror = () => finish(null);
      } catch {
        finish(null);
      }
    });
    if (res) return res;
  }
  return memoryBlobFallback.get(id) ?? null;
}

export async function deleteMediaRecord(id: string): Promise<void> {
  memoryBlobFallback.delete(id);
  const db = await openSurveyDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const finish = () => {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    };
    try {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).delete(id);
      tx.oncomplete = finish;
      tx.onerror = finish;
    } catch {
      finish();
    }
  });
}

export async function clearAllSurveyStorage(): Promise<void> {
  memoryBlobFallback.clear();
  try {
    localStorage.removeItem(FALLBACK_LS_KEY);
  } catch {
    // ignore
  }
  const db = await openSurveyDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const finish = () => {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    };
    try {
      const tx = db.transaction([STORE_DRAFTS, STORE_MEDIA], 'readwrite');
      tx.objectStore(STORE_DRAFTS).clear();
      tx.objectStore(STORE_MEDIA).clear();
      tx.oncomplete = finish;
      tx.onerror = finish;
    } catch {
      finish();
    }
  });
}

