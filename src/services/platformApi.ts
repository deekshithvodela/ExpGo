import { getSupabaseClient, isSandboxMode } from './supabaseClient';
import { sandboxInvokeFunction, sandboxRpc } from './sandboxStore';
import type {
  CateringContext,
  FoodCheckResult,
  LeaderboardEntry,
  MapCategory,
  MapLocation,
  PlatformSettings,
  PublicExperienceResponse,
  StaffQrLookupResult,
} from '../types/domain';
import { DEFAULT_PLATFORM_SETTINGS } from '../utils/qr';

async function callRpc<T>(fnName: string, params?: Record<string, unknown>): Promise<T> {
  if (isSandboxMode) {
    return (await sandboxRpc(fnName, params ?? {})) as T;
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc(fnName, params ?? {});
  if (error) {
    throw new Error(error.message || `RPC ${fnName} failed`);
  }
  return data as T;
}

// Public non-PII RPCs
export function getPublicDelegateExperience(token: string) {
  return callRpc<PublicExperienceResponse>('get_public_delegate_experience', {
    p_token: token,
  });
}

export function getPublicLeaderboard(categorySlug?: string | null, limit = 50) {
  return callRpc<LeaderboardEntry[]>('get_public_leaderboard', {
    p_category_slug: categorySlug || null,
    p_limit: limit,
  });
}

export async function fetchActiveMapData(): Promise<{
  categories: MapCategory[];
  locations: MapLocation[];
}> {
  const supabase = getSupabaseClient();
  const [{ data: categories, error: catErr }, { data: locations, error: locErr }] = await Promise.all([
    supabase
      .from('map_categories')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase.from('map_locations').select('*').eq('is_active', true).order('name', { ascending: true }),
  ]);
  if (catErr) throw new Error(catErr.message);
  if (locErr) throw new Error(locErr.message);
  return {
    categories: (categories ?? []) as MapCategory[],
    locations: (locations ?? []) as MapLocation[],
  };
}

export function claimHotspotClue(token: string, activityId: string, clueCode: string) {
  return callRpc<{ ok: boolean; code: string; message?: string; points_awarded?: number; unlocked_achievements?: string[] }>(
    'claim_hotspot_clue',
    {
      p_token: token,
      p_activity_id: activityId,
      p_clue_code: clueCode,
    }
  );
}

// QR & Hospitality RPCs
export function lookupQrForStaff(token: string) {
  return callRpc<StaffQrLookupResult>('lookup_qr_for_staff', { p_token: token });
}

export function searchUnassignedQrCards(query = '', limit = 30) {
  return callRpc<Array<{ id: string; card_serial: string; token: string; batch_code: string; created_at: string }>>(
    'search_unassigned_qr_cards',
    { p_query: query, p_limit: limit }
  );
}

export function assignQrCard(token: string, delegateId: string) {
  return callRpc<{ ok: boolean; code: string; message?: string; card_serial?: string }>(
    'assign_qr_card',
    { p_token: token, p_delegate_id: delegateId }
  );
}

export function replaceQrCard(delegateId: string, newToken: string, reason: string) {
  return callRpc<{ ok: boolean; code: string; message?: string; old_card_serial?: string; new_card_serial?: string }>(
    'replace_qr_card',
    { p_delegate_id: delegateId, p_new_token: newToken, p_reason: reason }
  );
}

export function revokeQrCard(token: string, reason: string) {
  return callRpc<{ ok: boolean; code: string; message?: string; card_serial?: string }>(
    'revoke_qr_card',
    { p_token: token, p_reason: reason }
  );
}

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('platform_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  if (error || !data) return DEFAULT_PLATFORM_SETTINGS;
  return data as PlatformSettings;
}

export async function savePlatformSettings(settings: PlatformSettings): Promise<PlatformSettings> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('platform_settings')
    .update({
      qr_base_domain: settings.qr_base_domain.trim(),
      qr_path_prefix: settings.qr_path_prefix.trim(),
      qr_hash_length: settings.qr_hash_length,
      qr_hash_charset: settings.qr_hash_charset,
    })
    .eq('id', 1)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as PlatformSettings;
}

export function bulkGenerateQrCards(count: number, batchCode: string, hashLength?: number) {
  return callRpc<Array<{ id: string; card_serial: string; token: string; batch_code: string; status: string }>>(
    'bulk_generate_qr_cards',
    { p_count: count, p_batch_code: batchCode, p_hash_length: hashLength ?? null }
  );
}

// Food Catering RPCs
export function getCateringContext() {
  return callRpc<CateringContext>('get_catering_context');
}

export function checkFoodEntitlement(token: string, mealCategoryId: string) {
  return callRpc<FoodCheckResult>('check_food_entitlement', {
    p_token: token,
    p_meal_category_id: mealCategoryId,
  });
}

