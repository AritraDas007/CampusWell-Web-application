// test/achievements.milestones.Test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import pool from '../config/db.js';
import { runAllAchievementChecks } from '../services/achievement.unlocks.service.js';

// === DB mock tailored to the unlocker SQL ===
function makeAchievementsMock(opts = {}) {
  const {
    userId = 42,
    accountCreatedAt = new Date(Date.now() - 36 * 3600_000), // >1 day by default
    loginChain = 0,   // optional: consecutive login days
    moodChain = 0,    // DISTINCT mood-entry days
  } = opts;

  // Minimal achievement rows (only id/code are needed by awardOnce)
  const achievements = [
    // Account
    { id: 101, code: 'ACCOUNT_1_DAY' },
    { id: 102, code: 'ACCOUNT_7_DAYS' },
    { id: 103, code: 'ACCOUNT_30_DAYS' },
    { id: 104, code: 'ACCOUNT_180_DAYS' },
    { id: 105, code: 'ACCOUNT_1_YEAR' },
    // Mood
    { id: 201, code: 'MOOD_FIRST' },
    { id: 202, code: 'MOOD_3_DAYS' },
    { id: 203, code: 'MOOD_7_DAYS' },
    { id: 204, code: 'MOOD_30_DAYS' },
    // Profile (not used in these tests)
    { id: 301, code: 'PROFILE_STARTED' },
    { id: 302, code: 'PROFILE_CORE' },
    { id: 303, code: 'PROFILE_COMPLETE' },
    { id: 304, code: 'PROFILE_EDITED' },
  ];

  // Fake UA table: userId -> Set(achievement_id)
  const uaByUser = new Map([[userId, new Set()]]);
  const stats = { inserts: 0, unlockedCodes: [] };

  const DAY = 86_400_000;
  const now = Date.now();
  const mkRow = (t) => ({ d: new Date(t) });
  const chainRows = (n) => Array.from({ length: n }, (_, i) => mkRow(now - i * DAY));

  const isUnlocked = (uid, achId) => uaByUser.get(uid)?.has(achId);

  async function query(sql, params = []) {
    const s = String(sql);

    // 1) --- Mood milestones (COUNT DISTINCT days) ---
    // Must be FIRST, otherwise the generic created_at matcher below would catch it.
    if (
      s.includes('FROM mood_entries') &&
      s.includes('SELECT COUNT(*)::int AS days')
    ) {
      return { rows: [{ days: moodChain }] };
    }

    // 2) --- Account age: provide created_at AND days for any SELECT mentioning created_at ---
    // Exclude mood_entries to avoid clashing with (1)
    if (/select/i.test(s) && /created_at/i.test(s) && !s.includes('FROM mood_entries')) {
      const [uid] = params;
      if (params.length === 0 || uid === userId) {
        const computedDays = Math.floor((Date.now() - new Date(accountCreatedAt).getTime()) / DAY);
        return {
          rows: [{
            created_at: new Date(accountCreatedAt),
            days: computedDays, // computeAccountAge reads this
          }],
        };
      }
      return { rows: [] };
    }

    // 3) --- Lookup achievement by code (used by awardOnce) ---
    if (s.includes('FROM achievements') && s.includes('WHERE') && s.includes('code')) {
      const [code] = params;
      const row = achievements.find(a => a.code === code);
      return { rows: row ? [row] : [] };
    }

    // 4) --- INSERT INTO user_achievements ... WHERE NOT EXISTS ... ---
    if (s.includes('INSERT INTO user_achievements')) {
      const [uid, achId] = params;
      const set = uaByUser.get(uid) ?? new Set();
      if (!set.has(achId)) {
        set.add(achId);
        uaByUser.set(uid, set);
        stats.inserts += 1;
        const code = achievements.find(a => a.id === achId)?.code;
        if (code) stats.unlockedCodes.push(code);
      }
      return { rows: [{ user_id: uid, achievement_id: achId }] };
    }

    // 5) --- (Optional) existence checks against UA (rarely hit directly) ---
    if (s.includes('FROM user_achievements') && s.includes('WHERE') && s.includes('achievement_id') && s.includes('LIMIT 1')) {
      const [uid, achId] = params;
      return { rows: isUnlocked(uid, achId) ? [{ user_id: uid, achievement_id: achId }] : [] };
    }

    // 6) --- (Optional) login streak CTE (not used in these tests but safe to support) ---
    if (s.includes('FROM login_events') && s.includes('WITH days AS')) {
      return { rows: chainRows(loginChain) };
    }

    // Default no-op
    return { rows: [] };
  }

  return { query, stats };
}

// ---------------- Account-Age thresholds ----------------
test('Account-Age milestones: at 370 days, all account-age achievements are unlocked', async () => {
  const mock = makeAchievementsMock({
    userId: 7001,
    accountCreatedAt: new Date(Date.now() - 370 * 86_400_000),
    moodChain: 0,
    loginChain: 0,
  });

  const expected = [
    'ACCOUNT_1_DAY',
    'ACCOUNT_7_DAYS',
    'ACCOUNT_30_DAYS',
    'ACCOUNT_180_DAYS',
    'ACCOUNT_1_YEAR',
  ];

  const original = pool.query;
  try {
    pool.query = mock.query;

    await runAllAchievementChecks(7001, { includeLogin: true });

    for (const code of expected) {
      assert.ok(
        mock.stats.unlockedCodes.includes(code),
        `expected ${code} to be unlocked for 370-day account age`
      );
    }
  } finally {
    pool.query = original;
  }
});

// ---------------- Mood thresholds ----------------
test('Mood milestones: 1, 3, 7, 30 days chains unlock MOOD_FIRST/3/7/30 respectively', async () => {
  const original = pool.query;

  const cases = [
    { userId: 8001, moodChain: 1,  expect: ['MOOD_FIRST'] },
    { userId: 8002, moodChain: 3,  expect: ['MOOD_FIRST', 'MOOD_3_DAYS'] },
    { userId: 8003, moodChain: 7,  expect: ['MOOD_FIRST', 'MOOD_3_DAYS', 'MOOD_7_DAYS'] },
    { userId: 8004, moodChain: 30, expect: ['MOOD_FIRST', 'MOOD_3_DAYS', 'MOOD_7_DAYS', 'MOOD_30_DAYS'] },
  ];

  for (const c of cases) {
    const mock = makeAchievementsMock({
      userId: c.userId,
      accountCreatedAt: new Date(),
      loginChain: 0,
      moodChain: c.moodChain,
    });

    try {
      pool.query = mock.query;

      await runAllAchievementChecks(c.userId, { includeLogin: true });

      for (const code of c.expect) {
        assert.ok(
          mock.stats.unlockedCodes.includes(code),
          `user ${c.userId} moodChain=${c.moodChain}: expected ${code} unlocked`
        );
      }
    } finally {
      pool.query = original;
    }
  }
});
