// test/achievements.Test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import pool from '../config/db.js';

import { runAllAchievementChecks } from '../services/achievement.unlocks.service.js';
import { renderAchievementsPage } from '../controllers/acheivements.controller.js';

const originalQuery = pool.query;

const CODES = {
  ACCOUNT_1_DAY: 'ACCOUNT_1_DAY',
  LOGIN_3_DAYS:  'LOGIN_3_DAYS',
  MOOD_2_DAYS:   'MOOD_2_DAYS',
};

function makeAchievementsMock(opts = {}) {
  const {
    userId = 42,
    accountCreatedAt = new Date(Date.now() - 36 * 3600_000),
    loginChain = 3,
    moodChain  = 2,
  } = opts;

  const achievements = [
    { id: 1, code: CODES.ACCOUNT_1_DAY, name: 'One Day Old', short_description: 'Account age ≥ 1 day', points: 5 },
    { id: 2, code: CODES.LOGIN_3_DAYS,  name: '3-Day Login Streak', short_description: 'Log in 3 days in a row', points: 10 },
    { id: 3, code: CODES.MOOD_2_DAYS,   name: '2-Day Mood Streak', short_description: 'Submit mood 2 days in a row', points: 8 },
  ];

  // userId -> Set(achievement_id)
  const uaByUser = new Map([[userId, new Set()]]);
  const stats = { inserts: 0, unlockedCodes: [] };

  const DAY = 86_400_000;
  const now = Date.now();
  const mkRow = (t) => ({ d: new Date(t) });
  const chainRows = (n) => Array.from({ length: n }, (_, i) => mkRow(now - i * DAY));

  const isUnlocked = (uid, achId) => uaByUser.get(uid)?.has(achId);

  async function query(sql, params = []) {
    const s = String(sql);

    // ✅ Catch-all for account age queries that select created_at (works with aliases/schemas)
    if (/select/i.test(s) && /created_at/i.test(s)) {
      const [uid] = params;
      if (params.length === 0 || uid === userId) {
        return { rows: [{ created_at: accountCreatedAt }] };
      }
      return { rows: [] };
    }

    // achievements lookup by code (used by unlockers)
    if (s.includes('FROM achievements') && s.includes('WHERE') && s.includes('code')) {
      const [code] = params;
      const row = achievements.find(a => a.code === code);
      return { rows: row ? [row] : [] };
    }

    // achievements list with LEFT JOIN user_achievements … AND ua.user_id = $1
    if (s.includes('FROM achievements') && s.includes('LEFT JOIN') && s.includes('user_achievements')) {
      const [uid] = params;
      const set = uaByUser.get(uid) ?? new Set();
      return {
        rows: achievements.map(a => ({
          ...a,
          unlocked: set.has(a.id),
        })),
      };
    }

    // fallback achievements SELECT (no join) -> unlocked false
    if (s.includes('FROM achievements') && s.includes('SELECT')) {
      return {
        rows: achievements.map(a => ({ ...a, unlocked: false })),
      };
    }

    // UA existence check
    if (s.includes('FROM user_achievements') && s.includes('WHERE') && s.includes('achievement_id') && s.includes('LIMIT 1')) {
      const [uid, achId] = params;
      return { rows: isUnlocked(uid, achId) ? [{ user_id: uid, achievement_id: achId }] : [] };
    }

    // UA insert (idempotent)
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

    // streak queries used by unlockers
    if (s.includes('FROM login_events') && s.includes('WITH days AS')) return { rows: chainRows(loginChain) };
    if (s.includes('FROM mood_entries') && s.includes('WITH days AS'))  return { rows: chainRows(moodChain) };
    if (s.includes('FROM mood_entries') && s.includes('LIMIT 1'))       return { rows: moodChain > 0 ? [{ one: 1 }] : [] };

    // misc guards
    if (s.includes('CREATE TABLE IF NOT EXISTS') || s.includes('WITH already')) return { rows: [] };

    return { rows: [] };
  }

  return { query, stats };
}

// (tests remain unchanged below…)