export function redeemFoodEntitlement(
  token: string,
  mealCategoryId: string,
  counterId: string | null,
  requestId: string
) {
  return callRpc<FoodCheckResult>('redeem_food_entitlement', {
    p_token: token,
    p_meal_category_id: mealCategoryId,
    p_counter_id: counterId,
    p_request_id: requestId,
  });
}

export function correctFoodRedemption(redemptionId: string, reason: string) {
  return callRpc<{ ok: boolean; message?: string }>('correct_food_redemption', {
    p_redemption_id: redemptionId,
    p_reason: reason,
  });
}

// Day-wise Attendance & Gamification Staff RPCs
export function recordDayAttendance(token: string, eventDate?: string | null) {
  return callRpc<{
    ok: boolean;
    code: string;
    message?: string;
    delegate_name?: string;
    kriti_delegate_id?: string;
    day_label?: string;
    event_date?: string;
    recorded_at?: string;
  }>('record_day_attendance', { p_token: token, p_event_date: eventDate || null });
}

export function recordAttendance(token: string, activityId: string) {
  return callRpc<{
    ok: boolean;
    code: string;
    message?: string;
    delegate_name?: string;
    kriti_delegate_id?: string;
    activity_name?: string;
    recorded_at?: string;
  }>('record_attendance', { p_token: token, p_activity_id: activityId });
}

export function awardGamificationActivity(
  token: string,
  activityId: string,
  note = '',
  pointsOverride?: number | null,
  durationMs?: number | null
) {
  return callRpc<{
    ok: boolean;
    code: string;
    message?: string;
    delegate_name?: string;
    kriti_delegate_id?: string;
    points_awarded?: number;
    duration_ms?: number | null;
    unlocked_achievements?: string[];
  }>('award_gamification_activity', {
    p_token: token,
    p_activity_id: activityId,
    p_note: note,
    p_points_override: pointsOverride ?? null,
    p_duration_ms: durationMs ?? null,
  });
}

export function adjustDelegateScore(
  delegateId: string,
  leaderboardCategoryId: string,
  points: number,
  reason: string
) {
  return callRpc<{ ok: boolean; transaction_id: string }>('adjust_delegate_score', {
    p_delegate_id: delegateId,
    p_leaderboard_category_id: leaderboardCategoryId,
    p_points: points,
    p_reason: reason,
  });
}

export interface StampSecretStatus {
  stamp_id: string;
  code_hint: string;
  claim_code_plain?: string;
  updated_at: string;
}

export async function fetchStampSecretStatuses(): Promise<StampSecretStatus[]> {
  const { data, error } = await getSupabaseClient()
    .from('stamp_secrets')
    .select('stamp_id, code_hint, claim_code_plain, updated_at');
  if (error) return [];
  return (data ?? []) as StampSecretStatus[];
}

export function rotateStampClaimCode(stampId: string, newCode: string) {
  return callRpc<{
    ok: boolean;
    code: string;
    message?: string;
    has_code?: boolean;
    code_hint?: string;
    claim_code_plain?: string;
    updated_at?: string;
  }>('rotate_stamp_claim_code', {
    p_stamp_id: stampId,
    p_new_code: newCode,
  });
}

export function claimStampByCode(token: string, code: string) {
  return callRpc<{
    ok: boolean;
    code: string;
    message?: string;
    stamp_id?: string;
    stamp_title?: string;
    rarity?: string;
    unlocked_achievements?: string[];
  }>('claim_stamp_by_code', {
    p_token: token,
    p_code: code,
  });
}

export function setPublicDelegateAvatarStyle(token: string, avatarStyle: 'male' | 'female') {
  return callRpc<{
    ok: boolean;
    code: string;
    message?: string;
    avatar_style?: 'male' | 'female';
  }>('set_public_delegate_avatar_style', {
    p_token: token,
    p_avatar_style: avatarStyle,
  });
}

// Edge Functions
export async function triggerDelegateSync(payload: {
  mode?: 'postgres' | 'api' | 'manual_import';
  records?: unknown[];
  partial?: boolean;
}) {
  if (isSandboxMode) {
    return (await sandboxInvokeFunction('sync-delegates', payload)) as {
      ok: boolean;
      sync_run_id: string;
      imported: number;
      updated: number;
      unchanged: number;
      failed: number;
      reconciliation: number;
      error?: string;
    };
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke('sync-delegates', {
    body: payload,
  });
  if (error) throw new Error(error.message);
  return data as {
    ok: boolean;
    sync_run_id: string;
    imported: number;
    updated: number;
    unchanged: number;
    failed: number;
    reconciliation: number;
    error?: string;
  };
}

export async function invokeAdminStaffOp(payload: Record<string, unknown>) {
  if (isSandboxMode) {
    return await sandboxInvokeFunction('admin-staff-ops', payload);
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke('admin-staff-ops', {
    body: payload,
  });
  if (error) throw new Error(error.message);
  return data;
}

