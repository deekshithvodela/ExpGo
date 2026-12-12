import { describe, expect, it } from 'vitest';
import {
  buildQrUrl,
  extractQrToken,
  formatDurationMs,
  formatIstDate,
  formatIstTimestamp,
  sanitizePostgrestSearchTerm,
  sha256Upper,
  slugify,
} from '../../src/utils/qr';
import { estimateWalkMinutes, formatDistance, haversineMeters } from '../../src/hooks/useCampusNavigation';

describe('QR URL, Token & Navigation Utilities', () => {
  it('extracts token from /q/{token} and root /{hash} URLs across arbitrary domains', () => {
    expect(extractQrToken('https://kritimc.com/q/abcXYZ_123-456')).toBe('abcXYZ_123-456');
    expect(extractQrToken('https://kritikmc.com/Hash9988AbCd')).toBe('Hash9988AbCd');
    expect(extractQrToken('  https://custom.domain.org/pass/tok_999/  ')).toBe('tok_999');
    expect(extractQrToken('rawToken_7788')).toBe('rawToken_7788');
  });

  it('builds flexible QR URLs with or without path prefix', () => {
    expect(
      buildQrUrl('t0k3n', { qr_base_domain: 'https://kritikmc.com', qr_path_prefix: '' })
    ).toBe('https://kritikmc.com/t0k3n');
    expect(
      buildQrUrl('t0k3n', { qr_base_domain: 'https://kritimc.com', qr_path_prefix: '/q' })
    ).toBe('https://kritimc.com/q/t0k3n');
  });

  it('formats Asia/Kolkata dates and timestamps deterministically', () => {
    expect(formatIstDate('2026-12-06')).toContain('2026');
    const ist = formatIstTimestamp('2026-12-06T07:30:00Z');
    expect(ist).toContain('01:00:00');
  });

  it('calculates campus haversine distance and walking ETA', () => {
    const meters = haversineMeters(
      { lat: 17.9889, lng: 79.5939 },
      { lat: 17.9901, lng: 79.5936 }
    );
    expect(meters).toBeGreaterThan(100);
    expect(meters).toBeLessThan(200);
    expect(formatDistance(meters)).toMatch(/^\d+ m$/);
    expect(estimateWalkMinutes(meters)).toBeGreaterThanOrEqual(1);
    expect(formatDurationMs(42350)).toBe('42.35s');
    expect(formatDurationMs(75400)).toBe('1:15.40');
  });

  it('sanitizes PostgREST filters, normalizes slugs safely, and computes SHA-256 claim hashes', async () => {
    expect(sanitizePostgrestSearchTerm('  ananya,full_name.eq.(x)*%\\ ')).toBe('ananya full_name.eq. x');
    expect(slugify('Trauma & Suturing!')).toBe('trauma-suturing');
    expect(slugify('!!!@@@', 'meal')).toMatch(/^meal-[a-z0-9]+$/);
    const hash = await sha256Upper('  kmc2026 ');
    expect(hash).toBe('a4af2e972dc7661296c27c4f29773335e8437f6968498b036371fcd70d926315');
  });
});
