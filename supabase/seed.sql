-- ============================================================================
-- seed.sql — Configurable baseline data (no hardcoded delegate identities)
-- ============================================================================

-- 3 Initial Configurable Event Days (update dates in Admin Food Management)
INSERT INTO public.event_days (event_date, label, is_active)
VALUES
  (((now() AT TIME ZONE 'Asia/Kolkata')::date), 'Day 1 — Inauguration', true),
  (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1), 'Day 2 — Scientific & Cultural', true),
  (((now() AT TIME ZONE 'Asia/Kolkata')::date + 2), 'Day 3 — Valedictory', true)
ON CONFLICT (event_date) DO NOTHING;

-- Initial Configurable Meal Categories (Lunch & Snacks)
INSERT INTO public.meal_categories (slug, label, sort_order, is_active)
VALUES
  ('lunch', 'Lunch', 1, true),
  ('snacks', 'Snacks', 2, true)
ON CONFLICT (slug) DO NOTHING;

-- Initial Configurable Food Counters
INSERT INTO public.food_counters (name, location_label, is_active)
VALUES
  ('Counter A — Main Dining Hall', 'Main Food Pavilion', true),
  ('Counter B — Delegates Lawn', 'Central Lawn', true)
ON CONFLICT (name) DO NOTHING;

-- Initial Attendance Categories
INSERT INTO public.attendance_categories (name, description)
VALUES
  ('Scientific Sessions', 'Keynotes, paper presentations, and quizzes'),
  ('Workshops', 'Hands-on clinical and surgical skill workshops'),
  ('Cultural & Main Stage', 'Evening auditorium events')
ON CONFLICT (name) DO NOTHING;

-- Initial Campus Map Categories (KMC Warangal)
INSERT INTO public.map_categories (slug, label, color_hex, default_icon_key, sort_order)
VALUES
  ('registration', 'Registration', '#38bdf8', 'badge-check', 1),
  ('food', 'Food Counters', '#f59e0b', 'utensils', 2),
  ('auditorium', 'Auditorium', '#a855f7', 'mic', 3),
  ('workshop', 'Workshop Venues', '#10b981', 'stethoscope', 4),
  ('game_stall', 'Game Stalls', '#ec4899', 'gamepad', 5),
  ('medical', 'Medical Assistance', '#ef4444', 'cross', 6),
  ('other', 'Campus Landmarks', '#94a3b8', 'map-pin', 7)
ON CONFLICT (slug) DO NOTHING;

-- Initial Leaderboard Categories
INSERT INTO public.leaderboard_categories (slug, label, description, sort_order)
VALUES
  ('overall', 'Overall KRITI Leaderboard', 'Combined points across stalls, hunts, and workshops', 1),
  ('mini-games', 'Mini-Game Leaderboard', 'Points earned from campus mini-game stalls', 2),
  ('treasure-hunt', 'KMC Treasure Hunt', 'Campus hotspot and clue discovery points', 3)
ON CONFLICT (slug) DO NOTHING;

-- Initial Sample Configurable Stamps & Achievements
INSERT INTO public.stamps (slug, title, description, icon_key, rarity)
VALUES
  ('kmc-pioneer', 'KMC Pioneer', 'Checked in at Registration Desk', 'compass', 'common'),
  ('quiz-challenger', 'Quiz Challenger', 'Participated in a Scientific Quiz or Mini-Game', 'zap', 'rare'),
  ('campus-explorer', 'Campus Explorer', 'Discovered a KMC Campus Hotspot', 'map', 'epic'),
  ('kriti-champion', 'KRITI Legend', 'Completed major festival milestones', 'crown', 'legendary')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.achievements (slug, title, description, icon_key, bonus_points, rule_type, rule_config)
VALUES
  ('first-steps', 'First Steps at KMC', 'Earned your first 25 KRITI XP', 'sparkles', 10, 'min_points', '{"min_points": 25}'::jsonb),
  ('stamp-collector', 'Stamp Collector', 'Collected at least 3 festival stamps', 'award', 30, 'min_stamps', '{"min_stamps": 3}'::jsonb)
ON CONFLICT (slug) DO NOTHING;

