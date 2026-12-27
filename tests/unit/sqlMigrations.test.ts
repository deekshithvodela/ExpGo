import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATIONS_DIR = path.resolve(__dirname, '../../supabase/migrations');

describe('Supabase SQL Migrations Static Integrity', () => {
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();

  it('includes all 10 sequential migration files', () => {
    expect(files).toEqual([
      '0001_core_identity_and_staff.sql',
      '0002_qr_identity_system.sql',
      '0003_food_entitlement_system.sql',
      '0004_attendance_map_gamification.sql',
      '0005_rls_and_public_rpcs.sql',
      '0006_sync_lock_rpc.sql',
      '0007_events_and_hash_config.sql',
      '0008_day_attendance_gamification_oauth.sql',
      '0009_stamp_claim_codes.sql',
      '0010_visible_stamp_codes_and_hardening.sql',
      '0011_delegate_avatar_style_rpc.sql',
    ]);
  });

  it('locks stamp_secrets RLS to admin-only, hashes codes via SHA-256, and stores visible admin code safely', () => {
    const stampSql = fs.readFileSync(path.join(MIGRATIONS_DIR, '0009_stamp_claim_codes.sql'), 'utf8');
    const visSql = fs.readFileSync(path.join(MIGRATIONS_DIR, '0010_visible_stamp_codes_and_hardening.sql'), 'utf8');
    expect(stampSql).toContain('CREATE TABLE IF NOT EXISTS public.stamp_secrets');
    expect(stampSql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(stampSql).toContain("ARRAY['admin'::public.app_role]");
    expect(stampSql).not.toMatch(/CREATE POLICY[^;]*ON public\.stamp_secrets[^;]*\bTO\b[^;]*\banon\b/i);
    expect(stampSql).toContain("digest(v_clean, 'sha256')");
    expect(stampSql).toContain('ON CONFLICT (delegate_id, stamp_id) DO NOTHING');
    expect(visSql).toContain('ADD COLUMN IF NOT EXISTS claim_code_plain');
    expect(visSql).not.toMatch(/CREATE POLICY[^;]*ON public\.stamp_secrets[^;]*\bTO\b[^;]*\banon\b/i);
  });

  it('drops qr_cards.token default before dropping generate_qr_token() and revokes internal SECURITY DEFINER helpers', () => {
    const cfgSql = fs.readFileSync(path.join(MIGRATIONS_DIR, '0007_events_and_hash_config.sql'), 'utf8');
    const hardSql = fs.readFileSync(path.join(MIGRATIONS_DIR, '0010_visible_stamp_codes_and_hardening.sql'), 'utf8');
    const dropDefaultPos = cfgSql.indexOf('ALTER TABLE public.qr_cards ALTER COLUMN token DROP DEFAULT');
    const dropFnPos = cfgSql.indexOf('DROP FUNCTION IF EXISTS public.generate_qr_token()');
    expect(dropDefaultPos).toBeGreaterThan(-1);
    expect(dropFnPos).toBeGreaterThan(dropDefaultPos);
    expect(hardSql).toContain('REVOKE ALL ON FUNCTION public.write_audit_log(text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated');
    expect(hardSql).toContain('REVOKE ALL ON FUNCTION public.resolve_delegate_food_eligibility(uuid, date, uuid) FROM PUBLIC, anon, authenticated');
    expect(hardSql).toContain('REVOKE ALL ON FUNCTION public.evaluate_delegate_achievements(uuid) FROM PUBLIC, anon, authenticated');
    expect(hardSql).toContain('REVOKE ALL ON FUNCTION public.acquire_registration_sync_lock() FROM PUBLIC, anon, authenticated');
    expect(hardSql).toContain('REVOKE ALL ON FUNCTION public.release_registration_sync_lock() FROM PUBLIC, anon, authenticated');
  });

  it('avoids invalid PostgreSQL encode(..., base64url) syntax', () => {
    for (const f of files) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8');
      expect(sql).not.toMatch(/encode\([^)]*['"]base64url['"]/i);
    }
  });

  it('resolves catering date in Asia/Kolkata and enforces active redemption uniqueness', () => {
    const foodSql = fs.readFileSync(path.join(MIGRATIONS_DIR, '0003_food_entitlement_system.sql'), 'utf8');
    expect(foodSql).toContain("AT TIME ZONE 'Asia/Kolkata'");
    expect(foodSql).toContain('CREATE UNIQUE INDEX idx_food_redemption_active');
    expect(foodSql).toContain("WHERE status = 'redeemed'");
    expect(foodSql).toContain('correct_food_redemption');
  });

  it('pins search_path on all SECURITY DEFINER RPCs', () => {
    for (const f of files) {
      const sql = fs
        .readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8')
        .replace(/--.*$/gm, '');
      const definerCount = (sql.match(/SECURITY DEFINER/gi) ?? []).length;
      const searchPathCount = (sql.match(/SET search_path = public, pg_temp/gi) ?? []).length;
      expect(searchPathCount).toBe(definerCount);
    }
  });
});
