// test/streakServiceTest.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import pool from '../config/db.js';

import {
  recordLoginEvent,
  computeLoginStreak,
  hasSubmittedMoodToday,
  computeMoodStreak
} from '../services/streaks.service.js';

const originalQuery = pool.query;

// Helpers
const DAY = 86_400_000;
const today = new Date();
const y1 = new Date(Date.now() - 1 * DAY);
const y2 = new Date(Date.now() - 2 * DAY);
const ymd = (d) => new Date(d).toISOString().slice(0, 10);
const makeDateRow = (d) => ({ d: new Date(d) });

/**
 * A tolerant mock for pool.query that matches by purpose rather than exact SQL text.
 * We branch on a few keywords that are stable in your service code.
 */
function makeQueryMock({ mode }) {
  // shared fake state between calls
  let loginInsertedToday = false;
  let moodToday = true; // toggle in tests if you want

  return async function query(sql, params) {
    const s = String(sql);

    // --- ensureLoginEventsTable (CREATE TABLE IF NOT EXISTS login_events ...)
    if (s.includes('CREATE TABLE IF NOT EXISTS login_events')) {
      return { rows: [] };
    }

    // --- recordLoginEvent: INSERT INTO login_events (user_id) ... WITH already AS ...
    if (s.includes('INSERT INTO login_events') && s.includes('WITH already')) {
      if (loginInsertedToday) return { rows: [] }; // idempotent
      loginInsertedToday = true;
      return { rows: [{ id: 1 }] };
    }

    // --- computeStreakFromTable for login_events
    if (s.includes('FROM login_events') && s.includes('WITH days AS')) {
      // Pretend we have 3-day chain: today, y1, y2
      return { rows: [makeDateRow(today), makeDateRow(y1), makeDateRow(y2)] };
    }

    // --- hasSubmittedMoodToday: SELECT 1 FROM mood_entries ... LIMIT 1
    if (s.includes('FROM mood_entries') && s.includes('LIMIT 1')) {
      return { rows: moodToday ? [{ one: 1 }] : [] };
    }

    // --- computeStreakFromTable for mood_entries
    if (s.includes('FROM mood_entries') && s.includes('WITH days AS')) {
      // Pretend we have a 2-day chain: today, y1
      return { rows: [makeDateRow(today), makeDateRow(y1)] };
    }

    // Fallback no-op
    return { rows: [] };
  };
}

// ---- TESTS ----

test('recordLoginEvent is idempotent per Sydney day & computeLoginStreak sees a 3-day chain', async () => {
  try {
    pool.query = makeQueryMock({ mode: 'login' });

    const first = await recordLoginEvent(42);
    const second = await recordLoginEvent(42);

    assert.equal(first.ok, true);
    assert.equal(first.createdToday, true);
    assert.equal(second.ok, true);
    assert.equal(second.createdToday, false); // second insert same day skipped

    const streak = await computeLoginStreak(42);
    // based on our mock rows: today, y1, y2 -> current = 3
    assert.equal(streak.current, 3);
    assert.ok(streak.longest >= 3);
  } finally {
    pool.query = originalQuery;
  }
});

test('hasSubmittedMoodToday + computeMoodStreak reflect mood_entries', async () => {
  try {
    pool.query = makeQueryMock({ mode: 'mood' });

    const todayRes = await hasSubmittedMoodToday(7);
    assert.equal(todayRes.ok, true);
    assert.equal(todayRes.todaySubmitted, true);

    const mStreak = await computeMoodStreak(7);
    // based on our mock rows: today, y1 -> current = 2
    assert.equal(mStreak.current, 2);
    assert.ok(mStreak.longest >= 2);
  } finally {
    pool.query = originalQuery;
  }
});
