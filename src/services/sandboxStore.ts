import type { AppRole } from '../types/domain';
import { sha256Upper } from '../utils/qr';

const STORAGE_KEY = 'kriti_sandbox_state_v7';

export const SANDBOX_SAMPLE_LOCATIONS = [
  {
    id: 'loc-1',
    category_id: 'cat-reg',
    name: 'KMC Registration & Hospitality Desk',
    subtitle: 'Academic Block Foyer',
    description: 'Collect and activate your physical KRITI QR Trainer Pass.',
    schedule_info: '08:00 AM – 06:00 PM IST',
    latitude: 18.00095,
    longitude: 79.59088,
    custom_icon_url: null,
    is_hotspot: false,
    hotspot_badge_text: '',
    is_verified_coordinate: true,
    is_active: true,
  },
  {
    id: 'loc-2',
    category_id: 'cat-food',
    name: 'Main Dining Pavilion (Counter A)',
    subtitle: 'Alumni & Dining Court',
    description: 'Lunch and evening Snacks counter. Keep your QR card ready.',
    schedule_info: 'Lunch 12:30 PM • Snacks 04:30 PM',
    latitude: 17.99947,
    longitude: 79.59084,
    custom_icon_url: null,
    is_hotspot: false,
    hotspot_badge_text: '',
    is_verified_coordinate: true,
    is_active: true,
  },
  {
    id: 'loc-3',
    category_id: 'cat-aud',
    name: 'Kakatiya Auditorium',
    subtitle: 'North Academic Auditorium Wing',
    description: 'Inauguration, National Medical Quiz Finals & Cultural Evening.',
    schedule_info: '09:00 AM – 09:00 PM IST',
    latitude: 18.00222,
    longitude: 79.59153,
    custom_icon_url: null,
    is_hotspot: true,
    hotspot_badge_text: 'Clue Code: KMC2026',
    is_verified_coordinate: true,
    is_active: true,
  },
  {
    id: 'loc-4',
    category_id: 'cat-game',
    name: 'MedQuest Mini-Game Arena',
    subtitle: 'Central Park Roundabout',
    description: 'Scan at game stalls to earn KRITI XP and unlock rare stamps.',
    schedule_info: '10:00 AM – 05:30 PM IST',
    latitude: 18.00052,
    longitude: 79.59064,
    custom_icon_url: null,
    is_hotspot: true,
    hotspot_badge_text: '2x XP Stall',
    is_verified_coordinate: true,
    is_active: true,
  },
  {
    id: 'loc-5',
    category_id: 'cat-work',
    name: 'KMC Skill Center & Simulation Lab',
    subtitle: 'North Academic Skill Block',
    description: 'BLS, Clinical Simulation Labs & Workshop Sessions.',
    schedule_info: '09:00 AM – 05:00 PM IST',
    latitude: 18.00228,
    longitude: 79.59122,
    custom_icon_url: null,
    is_hotspot: false,
    hotspot_badge_text: '',
    is_verified_coordinate: true,
    is_active: true,
  },
];
const AUTH_STORAGE_KEY = 'kriti_sandbox_staff_user_id';
const AUTH_STORAGE_EMAIL_KEY = 'kriti_sandbox_signed_in_email';

