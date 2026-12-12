import type { PlatformSettings } from '../types/domain';

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  qr_base_domain:
    (import.meta.env.VITE_PUBLIC_QR_BASE_URL as string | undefined)?.replace(/\/q\/?$/, '') ||
    'https://kritikmc.com',
  qr_path_prefix: '',
  qr_hash_length: 16,
  qr_hash_charset: 'alphanumeric',
};

export function buildQrUrl(token: string, settings?: Partial<PlatformSettings>): string {
  const domain = (settings?.qr_base_domain ?? DEFAULT_PLATFORM_SETTINGS.qr_base_domain).replace(
    /\/+$/,
    ''
  );
  const rawPrefix = (settings?.qr_path_prefix ?? DEFAULT_PLATFORM_SETTINGS.qr_path_prefix).trim();
  const prefix = rawPrefix ? `/${rawPrefix.replace(/^\/+|\/+$/g, '')}` : '';
  return `${domain}${prefix}/${encodeURIComponent(token.trim())}`;
}

/**
 * Extracts raw random QR hash from ANY domain/prefix format:
 * - `https://kritikmc.com/<hash>`
 * - `https://kritimc.com/q/<hash>`
 * - `https://custom.domain.org/prefix/<hash>`
 * - raw `<hash>`
 */
export function extractQrToken(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed);
      const parts = parsed.pathname.split('/').filter(Boolean);
      const last = parts[parts.length - 1] ?? '';
      return decodeURIComponent(last).trim();
    }
  } catch {
    // Fall through to path extraction
  }
  const match = trimmed.match(/\/(?:q\/)?([^/?#\s]+)\/?$/i);
  if (trimmed.includes('/') && match?.[1]) {
    return decodeURIComponent(match[1]).trim();
  }
  return trimmed.replace(/^\/+|\/+$/g, '');
}

export function formatIstTimestamp(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
}

export function formatIstDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-').map(Number);
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'UTC',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(dt);
  }
  return dateStr;
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return '—';
  const totalSec = ms / 1000;
  if (totalSec < 60) return `${totalSec.toFixed(2)}s`;
  const mins = Math.floor(totalSec / 60);
  const rem = (totalSec % 60).toFixed(2).padStart(5, '0');
  return `${mins}:${rem}`;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const escapeCell = (val: string | number | boolean | null | undefined) => {
    const s = val === null || val === undefined ? '' : String(val);
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Generate a URL-safe slug with a timestamp fallback when input has no alphanumeric characters. */
export function slugify(text: string, fallbackPrefix = 'item'): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `${fallbackPrefix}-${Date.now().toString(36)}`;
}

/** Strip PostgREST `.or(...)` syntax meta-characters before interpolating user search strings. */
export function sanitizePostgrestSearchTerm(query: string): string {
  return query
    .replace(/[,()*%\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Uppercase-trimmed SHA-256 hex digest matching Postgres `encode(digest(upper(trim(x)), 'sha256'), 'hex')`. */
export async function sha256Upper(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text.trim().toUpperCase());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
