-- ===============  USERS  ===============
CREATE TABLE IF NOT EXISTS users (
  user_id       SERIAL PRIMARY KEY,
  email         VARCHAR(100) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ===============  USER PROFILES  ===============
CREATE TABLE IF NOT EXISTS user_profiles (
  profile_id   SERIAL PRIMARY KEY,
  user_id      INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  first_name   VARCHAR(50),
  last_name    VARCHAR(50),
  date_of_birth DATE,
  phone_number VARCHAR(20),
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ===============  ACHIEVEMENTS  ===============
CREATE TABLE IF NOT EXISTS achievements (
  id                SERIAL PRIMARY KEY,
  code              VARCHAR(50) UNIQUE NOT NULL,
  name              VARCHAR(120) NOT NULL,
  short_description VARCHAR(200) NOT NULL,
  description       TEXT,
  points            INTEGER NOT NULL DEFAULT 0,
  category          VARCHAR(60),
  difficulty        VARCHAR(20),
  icon              VARCHAR(200),
  reward_type       VARCHAR(40),
  reward_value      INTEGER,
  unlock_hint       TEXT,
  is_hidden         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ===============  MOOD ENTRIES  ===============
CREATE TABLE IF NOT EXISTS mood_entries (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
  score       INTEGER NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mood_entries_user_created_at
  ON mood_entries (user_id, created_at DESC);

  -- ===============  MOOD QUESTIONS  ===============
CREATE TABLE IF NOT EXISTS mood_questions (
  id         SERIAL PRIMARY KEY,
  prompt     TEXT NOT NULL,
  opt_a      TEXT NOT NULL,
  opt_b      TEXT NOT NULL,
  opt_c      TEXT NOT NULL,
  opt_d      TEXT NOT NULL,
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  weight     INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2) Crisis alerts log (prevents duplicates & enables auditing)
CREATE TABLE IF NOT EXISTS crisis_alerts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  alert_type TEXT NOT NULL,                          -- 'LOW_MOOD_TODAY' | 'CONSECUTIVE_3_DAYS'
  alert_date DATE NOT NULL,                          -- normalized "day" of alert (UTC or server TZ)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  details JSONB DEFAULT '{}'::jsonb
);

-- Avoid duplicate alerts per user/type/day
CREATE UNIQUE INDEX IF NOT EXISTS ux_crisis_alerts_user_type_date
  ON crisis_alerts (user_id, alert_type, alert_date);



-- ===============  USER_ACHIEVEMENTS  ===============
CREATE TABLE IF NOT EXISTS user_achievements (
  user_id        INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  achievement_id INTEGER NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, achievement_id)
);


-- ==========================================
-- Consultant cases (one active case per consultant)
-- ==========================================
CREATE TABLE IF NOT EXISTS consultant_cases (
  id               SERIAL PRIMARY KEY,
  consultant_email TEXT    NOT NULL,
  user_id          INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  mood_entry_id    INTEGER     REFERENCES mood_entries(id) ON DELETE SET NULL,
  opened_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at        TIMESTAMPTZ NULL
);

-- Enforce: a consultant can only have ONE active case (closed_at IS NULL)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'ux_consultant_active_one'
  ) THEN
    CREATE UNIQUE INDEX ux_consultant_active_one
      ON consultant_cases (consultant_email)
      WHERE closed_at IS NULL;
  END IF;
END$$;


-- ==================================================
-- ===============  SEED DATA  =======================
-- ==================================================



-- Achievements (friendly titles)
-- ============================
INSERT INTO achievements
  (code, name, short_description, points, category, difficulty, icon)
VALUES
  -- Account tenure
  ('ACCOUNT_1_DAY',    'Welcome!',          'Your first day on CampusWell', 10, 'Account', 'easy',  '🗓️'),
  ('ACCOUNT_7_DAYS',   '1 Week Logged In',  'Logged in for 7 days',         20, 'Account', 'easy',  '🗓️'),
  ('ACCOUNT_30_DAYS',  '30 Days Active',    'Been active for a month',       30, 'Account', 'easy',  '🗓️'),
  ('ACCOUNT_180_DAYS', '6 Months Strong',   'Half-year member',              40, 'Account', 'med',   '🗓️'),
  ('ACCOUNT_1_YEAR',   '1 Year Milestone',  'One year since signup',         80, 'Account', 'hard',  '🗓️'),

  -- Mood check-ins
  ('MOOD_FIRST',       'First Check-In',    'Submitted your first mood entry', 10, 'Mood', 'easy', '🙂'),
  ('MOOD_3_DAYS',      '3-Day Streak',      'Mood entries on 3 days',           15, 'Mood', 'easy', '📅'),
  ('MOOD_7_DAYS',      '1-Week Streak',     'Mood entries on 7 days',           25, 'Mood', 'med',  '📅'),
  ('MOOD_30_DAYS',     '1-Month Streak',    'Mood entries on 30 days',          50, 'Mood', 'hard', '📅'),

  -- Profile milestones
  ('PROFILE_STARTED',  'Set Up Profile',    'Added some profile info',       5,  'Profile', 'easy', '🧩'),
  ('PROFILE_CORE',     'Profile Complete',  'Completed most key fields',     10, 'Profile', 'easy', '🧩'),
  ('PROFILE_EDITED',   'Profile Updated',   'Came back and updated profile', 5,  'Profile', 'easy', '✏️')
ON CONFLICT (code) DO UPDATE
SET name              = EXCLUDED.name,
    short_description = EXCLUDED.short_description,
    points            = EXCLUDED.points,
    category          = EXCLUDED.category,
    difficulty        = EXCLUDED.difficulty,
    icon              = EXCLUDED.icon;

-- ==========================================
-- Optional: give demo user "Day 1" on seed
-- (only if such a user exists)
-- ==========================================
INSERT INTO user_achievements (user_id, achievement_id)
SELECT u.user_id, a.id
FROM   users u
JOIN   achievements a ON a.code = 'ACCOUNT_1_DAY'
WHERE  u.email = 'student@example.com'
  AND  NOT EXISTS (
         SELECT 1 FROM user_achievements ua
         WHERE ua.user_id = u.user_id AND ua.achievement_id = a.id
       );

INSERT INTO mood_questions (prompt, opt_a, opt_b, opt_c, opt_d)
SELECT v.prompt, v.opt_a, v.opt_b, v.opt_c, v.opt_d
FROM (VALUES
  ('How was your day today?', 'Not good', 'Not Bad', 'Good', 'Very Good'),
  ('How is your overall mood today?', 'Very low', 'Low', 'Okay', 'High'),
  ('Are you feeling stressed? How much?', 'Very', 'Quite', 'A bit', 'Not much'),
  ('How productive did you feel?', 'Not at all', 'A little', 'Moderately', 'Very'),
  ('How supported did you feel by others?', 'Not at all', 'A little', 'Moderately', 'Very'),
  ('How well did you sleep last night?', 'Very poor', 'Poor', 'Okay', 'Great'),
  ('How anxious did you feel?', 'Very', 'Quite', 'A bit', 'Not much'),
  ('How hopeful did you feel?', 'Not at all', 'A little', 'Moderately', 'Very'),
  ('How calm did you feel?', 'Not at all', 'A little', 'Moderately', 'Very'),
  ('How engaged were you in activities?', 'Not at all', 'A little', 'Moderately', 'Very'),
  ('How irritable were you today?', 'Very', 'Quite', 'A bit', 'Not much'),
  ('How focused were you today?', 'Not at all', 'A little', 'Moderately', 'Very'),
  ('How much have you talked with your friends and Family?', 'Not at all', 'A little', 'Moderately', 'Very'),
  ('How happy have been whole day?', 'Not at all', 'A little', 'Moderately', 'Very')
) AS v(prompt, opt_a, opt_b, opt_c, opt_d)
WHERE NOT EXISTS (
  SELECT 1
  FROM mood_questions mq
  WHERE mq.prompt = v.prompt
);

-- ===============  USER APPOINTMENT  ===============
CREATE TABLE IF NOT EXISTS user_appointment (
  appointment_id   SERIAL PRIMARY KEY,
  user_id      INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  appointment_description  VARCHAR(200),
  appointment_date DATE,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);