function istTodayDate(): string {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(now);
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function uuid(): string {
  return crypto.randomUUID();
}

function randomToken(length = 16, charset: 'alphanumeric' | 'base64url' | 'hex' = 'alphanumeric'): string {
  const safeLen = Math.min(64, Math.max(8, length));
  const bytes = new Uint8Array(safeLen);
  crypto.getRandomValues(bytes);
  if (charset === 'hex') {
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, safeLen);
  }
  if (charset === 'base64url') {
    return btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')
      .slice(0, safeLen);
  }
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export interface SandboxState {
  platform_settings: Array<{
    id: number;
    qr_base_domain: string;
    qr_path_prefix: string;
    qr_hash_length: number;
    qr_hash_charset: 'alphanumeric' | 'base64url' | 'hex';
  }>;
  events: Array<{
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
  }>;
  staff_accounts: Array<{
    id: string;
    user_id: string;
    email: string;
    display_name: string;
    role: AppRole;
    permissions: Record<string, boolean>;
    is_active: boolean;
    created_at: string;
  }>;
  delegates: Array<{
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
    registered_events: Array<{ name: string } | string>;
    admin_notes: string;
    reconciliation_status: 'ok' | 'missing_in_source' | 'conflict';
    source_hash: string;
    last_synced_at: string | null;
  }>;
  qr_cards: Array<{
    id: string;
    card_serial: string;
    token: string;
    batch_code: string;
    status: 'unassigned' | 'active' | 'revoked' | 'replaced';
    delegate_id: string | null;
    assigned_at: string | null;
    revoked_at: string | null;
    created_at: string;
  }>;
  qr_assignment_history: Array<{
    id: string;
    qr_card_id: string;
    delegate_id: string | null;
    action: string;
    actor_user_id: string | null;
    actor_display_name: string;
    reason: string | null;
    created_at: string;
  }>;
  event_days: Array<{ id: string; event_date: string; label: string; is_active: boolean }>;
  meal_categories: Array<{ id: string; slug: string; label: string; sort_order: number; is_active: boolean }>;
  food_counters: Array<{ id: string; name: string; location_label: string; is_active: boolean }>;
  food_redemptions: Array<{
    id: string;
    delegate_id: string;
    event_date: string;
    meal_category_id: string;
    counter_id: string | null;
    counter_name: string;
    status: 'redeemed' | 'voided';
    request_id: string;
    redeemed_at: string;
    redeemed_by_staff_id: string | null;
    redeemed_by_display_name: string;
    void_reason: string | null;
  }>;
  attendance_categories: Array<{ id: string; name: string; description: string; is_active: boolean }>;
  attendance_activities: Array<{
    id: string;
    category_id: string;
    name: string;
    uniqueness_rule: 'once_ever' | 'once_per_day' | 'multiple_allowed';
    is_active: boolean;
  }>;
  attendance_staff_authorizations: Array<{ id: string; staff_user_id: string; activity_id: string }>;
  attendance_records: Array<{
    id: string;
    delegate_id: string;
    activity_id: string | null;
    uniqueness_rule: string;
    recorded_date_ist: string;
    recorded_at: string;
    recorded_by_display_name: string;
  }>;
  map_categories: Array<{
    id: string;
    slug: string;
    label: string;
    color_hex: string;
    default_icon_key: string;
    sort_order: number;
    is_active: boolean;
  }>;
  map_locations: Array<{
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
  }>;
  leaderboard_categories: Array<{
    id: string;
    slug: string;
    label: string;
    description: string;
    scoring_mode: 'points' | 'time_asc' | 'time_desc';
    sort_order: number;
    is_active: boolean;
  }>;
  stamps: Array<{
    id: string;
    slug: string;
    title: string;
    description: string;
    icon_key: string;
    image_url: string | null;
    rarity: 'common' | 'rare' | 'epic' | 'legendary';
    is_active: boolean;
  }>;
  stamp_secrets: Array<{
    stamp_id: string;
    claim_code_hash: string;
    code_hint: string;
    claim_code_plain?: string;
    rotated_by: string;
    updated_at: string;
  }>;
  achievements: Array<{
    id: string;
    slug: string;
    title: string;
    description: string;
    icon_key: string;
    bonus_points: number;
    rule_type: 'manual' | 'min_points' | 'min_stamps';
    rule_config: Record<string, number>;
    is_active: boolean;
  }>;
  gamification_activities: Array<{
    id: string;
    leaderboard_category_id: string;
    stamp_id: string | null;
    map_location_id: string | null;
    title: string;
    description: string;
    activity_type: string;
    points: number;
    scoring_mode: 'points' | 'time_asc' | 'time_desc';
    repeatability: 'once' | 'once_per_day' | 'unlimited';
    issuance_mode: 'staff_scan' | 'clue_code';
    clue_secret_hash: string | null;
    is_active: boolean;
  }>;
  score_transactions: Array<{
    id: string;
    delegate_id: string;
    leaderboard_category_id: string;
    activity_id: string | null;
    points: number;
    duration_ms?: number | null;
    transaction_type: string;
    repeat_guard_key: string | null;
    recorded_date_ist: string;
    reason: string;
    awarded_by_display_name: string;
    created_at: string;
  }>;
  delegate_stamps: Array<{
    id: string;
    delegate_id: string;
    stamp_id: string;
    awarded_at: string;
    awarded_by_display_name: string;
  }>;
  delegate_achievements: Array<{
    id: string;
    delegate_id: string;
    achievement_id: string;
    unlocked_at: string;
  }>;
  sync_runs: Array<{
    id: string;
    initiated_by_display_name: string;
    source_mode: string;
    status: string;
    imported_count: number;
    updated_count: number;
    unchanged_count: number;
    failed_count: number;
    reconciliation_count: number;
    error_summary: string | null;
    started_at: string;
  }>;
  audit_logs: Array<{
    id: string;
    actor_display_name: string;
    action_type: string;
    entity_type: string;
    entity_id: string | null;
    payload: Record<string, unknown>;
    created_at: string;
  }>;
  qr_seq: number;
  sync_toggle: number;
}

function createInitialState(): SandboxState {
  const today = istTodayDate();
  const nowIso = new Date().toISOString();

  const adminUid = 'staff-admin-1';
  const hospUid = 'staff-hosp-1';
  const catUid = 'staff-cat-1';
  const attUid = 'staff-att-1';

  const d1 = 'del-1';
  const d2 = 'del-2';
  const d3 = 'del-3';
  const d4 = 'del-4';

  const lunchId = 'meal-lunch';
  const snacksId = 'meal-snacks';

  const catReg = 'mcat-reg';
  const catFood = 'mcat-food';
  const catAud = 'mcat-aud';
  const catWork = 'mcat-work';
  const catGame = 'mcat-game';
  const catMed = 'mcat-med';

  const lbOverall = 'lb-overall';
  const lbMini = 'lb-mini';
  const lbHunt = 'lb-hunt';

  const stPioneer = 'st-pioneer';
  const stQuiz = 'st-quiz';
  const stExplorer = 'st-explorer';

  const actCatSci = 'acat-sci';
  const actCatWork = 'acat-work';
  const actKeynote = 'aact-keynote';
  const actWorkshop = 'aact-workshop';

  // SHA-256 of "KMC2026"
  const kmc2026Hash = 'a4af2e972dc7661296c27c4f29773335e8437f6968498b036371fcd70d926315';

  return {
    platform_settings: [
      {
        id: 1,
        qr_base_domain: 'https://kritikmc.com',
        qr_path_prefix: '',
        qr_hash_length: 16,
        qr_hash_charset: 'alphanumeric',
      },
    ],
    events: [
      {
        id: 'evt-1',
        slug: 'national-medical-quiz',
        title: 'National Medical Quiz',
        description: 'Inter-collegiate clinical & pre-clinical quiz finals',
        category: 'Scientific',
        venue: 'Kakatiya Auditorium',
        schedule_time: 'Day 1 • 11:00 AM',
        image_url: null,
        sort_order: 1,
        is_active: true,
      },
      {
        id: 'evt-2',
        slug: 'trauma-suturing-workshop',
        title: 'Trauma & Suturing Workshop',
        description: 'Hands-on surgical knots and emergency airway station',
        category: 'Workshop',
        venue: 'Skill Lab Block',
        schedule_time: 'Day 1 • 02:30 PM',
        image_url: null,
        sort_order: 2,
        is_active: true,
      },
      {
        id: 'evt-3',
        slug: 'clinical-case-presentation',
        title: 'Clinical Case Presentation',
        description: 'UG clinical case presentations judged by faculty panel',
        category: 'Scientific',
        venue: 'Lecture Hall 2',
        schedule_time: 'Day 2 • 10:00 AM',
        image_url: null,
        sort_order: 3,
        is_active: true,
      },
      {
        id: 'evt-4',
        slug: 'cultural-night',
        title: 'Cultural Night',
        description: 'Music, choreography & spotlight evening showcase',
        category: 'Cultural',
        venue: 'Main Stage Lawn',
        schedule_time: 'Day 2 • 06:30 PM',
        image_url: null,
        sort_order: 4,
        is_active: true,
      },
    ],
    staff_accounts: [
      {
        id: 'sa-1',
        user_id: adminUid,
        email: 'admin@kritimc.com',
        display_name: 'Dr. Kavya (Admin)',
        role: 'admin',
        permissions: { can_award_gamification: true },
        is_active: true,
        created_at: nowIso,
      },
      {
        id: 'sa-2',
        user_id: hospUid,
        email: 'hospitality@kritimc.com',
        display_name: 'Hospitality Desk 1',
        role: 'hospitality_staff',
        permissions: { can_award_gamification: true },
        is_active: true,
        created_at: nowIso,
      },
      {
        id: 'sa-3',
        user_id: catUid,
        email: 'catering@kritimc.com',
        display_name: 'Catering Counter A',
        role: 'catering_staff',
        permissions: {},
        is_active: true,
        created_at: nowIso,
      },
      {
        id: 'sa-4',
        user_id: attUid,
        email: 'attendance@kritimc.com',
        display_name: 'Attendance Desk 1',
        role: 'attendance_staff',
        permissions: {},
        is_active: true,
        created_at: nowIso,
      },
      {
        id: 'sa-5',
        user_id: 'staff-game-1',
        email: 'gamification@kritimc.com',
        display_name: 'Game Stall Lead',
        role: 'gamification_staff',
        permissions: { can_award_gamification: true },
        is_active: true,
        created_at: nowIso,
      },
    ],
    delegates: [
      {
        id: d1,
        external_record_id: 'REG-1001',
        kriti_delegate_id: 'KRITI-2026-001',
        full_name: 'Dr. Ananya Sharma',
        institution: 'Kakatiya Medical College, Warangal',
        public_bio: 'Final year MBBS • Quiz & Emergency Med Track',
        avatar_style: 'classic',
        registration_status: 'confirmed',
        payment_status: 'paid',
        is_food_eligible: true,
        registered_events: ['National Medical Quiz', 'Trauma & Suturing Workshop'],
        admin_notes: '',
        reconciliation_status: 'ok',
        source_hash: 'init-1',
        last_synced_at: nowIso,
      },
      {
        id: d2,
        external_record_id: 'REG-1002',
        kriti_delegate_id: 'KRITI-2026-002',
        full_name: 'Rohan Verma',
        institution: 'Osmania Medical College, Hyderabad',
        public_bio: '3rd Year MBBS • Case Presentation',
        avatar_style: 'classic',
        registration_status: 'confirmed',
        payment_status: 'paid',
        is_food_eligible: true,
        registered_events: ['Clinical Case Presentation', 'ECG Bootcamp'],
        admin_notes: '',
        reconciliation_status: 'ok',
        source_hash: 'init-2',
        last_synced_at: nowIso,
      },
      {
        id: d3,
        external_record_id: 'REG-1003',
        kriti_delegate_id: 'KRITI-2026-003',
        full_name: 'Priya Reddy',
        institution: 'Gandhi Medical College, Secunderabad',
        public_bio: 'Unassigned pass — test Hospitality assignment',
        avatar_style: 'classic',
        registration_status: 'confirmed',
        payment_status: 'paid',
        is_food_eligible: true,
        registered_events: ['Paper Presentation'],
        admin_notes: 'Needs card assignment at Hospitality',
        reconciliation_status: 'ok',
        source_hash: 'init-3',
        last_synced_at: nowIso,
      },
      {
        id: d4,
        external_record_id: 'REG-1004',
        kriti_delegate_id: 'KRITI-2026-004',
        full_name: 'Vikram Nair',
        institution: 'Mamata Medical College, Khammam',
        public_bio: 'Payment pending — test food ineligibility',
        avatar_style: 'classic',
        registration_status: 'pending',
        payment_status: 'unpaid',
        is_food_eligible: false,
        registered_events: ['Cultural Night'],
        admin_notes: '',
        reconciliation_status: 'ok',
        source_hash: 'init-4',
        last_synced_at: nowIso,
      },
    ],
    qr_cards: [
      {
        id: 'qr-1',
        card_serial: 'KR-KMC26-00001',
        token: 'KRITI_DEMO_ANANYA',
        batch_code: 'KMC26',
        status: 'active',
        delegate_id: d1,
        assigned_at: nowIso,
        revoked_at: null,
        created_at: nowIso,
      },
      {
        id: 'qr-2',
        card_serial: 'KR-KMC26-00002',
        token: 'KRITI_DEMO_ROHAN',
        batch_code: 'KMC26',
        status: 'active',
        delegate_id: d2,
        assigned_at: nowIso,
        revoked_at: null,
        created_at: nowIso,
      },
      {
        id: 'qr-3',
        card_serial: 'KR-KMC26-00003',
        token: 'KRITI_DEMO_VIKRAM',
        batch_code: 'KMC26',
        status: 'active',
        delegate_id: d4,
        assigned_at: nowIso,
        revoked_at: null,
        created_at: nowIso,
      },
      {
        id: 'qr-4',
        card_serial: 'KR-KMC26-00004',
        token: 'KRITI_UNASSIGNED_01',
        batch_code: 'KMC26',
        status: 'unassigned',
        delegate_id: null,
        assigned_at: null,
        revoked_at: null,
        created_at: nowIso,
      },
      {
        id: 'qr-5',
        card_serial: 'KR-KMC26-00005',
        token: 'KRITI_UNASSIGNED_02',
        batch_code: 'KMC26',
        status: 'unassigned',
        delegate_id: null,
        assigned_at: null,
        revoked_at: null,
        created_at: nowIso,
      },
    ],
    qr_assignment_history: [
      {
        id: 'qrh-1',
        qr_card_id: 'qr-1',
        delegate_id: d1,
        action: 'assigned',
        actor_user_id: hospUid,
        actor_display_name: 'Hospitality Desk 1',
        reason: 'Initial sandbox check-in',
        created_at: nowIso,
      },
    ],
    event_days: [
      { id: 'day-1', event_date: today, label: 'Day 1 — Inauguration (Today)', is_active: true },
      { id: 'day-2', event_date: addDays(today, 1), label: 'Day 2 — Scientific & Cultural', is_active: true },
      { id: 'day-3', event_date: addDays(today, 2), label: 'Day 3 — Valedictory', is_active: true },
    ],
    meal_categories: [
      { id: lunchId, slug: 'lunch', label: 'Lunch', sort_order: 1, is_active: true },
      { id: snacksId, slug: 'snacks', label: 'Snacks', sort_order: 2, is_active: true },
    ],
    food_counters: [
      { id: 'cnt-1', name: 'Counter A — Main Dining Hall', location_label: 'Main Pavilion', is_active: true },
      { id: 'cnt-2', name: 'Counter B — Delegates Lawn', location_label: 'Central Lawn', is_active: true },
    ],
    food_redemptions: [],
    attendance_categories: [
      { id: actCatSci, name: 'Scientific Sessions', description: 'Keynotes & quizzes', is_active: true },
      { id: actCatWork, name: 'Workshops', description: 'Clinical skill stations', is_active: true },
    ],
    attendance_activities: [
      { id: actKeynote, category_id: actCatSci, name: 'Inaugural Keynote', uniqueness_rule: 'once_ever', is_active: true },
      { id: actWorkshop, category_id: actCatWork, name: 'Trauma & Suturing Workshop', uniqueness_rule: 'once_per_day', is_active: true },
    ],
    attendance_staff_authorizations: [
      { id: 'asa-1', staff_user_id: attUid, activity_id: actKeynote },
      { id: 'asa-2', staff_user_id: attUid, activity_id: actWorkshop },
    ],
    attendance_records: [],
    map_categories: [
      { id: catReg, slug: 'registration', label: 'Registration', color_hex: '#38bdf8', default_icon_key: 'badge-check', sort_order: 1, is_active: true },
      { id: catFood, slug: 'food', label: 'Food Counters', color_hex: '#f59e0b', default_icon_key: 'utensils', sort_order: 2, is_active: true },
      { id: catAud, slug: 'auditorium', label: 'Auditorium', color_hex: '#a855f7', default_icon_key: 'mic', sort_order: 3, is_active: true },
      { id: catWork, slug: 'workshop', label: 'Workshop Venues', color_hex: '#10b981', default_icon_key: 'stethoscope', sort_order: 4, is_active: true },
      { id: catGame, slug: 'game_stall', label: 'Game Stalls', color_hex: '#ec4899', default_icon_key: 'gamepad', sort_order: 5, is_active: true },
      { id: catMed, slug: 'medical', label: 'Medical Assistance', color_hex: '#ef4444', default_icon_key: 'cross', sort_order: 6, is_active: true },
    ],
    map_locations: [],
    leaderboard_categories: [
      { id: lbOverall, slug: 'overall', label: 'Overall KRITI Leaderboard', description: 'Combined XP', scoring_mode: 'points', sort_order: 1, is_active: true },
      { id: lbMini, slug: 'mini-games', label: 'Mini-Game Leaderboard', description: 'Stall points', scoring_mode: 'points', sort_order: 2, is_active: true },
      { id: 'lb-speed', slug: 'speed-trials', label: 'Timed Trials (Fastest Time)', description: 'Ranked by fastest completion time', scoring_mode: 'time_asc', sort_order: 3, is_active: true },
      { id: lbHunt, slug: 'treasure-hunt', label: 'KMC Treasure Hunt', description: 'Hotspot clues', scoring_mode: 'points', sort_order: 4, is_active: true },
    ],
    stamps: [
      { id: stPioneer, slug: 'kmc-pioneer', title: 'KMC Pioneer', description: 'Checked in at KMC', icon_key: 'compass', image_url: null, rarity: 'common', is_active: true },
      { id: stQuiz, slug: 'quiz-challenger', title: 'Quiz Challenger', description: 'Played a MedQuest mini-game', icon_key: 'zap', image_url: null, rarity: 'rare', is_active: true },
      { id: stExplorer, slug: 'campus-explorer', title: 'Campus Explorer', description: 'Solved a KMC Hotspot Clue', icon_key: 'map', image_url: null, rarity: 'epic', is_active: true },
    ],
    stamp_secrets: [
      {
        stamp_id: stExplorer,
        claim_code_hash: kmc2026Hash,
        code_hint: '••••2026',
        claim_code_plain: 'KMC2026',
        rotated_by: 'System',
        updated_at: nowIso,
      },
    ],
    achievements: [
      { id: 'ach-1', slug: 'first-steps', title: 'First Steps at KMC', description: 'Earned at least 25 KRITI XP', icon_key: 'sparkles', bonus_points: 10, rule_type: 'min_points', rule_config: { min_points: 25 }, is_active: true },
      { id: 'ach-2', slug: 'stamp-collector', title: 'Stamp Collector', description: 'Collected 3 festival stamps', icon_key: 'award', bonus_points: 30, rule_type: 'min_stamps', rule_config: { min_stamps: 3 }, is_active: true },
    ],
    gamification_activities: [
      {
        id: 'gact-1',
        leaderboard_category_id: lbMini,
        stamp_id: stQuiz,
        map_location_id: null,
        title: 'MedQuest Rapid Fire Stall',
        description: 'Complete 60s clinical trivia at the lawn stall',
        activity_type: 'game_stall',
        points: 30,
        scoring_mode: 'points',
        repeatability: 'once',
        issuance_mode: 'staff_scan',
        clue_secret_hash: null,
        is_active: true,
      },
      {
        id: 'gact-3',
        leaderboard_category_id: 'lb-speed',
        stamp_id: stQuiz,
        map_location_id: null,
        title: 'Surgical Knot Speed Run (Timed)',
        description: 'Fastest accurate surgical knot tie wins',
        activity_type: 'game_stall',
        points: 25,
        scoring_mode: 'time_asc',
        repeatability: 'once_per_day',
        issuance_mode: 'staff_scan',
        clue_secret_hash: null,
        is_active: true,
      },
      {
        id: 'gact-2',
        leaderboard_category_id: lbHunt,
        stamp_id: stExplorer,
        map_location_id: null,
        title: 'Auditorium Heritage Clue',
        description: 'Find the clue code posted at Kakatiya Auditorium (hint: KMC2026)',
        activity_type: 'treasure_hunt',
        points: 40,
        scoring_mode: 'points',
        repeatability: 'once',
        issuance_mode: 'clue_code',
        clue_secret_hash: kmc2026Hash,
        is_active: true,
      },
    ],
    score_transactions: [
      {
        id: 'stx-1',
        delegate_id: d1,
        leaderboard_category_id: lbOverall,
        activity_id: null,
        points: 20,
        transaction_type: 'activity_award',
        repeat_guard_key: null,
        recorded_date_ist: today,
        reason: 'Early Check-In Bonus',
        awarded_by_display_name: 'Hospitality Desk 1',
        created_at: nowIso,
      },
      {
        id: 'stx-2',
        delegate_id: d2,
        leaderboard_category_id: lbOverall,
        activity_id: null,
        points: 15,
        transaction_type: 'activity_award',
        repeat_guard_key: null,
        recorded_date_ist: today,
        reason: 'Registration Check-In',
        awarded_by_display_name: 'Hospitality Desk 1',
        created_at: nowIso,
      },
    ],
    delegate_stamps: [
      {
        id: 'ds-1',
        delegate_id: d1,
        stamp_id: stPioneer,
        awarded_at: nowIso,
        awarded_by_display_name: 'Hospitality Desk 1',
      },
    ],
    delegate_achievements: [],
    sync_runs: [],
    audit_logs: [
      {
        id: 'aud-1',
        actor_display_name: 'System',
        action_type: 'SANDBOX_INIT',
        entity_type: 'platform',
        entity_id: 'sandbox',
        payload: { message: 'Local sandbox initialized with sample KRITI data' },
        created_at: nowIso,
      },
    ],
    qr_seq: 6,
    sync_toggle: 0,
  };
}

export function loadSandboxState(): SandboxState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SandboxState;
      // Upgrade legacy mismatched hash or missing plain code on cached KMC2026 seed entries
      const legacyHash = '4a22325782d8968153087e45d4072b47c80d6b385a6f20e21704d01fc47a748b';
      const validHash = 'a4af2e972dc7661296c27c4f29773335e8437f6968498b036371fcd70d926315';
      if (Array.isArray(parsed.stamp_secrets)) {
        for (const sec of parsed.stamp_secrets) {
          if (sec.claim_code_hash === legacyHash) {
            sec.claim_code_hash = validHash;
            sec.claim_code_plain = 'KMC2026';
          } else if (!sec.claim_code_plain && sec.claim_code_hash === validHash) {
            sec.claim_code_plain = 'KMC2026';
          }
        }
      }
      if (Array.isArray(parsed.gamification_activities)) {
        for (const act of parsed.gamification_activities) {
          if (act.clue_secret_hash === legacyHash) {
            act.clue_secret_hash = validHash;
          }
        }
      }
      return parsed;
    }
  } catch {
    // ignore corrupt storage
  }
  const init = createInitialState();
  saveSandboxState(init);
  return init;
}

