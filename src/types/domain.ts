export type AppRole =
  | 'delegate'
  | 'hospitality_staff'
  | 'catering_staff'
  | 'attendance_staff'
  | 'gamification_staff'
  | 'admin';

export interface StaffAccount {
  id: string;
  user_id: string | null;
  email?: string | null;
  display_name: string;
  role: AppRole;
  permissions: Record<string, boolean>;
  is_active: boolean;
  created_at: string;
}

export interface PlatformSettings {
  qr_base_domain: string;
  qr_path_prefix: string;
  qr_hash_length: number;
  qr_hash_charset: 'alphanumeric' | 'base64url' | 'hex';
}

export interface EventCatalogItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  venue: string;
  schedule_time: string;
  image_url: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface RegisteredEventItem {
  id?: string;
  name: string;
  category?: string;
}

export interface DelegateRecord {
  id: string;
  external_record_id: string;
  kriti_delegate_id: string;
  full_name: string;
  institution: string;
  public_bio: string;
  avatar_style: string;
  registration_status: string;
  payment_status: string;
  is_food_eligible: boolean;
  registered_events: Array<RegisteredEventItem | string>;
  admin_notes: string;
  reconciliation_status: 'ok' | 'missing_in_source' | 'conflict';
  last_synced_at: string | null;
}

export interface StampItem {
  stamp_id?: string;
  id?: string;
  slug: string;
  title: string;
  description: string;
  icon_key: string;
  image_url?: string | null;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  is_active?: boolean;
  awarded_at?: string;
}

export interface AchievementItem {
  achievement_id?: string;
  id?: string;
  slug: string;
  title: string;
  description: string;
  icon_key: string;
  bonus_points: number;
  rule_type?: string;
  rule_config?: Record<string, unknown>;
  unlocked_at?: string;
}

export interface ClueActivitySummary {
  id: string;
  title: string;
  description: string;
  points: number;
  activity_type: string;
  map_location_id: string | null;
}

export type PublicExperienceResponse =
  | {
      status: 'ACTIVE';
      delegate: {
        kriti_delegate_id: string;
        full_name: string;
        institution: string;
        public_bio: string;
        avatar_style: string;
        registered_events: Array<RegisteredEventItem | string>;
      };
      total_points: number;
      collected_stamps: StampItem[];
      events_catalog?: EventCatalogItem[];
      unlocked_achievements: AchievementItem[];
      clue_activities: ClueActivitySummary[];
    }
  | {
      status: 'CARD_UNASSIGNED';
      card_serial: string;
    }
  | {
      status: 'CARD_REVOKED' | 'CARD_REPLACED' | 'CARD_NOT_FOUND';
    };

export interface LeaderboardEntry {
  rank: number;
  kriti_delegate_id: string;
  full_name: string;
  institution: string;
  total_points: number;
  best_time_ms?: number | null;
  scoring_mode?: 'points' | 'time_asc' | 'time_desc';
  stamp_count: number;
}

export interface MapCategory {
  id: string;
  slug: string;
  label: string;
  color_hex: string;
  default_icon_key: string;
  sort_order: number;
  is_active: boolean;
}

export interface MapLocation {
  id: string;
  category_id: string;
  name: string;
  subtitle: string;
  description: string;
  schedule_info: string;
  latitude: number;
  longitude: number;
  custom_icon_url: string | null;
  is_hotspot: boolean;
  hotspot_badge_text: string;
  is_verified_coordinate: boolean;
  is_active: boolean;
}

export interface CateringContext {
  event_date: string;
  active_event_day: { id: string; label: string; event_date: string } | null;
  meals: Array<{ id: string; slug: string; label: string }>;
  counters: Array<{ id: string; name: string; location_label: string }>;
}

export interface FoodCheckResult {
  status:
    | 'NOT_REDEEMED'
    | 'ALREADY_REDEEMED'
    | 'REDEEMED'
    | 'CONFIRMED_RETRY'
    | 'NOT_ELIGIBLE'
    | 'NO_ACTIVE_EVENT_DAY'
    | 'MEAL_INACTIVE'
    | 'CARD_NOT_FOUND'
    | 'CARD_UNASSIGNED'
    | 'CARD_REVOKED'
    | 'CARD_REPLACED'
    | 'CARD_ACTIVE';
  event_date?: string;
  event_day_label?: string;
  meal_label?: string;
  delegate_name?: string;
  kriti_delegate_id?: string;
  institution?: string;
  redeemed_at?: string;
  redeemed_by_display_name?: string;
  counter_name?: string;
  reason?: string;
}

export interface StaffQrLookupResult {
  found: boolean;
  status?: string;
  card_id?: string;
  card_serial?: string;
  card_status?: 'unassigned' | 'active' | 'revoked' | 'replaced';
  batch_code?: string;
  delegate?: {
    id: string;
    kriti_delegate_id: string;
    full_name: string;
    institution: string;
    registration_status: string;
    payment_status: string;
    is_food_eligible: boolean;
    registered_events: Array<RegisteredEventItem | string>;
  } | null;
}