export function saveSandboxState(state: SandboxState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function resetSandboxState(): SandboxState {
  const init = createInitialState();
  saveSandboxState(init);
  return init;
}

export function getSandboxCurrentStaffUserId(): string | null {
  return localStorage.getItem(AUTH_STORAGE_KEY);
}

export function setSandboxCurrentStaffUserId(userId: string | null): void {
  if (userId) localStorage.setItem(AUTH_STORAGE_KEY, userId);
  else localStorage.removeItem(AUTH_STORAGE_KEY);
}

export function getSandboxSignedInEmail(): string | null {
  return localStorage.getItem(AUTH_STORAGE_EMAIL_KEY);
}

export function setSandboxSignedInEmail(email: string | null): void {
  if (email) localStorage.setItem(AUTH_STORAGE_EMAIL_KEY, email);
  else localStorage.removeItem(AUTH_STORAGE_EMAIL_KEY);
}

function getCurrentStaff(state: SandboxState) {
  const uid = getSandboxCurrentStaffUserId();
  return state.staff_accounts.find((s) => s.user_id === uid && s.is_active) ?? null;
}

function evaluateAchievements(state: SandboxState, delegateId: string): string[] {
  const totalPoints = state.score_transactions
    .filter((t) => t.delegate_id === delegateId)
    .reduce((sum, t) => sum + t.points, 0);
  const stampCount = state.delegate_stamps.filter((s) => s.delegate_id === delegateId).length;
  const defaultCat = state.leaderboard_categories[0]?.id;
  const unlocked: string[] = [];

  for (const ach of state.achievements) {
    if (!ach.is_active) continue;
    const already = state.delegate_achievements.some(
      (da) => da.delegate_id === delegateId && da.achievement_id === ach.id
    );
    if (already) continue;

    let earned = false;
    if (ach.rule_type === 'min_points' && totalPoints >= (ach.rule_config.min_points ?? 999999)) {
      earned = true;
    } else if (ach.rule_type === 'min_stamps' && stampCount >= (ach.rule_config.min_stamps ?? 999999)) {
      earned = true;
    }

    if (earned) {
      state.delegate_achievements.push({
        id: uuid(),
        delegate_id: delegateId,
        achievement_id: ach.id,
        unlocked_at: new Date().toISOString(),
      });
      unlocked.push(ach.title);
      if (ach.bonus_points > 0 && defaultCat) {
        state.score_transactions.push({
          id: uuid(),
          delegate_id: delegateId,
          leaderboard_category_id: defaultCat,
          activity_id: null,
          points: ach.bonus_points,
          transaction_type: 'achievement_bonus',
          repeat_guard_key: null,
          recorded_date_ist: istTodayDate(),
          reason: `Achievement unlocked: ${ach.title}`,
          awarded_by_display_name: 'System',
          created_at: new Date().toISOString(),
        });
      }
    }
  }
  return unlocked;
}

function appendAudit(
  state: SandboxState,
  actionType: string,
  entityType: string,
  entityId: string | null,
  payload: Record<string, unknown>,
  actorName?: string
) {
  const staff = getCurrentStaff(state);
  state.audit_logs.unshift({
    id: uuid(),
    actor_display_name: actorName ?? staff?.display_name ?? 'System',
    action_type: actionType,
    entity_type: entityType,
    entity_id: entityId,
    payload,
    created_at: new Date().toISOString(),
  });
}

// ============================================================================
// Sandbox RPC & Edge Function Handlers
// ============================================================================

export async function sandboxRpc(fnName: string, params: Record<string, unknown> = {}): Promise<unknown> {
  const state = loadSandboxState();
  const staff = getCurrentStaff(state);
  const today = istTodayDate();

  switch (fnName) {
    case 'get_public_delegate_experience': {
      const token = String(params.p_token ?? '').trim();
      const card = state.qr_cards.find((c) => c.token === token);
      if (!card) return { status: 'CARD_NOT_FOUND' };
      if (card.status === 'unassigned') return { status: 'CARD_UNASSIGNED', card_serial: card.card_serial };
      if (card.status === 'revoked') return { status: 'CARD_REVOKED' };
      if (card.status === 'replaced') return { status: 'CARD_REPLACED' };

      const del = state.delegates.find((d) => d.id === card.delegate_id);
      if (!del) return { status: 'CARD_NOT_FOUND' };

      const total_points = state.score_transactions
        .filter((t) => t.delegate_id === del.id)
        .reduce((s, t) => s + t.points, 0);

      const collected_stamps = state.delegate_stamps
        .filter((ds) => ds.delegate_id === del.id)
        .map((ds) => {
          const st = state.stamps.find((x) => x.id === ds.stamp_id)!;
          return {
            stamp_id: st.id,
            slug: st.slug,
            title: st.title,
            description: st.description,
            icon_key: st.icon_key,
            image_url: st.image_url,
            rarity: st.rarity,
            awarded_at: ds.awarded_at,
          };
        });

      const unlocked_achievements = state.delegate_achievements
        .filter((da) => da.delegate_id === del.id)
        .map((da) => {
          const a = state.achievements.find((x) => x.id === da.achievement_id)!;
          return {
            achievement_id: a.id,
            slug: a.slug,
            title: a.title,
            description: a.description,
            icon_key: a.icon_key,
            bonus_points: a.bonus_points,
            unlocked_at: da.unlocked_at,
          };
        });

      const clue_activities = state.gamification_activities
        .filter((g) => g.is_active && g.issuance_mode === 'clue_code')
        .map((g) => ({
          id: g.id,
          title: g.title,
          description: g.description,
          points: g.points,
          activity_type: g.activity_type,
          map_location_id: g.map_location_id,
        }));

      const events_catalog = state.events
        .filter((e) => e.is_active)
        .sort((a, b) => a.sort_order - b.sort_order);

      return {
        status: 'ACTIVE',
        delegate: {
          kriti_delegate_id: del.kriti_delegate_id,
          full_name: del.full_name,
          institution: del.institution,
          public_bio: del.public_bio,
          avatar_style: del.avatar_style,
          registered_events: del.registered_events,
        },
        total_points,
        collected_stamps,
        events_catalog,
        unlocked_achievements,
        clue_activities,
      };
    }

    case 'get_public_leaderboard': {
      const catSlug = params.p_category_slug ? String(params.p_category_slug) : null;
      const cat = catSlug ? state.leaderboard_categories.find((c) => c.slug === catSlug) : null;
      const mode = cat?.scoring_mode ?? 'points';
      const rows = state.delegates
        .map((d) => {
          const matchingTx = state.score_transactions.filter(
            (t) =>
              t.delegate_id === d.id &&
              (!cat || catSlug === 'overall' || t.leaderboard_category_id === cat.id)
          );
          const pts = matchingTx.reduce((s, t) => s + t.points, 0);
          const times = matchingTx
            .map((t) => t.duration_ms)
            .filter((v): v is number => typeof v === 'number' && v > 0);
          const best_time_ms =
            mode === 'time_asc' && times.length > 0
              ? Math.min(...times)
              : mode === 'time_desc' && times.length > 0
              ? Math.max(...times)
              : null;
          const stamps = state.delegate_stamps.filter((ds) => ds.delegate_id === d.id).length;
          return {
            kriti_delegate_id: d.kriti_delegate_id,
            full_name: d.full_name,
            institution: d.institution,
            total_points: pts,
            best_time_ms,
            scoring_mode: mode,
            stamp_count: stamps,
          };
        })
        .filter((r) => r.total_points > 0 || r.best_time_ms !== null || r.stamp_count > 0)
        .sort((a, b) => {
          if (mode === 'time_asc') {
            return (a.best_time_ms ?? 999999999) - (b.best_time_ms ?? 999999999) || b.total_points - a.total_points;
          }
          if (mode === 'time_desc') {
            return (b.best_time_ms ?? 0) - (a.best_time_ms ?? 0) || b.total_points - a.total_points;
          }
          return b.total_points - a.total_points || b.stamp_count - a.stamp_count;
        })
        .map((r, i) => ({ rank: i + 1, ...r }));
      return rows;
    }

    case 'claim_hotspot_clue': {
      const token = String(params.p_token ?? '').trim();
      const actId = String(params.p_activity_id ?? '');
      const code = String(params.p_clue_code ?? '');
      const act = state.gamification_activities.find(
        (g) => g.id === actId && g.is_active && g.issuance_mode === 'clue_code'
      );
      if (!act) return { ok: false, code: 'CLUE_NOT_FOUND', message: 'Activity does not accept clue codes' };
      const hash = await sha256Upper(code);
      if (act.clue_secret_hash !== hash) {
        return { ok: false, code: 'INVALID_CLUE', message: 'Incorrect clue code (try KMC2026)' };
      }
      const card = state.qr_cards.find((c) => c.token === token && c.status === 'active');
      if (!card || !card.delegate_id) return { ok: false, code: 'CARD_INVALID', message: 'Active pass required' };

      const guard = act.repeatability === 'once_per_day' ? today : 'ONCE';
      const dup = state.score_transactions.some(
        (t) => t.delegate_id === card.delegate_id && t.activity_id === act.id && t.repeat_guard_key === guard
      );
      if (dup) return { ok: false, code: 'ALREADY_CLAIMED', message: 'Already claimed!' };

      state.score_transactions.push({
        id: uuid(),
        delegate_id: card.delegate_id,
        leaderboard_category_id: act.leaderboard_category_id,
        activity_id: act.id,
        points: act.points,
        transaction_type: 'activity_award',
        repeat_guard_key: guard,
        recorded_date_ist: today,
        reason: `Clue claim: ${act.title}`,
        awarded_by_display_name: 'Hotspot Verification',
        created_at: new Date().toISOString(),
      });
      if (act.stamp_id && !state.delegate_stamps.some((s) => s.delegate_id === card.delegate_id && s.stamp_id === act.stamp_id)) {
        state.delegate_stamps.push({
          id: uuid(),
          delegate_id: card.delegate_id,
          stamp_id: act.stamp_id,
          awarded_at: new Date().toISOString(),
          awarded_by_display_name: 'Hotspot Verification',
        });
      }
      const unlocked = evaluateAchievements(state, card.delegate_id);
      saveSandboxState(state);
      return { ok: true, code: 'CLAIMED', points_awarded: act.points, unlocked_achievements: unlocked };
    }

    case 'search_unassigned_qr_cards': {
      if (!staff) throw new Error('Unauthorized: staff session required');
      const q = String(params.p_query ?? '').trim().toLowerCase();
      const lim = Number(params.p_limit ?? 30);
      return state.qr_cards
        .filter(
          (c) =>
            c.status === 'unassigned' &&
            (!q ||
              c.card_serial.toLowerCase().includes(q) ||
              c.token.toLowerCase().includes(q) ||
              c.batch_code.toLowerCase().includes(q))
        )
        .slice(0, lim);
    }

    case 'lookup_qr_for_staff': {
      if (!staff) throw new Error('Unauthorized: active staff session required');
      const token = String(params.p_token ?? '').trim();
      const card = state.qr_cards.find((c) => c.token === token);
      if (!card) return { found: false, status: 'CARD_NOT_FOUND' };
      const del = card.delegate_id ? state.delegates.find((d) => d.id === card.delegate_id) ?? null : null;
      return {
        found: true,
        card_id: card.id,
        card_serial: card.card_serial,
        card_status: card.status,
        batch_code: card.batch_code,
        delegate: del,
      };
    }

    case 'bulk_generate_qr_cards': {
      const count = Number(params.p_count ?? 10);
      const batch = String(params.p_batch_code ?? 'BATCH').trim() || 'BATCH';
      const settings = state.platform_settings[0];
      const hashLen = params.p_hash_length ? Number(params.p_hash_length) : (settings?.qr_hash_length ?? 16);
      const charset = settings?.qr_hash_charset ?? 'alphanumeric';
      const created = [];
      for (let i = 0; i < count; i++) {
        const serial = `KR-${batch.slice(0, 6).toUpperCase()}-${String(state.qr_seq++).padStart(5, '0')}`;
        const card = {
          id: uuid(),
          card_serial: serial,
          token: randomToken(hashLen, charset),
          batch_code: batch,
          status: 'unassigned' as const,
          delegate_id: null,
          assigned_at: null,
          revoked_at: null,
          created_at: new Date().toISOString(),
        };
        state.qr_cards.unshift(card);
        state.qr_assignment_history.unshift({
          id: uuid(),
          qr_card_id: card.id,
          delegate_id: null,
          action: 'generated',
          actor_user_id: staff?.user_id ?? null,
          actor_display_name: staff?.display_name ?? 'Admin',
          reason: null,
          created_at: card.created_at,
        });
        created.push(card);
      }
      appendAudit(state, 'QR_BULK_GENERATE', 'qr_batch', batch, { count, batch_code: batch });
      saveSandboxState(state);
      return created;
    }

    case 'assign_qr_card': {
      const token = String(params.p_token ?? '').trim();
      const delegateId = String(params.p_delegate_id ?? '');
      const del = state.delegates.find((d) => d.id === delegateId);
      if (!del) return { ok: false, code: 'DELEGATE_NOT_FOUND', message: 'Delegate not found' };
      const card = state.qr_cards.find((c) => c.token === token);
      if (!card) return { ok: false, code: 'CARD_NOT_FOUND', message: 'QR card not found' };
      if (card.status !== 'unassigned') {
        return { ok: false, code: 'CARD_NOT_UNASSIGNED', message: `Card is ${card.status}` };
      }
      const existing = state.qr_cards.find((c) => c.delegate_id === delegateId && c.status === 'active');
      if (existing) {
        return {
          ok: false,
          code: 'DELEGATE_ALREADY_HAS_ACTIVE_CARD',
          message: `Delegate already has active card ${existing.card_serial}. Use Replace Card instead.`,
        };
      }
      card.status = 'active';
      card.delegate_id = delegateId;
      card.assigned_at = new Date().toISOString();
      state.qr_assignment_history.unshift({
        id: uuid(),
        qr_card_id: card.id,
        delegate_id: delegateId,
        action: 'assigned',
        actor_user_id: staff?.user_id ?? null,
        actor_display_name: staff?.display_name ?? 'Staff',
        reason: null,
        created_at: new Date().toISOString(),
      });
      appendAudit(state, 'QR_ASSIGN', 'qr_card', card.id, { card_serial: card.card_serial, kriti_delegate_id: del.kriti_delegate_id });
      saveSandboxState(state);
      return { ok: true, code: 'ASSIGNED', card_serial: card.card_serial };
    }

    case 'replace_qr_card': {
      const delegateId = String(params.p_delegate_id ?? '');
      const newToken = String(params.p_new_token ?? '').trim();
      const reason = String(params.p_reason ?? 'Replaced');
      const del = state.delegates.find((d) => d.id === delegateId);
      if (!del) return { ok: false, code: 'DELEGATE_NOT_FOUND', message: 'Delegate not found' };
      const newCard = state.qr_cards.find((c) => c.token === newToken);
      if (!newCard || newCard.status !== 'unassigned') {
        return { ok: false, code: 'NEW_CARD_NOT_UNASSIGNED', message: 'Replacement card must be unassigned' };
      }
      const oldCard = state.qr_cards.find((c) => c.delegate_id === delegateId && c.status === 'active');
      if (oldCard) {
        oldCard.status = 'replaced';
        oldCard.revoked_at = new Date().toISOString();
        state.qr_assignment_history.unshift({
          id: uuid(),
          qr_card_id: oldCard.id,
          delegate_id: delegateId,
          action: 'replaced',
          actor_user_id: staff?.user_id ?? null,
          actor_display_name: staff?.display_name ?? 'Staff',
          reason,
          created_at: new Date().toISOString(),
        });
      }
      newCard.status = 'active';
      newCard.delegate_id = delegateId;
      newCard.assigned_at = new Date().toISOString();
      state.qr_assignment_history.unshift({
        id: uuid(),
        qr_card_id: newCard.id,
        delegate_id: delegateId,
        action: 'assigned',
        actor_user_id: staff?.user_id ?? null,
        actor_display_name: staff?.display_name ?? 'Staff',
        reason,
        created_at: new Date().toISOString(),
      });
      appendAudit(state, 'QR_REPLACE', 'delegate', delegateId, { old: oldCard?.card_serial, new: newCard.card_serial, reason });
      saveSandboxState(state);
      return { ok: true, code: 'REPLACED', old_card_serial: oldCard?.card_serial, new_card_serial: newCard.card_serial };
    }

    case 'revoke_qr_card': {
      const token = String(params.p_token ?? '').trim();
      const reason = String(params.p_reason ?? 'Revoked');
      const card = state.qr_cards.find((c) => c.token === token);
      if (!card) return { ok: false, code: 'CARD_NOT_FOUND', message: 'Card not found' };
      card.status = 'revoked';
      card.revoked_at = new Date().toISOString();
      state.qr_assignment_history.unshift({
        id: uuid(),
        qr_card_id: card.id,
        delegate_id: card.delegate_id,
        action: 'revoked',
        actor_user_id: staff?.user_id ?? null,
        actor_display_name: staff?.display_name ?? 'Staff',
        reason,
        created_at: new Date().toISOString(),
      });
      appendAudit(state, 'QR_REVOKE', 'qr_card', card.id, { card_serial: card.card_serial, reason });
      saveSandboxState(state);
      return { ok: true, code: 'REVOKED', card_serial: card.card_serial };
    }

    case 'get_catering_context': {
      const activeDay = state.event_days.find((d) => d.event_date === today && d.is_active) ?? null;
      return {
        event_date: today,
        active_event_day: activeDay,
        meals: state.meal_categories.filter((m) => m.is_active).sort((a, b) => a.sort_order - b.sort_order),
        counters: state.food_counters.filter((c) => c.is_active),
      };
    }

    case 'check_food_entitlement':
    case 'redeem_food_entitlement': {
      const isRedeem = fnName === 'redeem_food_entitlement';
      const token = String(params.p_token ?? '').trim();
      const mealId = String(params.p_meal_category_id ?? '');
      const counterId = params.p_counter_id ? String(params.p_counter_id) : null;
      const reqId = String(params.p_request_id ?? uuid());

      if (isRedeem) {
        const retryHit = state.food_redemptions.find((r) => r.request_id === reqId && r.status === 'redeemed');
        if (retryHit) {
          const del = state.delegates.find((d) => d.id === retryHit.delegate_id)!;
          const meal = state.meal_categories.find((m) => m.id === retryHit.meal_category_id)!;
          return {
            status: 'CONFIRMED_RETRY',
            event_date: retryHit.event_date,
            meal_label: meal.label,
            delegate_name: del.full_name,
            kriti_delegate_id: del.kriti_delegate_id,
            redeemed_at: retryHit.redeemed_at,
            redeemed_by_display_name: retryHit.redeemed_by_display_name,
            counter_name: retryHit.counter_name,
          };
        }
      }

      const activeDay = state.event_days.find((d) => d.event_date === today && d.is_active);
      if (!activeDay) return { status: 'NO_ACTIVE_EVENT_DAY', event_date: today };

      const meal = state.meal_categories.find((m) => m.id === mealId && m.is_active);
      if (!meal) return { status: 'MEAL_INACTIVE', event_date: today };

      const card = state.qr_cards.find((c) => c.token === token);
      if (!card) return { status: 'CARD_NOT_FOUND', event_date: today };
      if (card.status !== 'active' || !card.delegate_id) {
        return { status: `CARD_${card.status.toUpperCase()}`, event_date: today };
      }

      const del = state.delegates.find((d) => d.id === card.delegate_id)!;
      const existing = state.food_redemptions.find(
        (r) =>
          r.delegate_id === del.id &&
          r.event_date === today &&
          r.meal_category_id === meal.id &&
          r.status === 'redeemed'
      );

      if (existing) {
        return {
          status: 'ALREADY_REDEEMED',
          event_date: today,
          event_day_label: activeDay.label,
          meal_label: meal.label,
          delegate_name: del.full_name,
          kriti_delegate_id: del.kriti_delegate_id,
          institution: del.institution,
          redeemed_at: existing.redeemed_at,
          redeemed_by_display_name: existing.redeemed_by_display_name,
          counter_name: existing.counter_name,
        };
      }

      if (!del.is_food_eligible) {
        return {
          status: 'NOT_ELIGIBLE',
          reason: `Ineligible (reg: ${del.registration_status}, payment: ${del.payment_status})`,
          event_date: today,
          meal_label: meal.label,
          delegate_name: del.full_name,
          kriti_delegate_id: del.kriti_delegate_id,
        };
      }

      if (!isRedeem) {
        return {
          status: 'NOT_REDEEMED',
          event_date: today,
          event_day_label: activeDay.label,
          meal_label: meal.label,
          delegate_name: del.full_name,
          kriti_delegate_id: del.kriti_delegate_id,
          institution: del.institution,
        };
      }

      const counter = state.food_counters.find((c) => c.id === counterId);
      const redemption = {
        id: uuid(),
        delegate_id: del.id,
        event_date: today,
        meal_category_id: meal.id,
        counter_id: counter?.id ?? null,
        counter_name: counter?.name ?? 'Main Counter',
        status: 'redeemed' as const,
        request_id: reqId,
        redeemed_at: new Date().toISOString(),
        redeemed_by_staff_id: staff?.user_id ?? null,
        redeemed_by_display_name: staff?.display_name ?? 'Catering Staff',
        void_reason: null,
      };
      state.food_redemptions.unshift(redemption);
      appendAudit(state, 'FOOD_REDEEM', 'food_redemption', redemption.id, {
        kriti_delegate_id: del.kriti_delegate_id,
        meal: meal.label,
        counter: redemption.counter_name,
      });
      saveSandboxState(state);

      return {
        status: 'REDEEMED',
        event_date: today,
        event_day_label: activeDay.label,
        meal_label: meal.label,
        delegate_name: del.full_name,
        kriti_delegate_id: del.kriti_delegate_id,
        redeemed_at: redemption.redeemed_at,
        redeemed_by_display_name: redemption.redeemed_by_display_name,
        counter_name: redemption.counter_name,
      };
    }

    case 'correct_food_redemption': {
      const id = String(params.p_redemption_id ?? '');
      const reason = String(params.p_reason ?? '').trim();
      const row = state.food_redemptions.find((r) => r.id === id && r.status === 'redeemed');
      if (!row) return { ok: false, message: 'Active redemption not found' };
      row.status = 'voided';
      row.void_reason = reason;
      appendAudit(state, 'FOOD_REDEMPTION_CORRECTION', 'food_redemption', id, { reason });
      saveSandboxState(state);
      return { ok: true };
    }

    case 'record_day_attendance': {
      const token = String(params.p_token ?? '').trim();
      const targetDate = params.p_event_date ? String(params.p_event_date) : today;
      const day = state.event_days.find((d) => d.event_date === targetDate && d.is_active);
      if (!day) {
        return { ok: false, code: 'NO_ACTIVE_EVENT_DAY', message: `No active event day for ${targetDate}` };
      }
      const card = state.qr_cards.find((c) => c.token === token && c.status === 'active');
      if (!card || !card.delegate_id) return { ok: false, code: 'CARD_INVALID', message: 'Active QR card required' };
      const del = state.delegates.find((d) => d.id === card.delegate_id)!;

      const dup = state.attendance_records.some(
        (r) => r.delegate_id === del.id && r.recorded_date_ist === targetDate && r.uniqueness_rule === 'day_wise'
      );
      if (dup) {
        return {
          ok: false,
          code: 'DUPLICATE_ATTENDANCE',
          message: `${del.full_name} already checked in for ${day.label} (${targetDate})`,
        };
      }

      const rec = {
        id: uuid(),
        delegate_id: del.id,
        activity_id: null,
        uniqueness_rule: 'day_wise',
        recorded_date_ist: targetDate,
        recorded_at: new Date().toISOString(),
        recorded_by_display_name: staff?.display_name ?? 'Attendance Staff',
      };
      state.attendance_records.unshift(rec);
      appendAudit(state, 'DAY_ATTENDANCE_RECORD', 'attendance_record', rec.id, {
        kriti_delegate_id: del.kriti_delegate_id,
        event_date: targetDate,
        day_label: day.label,
      });
      saveSandboxState(state);
      return {
        ok: true,
        code: 'RECORDED',
        delegate_name: del.full_name,
        kriti_delegate_id: del.kriti_delegate_id,
        day_label: day.label,
        event_date: targetDate,
        recorded_at: rec.recorded_at,
      };
    }

    case 'record_attendance': {
      const token = String(params.p_token ?? '').trim();
      const actId = String(params.p_activity_id ?? '');
      const act = state.attendance_activities.find((a) => a.id === actId && a.is_active);
      if (!act) return { ok: false, code: 'ACTIVITY_INACTIVE', message: 'Activity inactive' };
      const card = state.qr_cards.find((c) => c.token === token && c.status === 'active');
      if (!card || !card.delegate_id) return { ok: false, code: 'CARD_INVALID', message: 'Active QR card required' };
      const del = state.delegates.find((d) => d.id === card.delegate_id)!;

      const dup = state.attendance_records.some((r) => {
        if (r.delegate_id !== del.id || r.activity_id !== act.id) return false;
        if (act.uniqueness_rule === 'once_ever') return true;
        if (act.uniqueness_rule === 'once_per_day' && r.recorded_date_ist === today) return true;
        return false;
      });
      if (dup) {
        return { ok: false, code: 'DUPLICATE_ATTENDANCE', message: `Attendance already recorded for ${del.full_name} (${act.uniqueness_rule})` };
      }

      const rec = {
        id: uuid(),
        delegate_id: del.id,
        activity_id: act.id,
        uniqueness_rule: act.uniqueness_rule,
        recorded_date_ist: today,
        recorded_at: new Date().toISOString(),
        recorded_by_display_name: staff?.display_name ?? 'Attendance Staff',
      };
      state.attendance_records.unshift(rec);
      appendAudit(state, 'ATTENDANCE_RECORD', 'attendance_record', rec.id, { kriti_delegate_id: del.kriti_delegate_id, activity: act.name });
      saveSandboxState(state);
      return {
        ok: true,
        code: 'RECORDED',
        delegate_name: del.full_name,
        kriti_delegate_id: del.kriti_delegate_id,
        activity_name: act.name,
        recorded_at: rec.recorded_at,
      };
    }

    case 'award_gamification_activity': {
      const token = String(params.p_token ?? '').trim();
      const actId = String(params.p_activity_id ?? '');
      const note = String(params.p_note ?? '');
      const ptsOverride = params.p_points_override !== null && params.p_points_override !== undefined
        ? Number(params.p_points_override)
        : null;
      const durationMs = params.p_duration_ms !== null && params.p_duration_ms !== undefined
        ? Number(params.p_duration_ms)
        : null;

      const act = state.gamification_activities.find((g) => g.id === actId && g.is_active);
      if (!act) return { ok: false, code: 'ACTIVITY_INACTIVE', message: 'Activity not found' };
      if ((act.scoring_mode === 'time_asc' || act.scoring_mode === 'time_desc') && (!durationMs || durationMs <= 0)) {
        return { ok: false, code: 'TIME_REQUIRED', message: 'Valid duration (ms) is required for timed events' };
      }

      const card = state.qr_cards.find((c) => c.token === token && c.status === 'active');
      if (!card || !card.delegate_id) return { ok: false, code: 'CARD_INVALID', message: 'Active QR card required' };
      const del = state.delegates.find((d) => d.id === card.delegate_id)!;

      const awardedPoints = Math.max(0, ptsOverride ?? act.points);
      const guard = act.repeatability === 'once' ? 'ONCE' : act.repeatability === 'once_per_day' ? today : null;
      if (guard && state.score_transactions.some((t) => t.delegate_id === del.id && t.activity_id === act.id && t.repeat_guard_key === guard)) {
        return { ok: false, code: 'ALREADY_AWARDED', message: `${del.full_name} already earned "${act.title}"` };
      }

      const txId = uuid();
      state.score_transactions.unshift({
        id: txId,
        delegate_id: del.id,
        leaderboard_category_id: act.leaderboard_category_id,
        activity_id: act.id,
        points: awardedPoints,
        duration_ms: durationMs,
        transaction_type: 'activity_award',
        repeat_guard_key: guard,
        recorded_date_ist: today,
        reason: note || act.title,
        awarded_by_display_name: staff?.display_name ?? 'Staff',
        created_at: new Date().toISOString(),
      });
      if (act.stamp_id && !state.delegate_stamps.some((s) => s.delegate_id === del.id && s.stamp_id === act.stamp_id)) {
        state.delegate_stamps.push({
          id: uuid(),
          delegate_id: del.id,
          stamp_id: act.stamp_id,
          awarded_at: new Date().toISOString(),
          awarded_by_display_name: staff?.display_name ?? 'Staff',
        });
      }
      const unlocked = evaluateAchievements(state, del.id);
      appendAudit(state, 'GAMIFICATION_AWARD', 'score_transaction', txId, {
        kriti_delegate_id: del.kriti_delegate_id,
        points: awardedPoints,
        duration_ms: durationMs,
        unlocked,
      });
      saveSandboxState(state);
      return {
        ok: true,
        code: 'AWARDED',
        delegate_name: del.full_name,
        kriti_delegate_id: del.kriti_delegate_id,
        points_awarded: awardedPoints,
        duration_ms: durationMs,
        unlocked_achievements: unlocked,
      };
    }

    case 'adjust_delegate_score': {
      const delegateId = String(params.p_delegate_id ?? '');
      const catId = String(params.p_leaderboard_category_id ?? '');
      const pts = Number(params.p_points ?? 0);
      const reason = String(params.p_reason ?? '');
      const txId = uuid();
      state.score_transactions.unshift({
        id: txId,
        delegate_id: delegateId,
        leaderboard_category_id: catId,
        activity_id: null,
        points: pts,
        transaction_type: 'admin_adjustment',
        repeat_guard_key: null,
        recorded_date_ist: today,
        reason,
        awarded_by_display_name: staff?.display_name ?? 'Admin',
        created_at: new Date().toISOString(),
      });
      evaluateAchievements(state, delegateId);
      appendAudit(state, 'GAMIFICATION_SCORE_ADJUSTMENT', 'score_transaction', txId, { delegate_id: delegateId, points: pts, reason });
      saveSandboxState(state);
      return { ok: true, transaction_id: txId };
    }

    case 'rotate_stamp_claim_code': {
      if (!staff || staff.role !== 'admin') throw new Error('Forbidden: admin role required');
      const stampId = String(params.p_stamp_id ?? '');
      const stamp = state.stamps.find((s) => s.id === stampId);
      if (!stamp) return { ok: false, code: 'STAMP_NOT_FOUND', message: 'Stamp not found' };

      if (!Array.isArray(state.stamp_secrets)) state.stamp_secrets = [];
      const clean = String(params.p_new_code ?? '').trim().toUpperCase();
      const nowStamp = new Date().toISOString();

      if (!clean) {
        state.stamp_secrets = state.stamp_secrets.filter((ss) => ss.stamp_id !== stampId);
        for (const act of state.gamification_activities) {
          if (act.stamp_id === stampId && act.issuance_mode === 'clue_code') {
            act.clue_secret_hash = null;
          }
        }
        appendAudit(state, 'STAMP_CODE_ROTATE', 'stamp', stampId, { action: 'cleared', stamp_title: stamp.title });
        saveSandboxState(state);
        return {
          ok: true,
          code: 'CLEARED',
          has_code: false,
          code_hint: '',
          claim_code_plain: '',
          updated_at: nowStamp,
        };
      }

      const hash = await sha256Upper(clean);
      const hint = clean.length <= 3 ? '*'.repeat(clean.length) : `••••${clean.slice(-4)}`;
      const existing = state.stamp_secrets.find((ss) => ss.stamp_id === stampId);
      if (existing) {
        existing.claim_code_hash = hash;
        existing.code_hint = hint;
        existing.claim_code_plain = clean;
        existing.rotated_by = staff.display_name;
        existing.updated_at = nowStamp;
      } else {
        state.stamp_secrets.push({
          stamp_id: stampId,
          claim_code_hash: hash,
          code_hint: hint,
          claim_code_plain: clean,
          rotated_by: staff.display_name,
          updated_at: nowStamp,
        });
      }

      for (const act of state.gamification_activities) {
        if (act.stamp_id === stampId && act.issuance_mode === 'clue_code') {
          act.clue_secret_hash = hash;
        }
      }

      appendAudit(state, 'STAMP_CODE_ROTATE', 'stamp', stampId, {
        action: 'rotated',
        stamp_title: stamp.title,
        code_hint: hint,
      });
      saveSandboxState(state);
      return {
        ok: true,
        code: 'ROTATED',
        has_code: true,
        code_hint: hint,
        claim_code_plain: clean,
        updated_at: nowStamp,
      };
    }

    case 'claim_stamp_by_code': {
      const token = String(params.p_token ?? '').trim();
      const clean = String(params.p_code ?? '').trim().toUpperCase();
      if (!clean) return { ok: false, code: 'EMPTY_CODE', message: 'Enter a stamp code' };

      const card = state.qr_cards.find((c) => c.token === token && c.status === 'active' && c.delegate_id);
      if (!card || !card.delegate_id) {
        return { ok: false, code: 'CARD_INVALID', message: 'Active delegate card required' };
      }

      const hash = await sha256Upper(clean);
      const secrets = Array.isArray(state.stamp_secrets) ? state.stamp_secrets : [];
      const secret = secrets.find((ss) => ss.claim_code_hash === hash);
      const stamp = secret ? state.stamps.find((s) => s.id === secret.stamp_id && s.is_active !== false) : null;
      if (!stamp) {
        return { ok: false, code: 'INVALID_CODE', message: 'Invalid or rotated stamp code' };
      }

      if (state.delegate_stamps.some((ds) => ds.delegate_id === card.delegate_id && ds.stamp_id === stamp.id)) {
        return { ok: false, code: 'ALREADY_CLAIMED', message: `You already collected "${stamp.title}"` };
      }

      state.delegate_stamps.push({
        id: uuid(),
        delegate_id: card.delegate_id,
        stamp_id: stamp.id,
        awarded_at: new Date().toISOString(),
        awarded_by_display_name: 'Stamp Code Claim',
      });

      const unlocked = evaluateAchievements(state, card.delegate_id);
      saveSandboxState(state);
      return {
        ok: true,
        code: 'CLAIMED',
        stamp_id: stamp.id,
        stamp_title: stamp.title,
        rarity: stamp.rarity,
        unlocked_achievements: unlocked,
      };
    }

    case 'set_public_delegate_avatar_style': {
      const token = String(params.p_token ?? '').trim();
      const style = String(params.p_avatar_style ?? '').trim().toLowerCase();
      if (style !== 'male' && style !== 'female') {
        return {
          ok: false,
          code: 'INVALID_AVATAR_STYLE',
          message: 'Choose male or female character style',
        };
      }
      const card = state.qr_cards.find((c) => c.token === token && c.status === 'active' && c.delegate_id);
      if (!card || !card.delegate_id) {
        return { ok: false, code: 'CARD_INVALID', message: 'Active delegate card required' };
      }
      const del = state.delegates.find((d) => d.id === card.delegate_id);
      if (!del) {
        return { ok: false, code: 'CARD_INVALID', message: 'Delegate record not found' };
      }
      del.avatar_style = style;
      saveSandboxState(state);
      return { ok: true, code: 'UPDATED', avatar_style: style };
    }

    default:
      throw new Error(`Unsupported sandbox RPC: ${fnName}`);
  }
}

export async function sandboxInvokeFunction(fnName: string, body: Record<string, unknown> = {}) {
  const state = loadSandboxState();
  const staff = getCurrentStaff(state);

  if (fnName === 'sync-delegates') {
    let imported = 0;
    let updated = 0;
    let unchanged = 0;
    let failed = 0;
    let reconciliation = 0;

    const incoming = Array.isArray(body.records)
      ? (body.records as Array<Record<string, unknown>>)
      : (() => {
          state.sync_toggle += 1;
          return [
            {
              external_record_id: 'REG-1001',
              kriti_delegate_id: 'KRITI-2026-001',
              full_name: 'Dr. Ananya Sharma',
              institution: 'Kakatiya Medical College, Warangal',
              registration_status: 'confirmed',
              payment_status: 'paid',
              is_food_eligible: true,
              registered_events: ['National Medical Quiz', 'Trauma & Suturing Workshop'],
            },
            {
              external_record_id: 'REG-1004',
              kriti_delegate_id: 'KRITI-2026-004',
              full_name: 'Vikram Nair',
              institution: 'Mamata Medical College, Khammam',
              registration_status: 'confirmed',
              payment_status: 'paid',
              is_food_eligible: true,
              registered_events: ['Cultural Night', 'Surgical Skills'],
            },
            {
              external_record_id: `REG-100${4 + state.sync_toggle}`,
              kriti_delegate_id: `KRITI-2026-00${4 + state.sync_toggle}`,
              full_name: `Dr. Meera Iyer (Sync #${state.sync_toggle})`,
              institution: 'NIMS Hyderabad',
              registration_status: 'confirmed',
              payment_status: 'paid',
              is_food_eligible: true,
              registered_events: ['Paper Presentation'],
            },
          ];
        })();

    for (const raw of incoming) {
      const extId = String(raw.external_record_id ?? '').trim();
      const kritiId = String(raw.kriti_delegate_id ?? '').trim();
      const fullName = String(raw.full_name ?? '').trim();
      if (!extId || !kritiId || !fullName) {
        failed++;
        continue;
      }
      const existing = state.delegates.find((d) => d.external_record_id === extId);
      const hash = JSON.stringify(raw);
      const rawRec = raw as Record<string, unknown>;
      const rawStyle = String(rawRec.avatar_style ?? rawRec.gender ?? '').trim().toLowerCase();
      const mappedAvatar =
        rawStyle === 'female' || rawStyle === 'f'
          ? 'female'
          : rawStyle === 'male' || rawStyle === 'm'
          ? 'male'
          : undefined;
      if (!existing) {
        state.delegates.push({
          id: uuid(),
          external_record_id: extId,
          kriti_delegate_id: kritiId,
          full_name: fullName,
          institution: String(raw.institution ?? ''),
          public_bio: '',
          avatar_style: mappedAvatar ?? 'classic',
          registration_status: String(raw.registration_status ?? 'confirmed'),
          payment_status: String(raw.payment_status ?? 'paid'),
          is_food_eligible: raw.is_food_eligible !== undefined ? Boolean(raw.is_food_eligible) : true,
          registered_events: (raw.registered_events as string[]) ?? [],
          admin_notes: '',
          reconciliation_status: 'ok',
          source_hash: hash,
          last_synced_at: new Date().toISOString(),
        });
        imported++;
      } else if (existing.source_hash === hash) {
        unchanged++;
      } else {
        existing.full_name = fullName;
        existing.institution = String(raw.institution ?? existing.institution);
        existing.registration_status = String(raw.registration_status ?? existing.registration_status);
        existing.payment_status = String(raw.payment_status ?? existing.payment_status);
        if (mappedAvatar) existing.avatar_style = mappedAvatar;
        if (raw.is_food_eligible !== undefined) existing.is_food_eligible = Boolean(raw.is_food_eligible);
        if (raw.registered_events) existing.registered_events = raw.registered_events as string[];
        existing.source_hash = hash;
        existing.last_synced_at = new Date().toISOString();
        updated++;
      }
    }

    const run = {
      id: uuid(),
      initiated_by_display_name: staff?.display_name ?? 'Admin',
      source_mode: String(body.mode ?? 'sandbox_source_db'),
      status: 'completed',
      imported_count: imported,
      updated_count: updated,
      unchanged_count: unchanged,
      failed_count: failed,
      reconciliation_count: reconciliation,
      error_summary: null,
      started_at: new Date().toISOString(),
    };
    state.sync_runs.unshift(run);
    appendAudit(state, 'DELEGATE_SYNC', 'sync_run', run.id, { imported, updated, unchanged, failed });
    saveSandboxState(state);
    return { ok: true, sync_run_id: run.id, imported, updated, unchanged, failed, reconciliation };
  }

  if (fnName === 'admin-staff-ops') {
    if (body.action === 'create_staff') {
      const row = {
        id: uuid(),
        user_id: uuid(),
        email: String(body.email),
        display_name: String(body.display_name),
        role: body.role as AppRole,
        permissions: (body.permissions as Record<string, boolean>) ?? {},
        is_active: true,
        created_at: new Date().toISOString(),
      };
      state.staff_accounts.unshift(row);
      appendAudit(state, 'STAFF_CREATE', 'staff_account', row.id, { display_name: row.display_name, role: row.role });
      saveSandboxState(state);
      return { ok: true, staff: row };
    }
    if (body.action === 'update_staff') {
      const target = state.staff_accounts.find((s) => s.id === body.staff_id);
      if (!target) throw new Error('Staff not found');
      if (body.is_active !== undefined) target.is_active = Boolean(body.is_active);
      appendAudit(state, target.is_active ? 'STAFF_UPDATE' : 'STAFF_REVOKE', 'staff_account', target.id, { display_name: target.display_name, is_active: target.is_active });
      saveSandboxState(state);
      return { ok: true, staff: target };
    }
  }

  throw new Error(`Unsupported sandbox function: ${fnName}`);
}

// Lightweight Supabase-compatible query builder for Admin/Staff tables in Sandbox Mode
type TableName = keyof SandboxState;

export function createSandboxSupabaseClient() {
  return {
    from(table: string) {
      const tbl = table as TableName;
      let filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let orderBy: { col: string; asc: boolean } | null = null;
      let limitVal: number | null = null;
      let headOnly = false;
      let wantCount = false;
      let mutation: { type: 'insert' | 'update' | 'delete'; payload?: Record<string, unknown> | Array<Record<string, unknown>> } | null = null;

      const exec = async (): Promise<{ data: unknown; error: null | { message: string }; count?: number }> => {
        const state = loadSandboxState();
        const arr = (state[tbl] as unknown as Array<Record<string, unknown>>) ?? [];

        if (mutation?.type === 'insert') {
          const items = Array.isArray(mutation.payload) ? mutation.payload : [mutation.payload];
          const inserted = items.map((item) => ({ id: uuid(), created_at: new Date().toISOString(), is_active: true, ...item }));
          arr.unshift(...inserted);
          saveSandboxState(state);
          return { data: Array.isArray(mutation.payload) ? inserted : inserted[0], error: null };
        }

        if (mutation?.type === 'update') {
          const updated: Array<Record<string, unknown>> = [];
          for (const row of arr) {
            if (filters.every((f) => f(row))) {
              Object.assign(row, mutation.payload);
              updated.push(row);
            }
          }
          saveSandboxState(state);
          return { data: updated, error: null };
        }

        if (mutation?.type === 'delete') {
          const removedIds = new Set(
            arr.filter((row) => filters.every((f) => f(row))).map((row) => String(row.id))
          );
          const kept = arr.filter((row) => !filters.every((f) => f(row)));
          (state[tbl] as unknown) = kept;
          if (tbl === 'map_locations' && removedIds.size > 0) {
            for (const act of state.gamification_activities) {
              if (act.map_location_id && removedIds.has(act.map_location_id)) {
                act.map_location_id = null;
              }
            }
          }
          saveSandboxState(state);
          return { data: [], error: null };
        }

        // Enrich relational joins used by Admin tabs
        let rows = arr.filter((r) => filters.every((f) => f(r))).map((r) => {
          const copy = { ...r };
          if (tbl === 'qr_assignment_history') {
            copy.qr_card = state.qr_cards.find((c) => c.id === r.qr_card_id) ?? null;
            copy.delegate = state.delegates.find((d) => d.id === r.delegate_id) ?? null;
          } else if (tbl === 'food_redemptions') {
            copy.delegate = state.delegates.find((d) => d.id === r.delegate_id) ?? null;
            copy.meal = state.meal_categories.find((m) => m.id === r.meal_category_id) ?? null;
          } else if (tbl === 'attendance_records') {
            copy.delegate = state.delegates.find((d) => d.id === r.delegate_id) ?? null;
            copy.activity = state.attendance_activities.find((a) => a.id === r.activity_id) ?? null;
          } else if (tbl === 'attendance_activities') {
            copy.category = state.attendance_categories.find((c) => c.id === r.category_id) ?? null;
          }
          return copy;
        });

        if (orderBy) {
          const { col, asc } = orderBy;
          rows.sort((a, b) => {
            const av = String(a[col] ?? '');
            const bv = String(b[col] ?? '');
            return asc ? av.localeCompare(bv) : bv.localeCompare(av);
          });
        }

        const totalCount = rows.length;
        if (limitVal !== null) rows = rows.slice(0, limitVal);
        if (headOnly && wantCount) return { data: null, count: totalCount, error: null };
        return { data: rows, count: wantCount ? totalCount : undefined, error: null };
      };

      const builder = {
        select(_cols?: string, opts?: { count?: string; head?: boolean }) {
          if (opts?.count) wantCount = true;
          if (opts?.head) headOnly = true;
          return builder;
        },
        insert(payload: Record<string, unknown> | Array<Record<string, unknown>>) {
          mutation = { type: 'insert', payload };
          return builder;
        },
        update(payload: Record<string, unknown>) {
          mutation = { type: 'update', payload };
          return builder;
        },
        delete() {
          mutation = { type: 'delete' };
          return builder;
        },
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return builder;
        },
        or(expr: string) {
          const parts = expr.split(',').map((p) => p.trim());
          filters.push((r) =>
            parts.some((p) => {
              const m = p.match(/^([a-zA-Z0-9_]+)\.ilike\.%(.*)%$/);
              if (!m) return false;
              return String(r[m[1]] ?? '').toLowerCase().includes(m[2].toLowerCase());
            })
          );
          return builder;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          orderBy = { col, asc: opts?.ascending !== false };
          return builder;
        },
        limit(n: number) {
          limitVal = n;
          return builder;
        },
        async maybeSingle() {
          const res = await exec();
          const list = Array.isArray(res.data) ? res.data : [];
          return { data: list[0] ?? null, error: res.error };
        },
        async single() {
          const res = await exec();
          const list = Array.isArray(res.data) ? res.data : [res.data];
          return { data: list[0] ?? null, error: res.error };
        },
        then<TResult1 = unknown, TResult2 = never>(
          onfulfilled?: ((value: { data: unknown; error: null | { message: string }; count?: number }) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return exec().then(onfulfilled, onrejected);
        },
      };
      return builder;
    },
    storage: {
      from() {
        return {
          async upload(path: string, file?: File) {
            if (file && typeof FileReader !== 'undefined') {
              const dataUrl = await new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result ?? ''));
                reader.readAsDataURL(file);
              });
              localStorage.setItem(`kriti_sandbox_img_${path}`, dataUrl);
            }
            return { data: { path }, error: null };
          },
          getPublicUrl(path: string) {
            const cached = localStorage.getItem(`kriti_sandbox_img_${path}`);
            return { data: { publicUrl: cached || `${import.meta.env.BASE_URL}placeholders/stamp-placeholder.svg` } };
          },
        };
      },
    },
  };
}

