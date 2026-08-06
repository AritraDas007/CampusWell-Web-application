// test/moodSurveyTest.js
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pool from '../config/db.js';
import { saveAnswers, computeScore } from '../services/mood.service.js';
import { addLowMoodAlert, isLowMood } from '../services/crisis.alert.js';

// Keep the real methods to restore later
const realConnect = pool.connect;
const realQuery = pool.query;

/** Minimal PG client mock covering exactly what the services call. */
function makeFakeClient() {
  return {
    async query(sql, params = []) {
      const S = String(sql);

      // Insert mood entry -> return created_at
      if (S.includes('INSERT INTO mood_entries')) {
        const [userId, score] = params;
        return {
          rows: [{ user_id: userId, score, created_at: new Date().toISOString() }],
          rowCount: 1,
        };
      }

      // AUS/Sydney day normalization used by alerts
      if (S.includes("SELECT (timezone('Australia/Sydney'")) {
        const createdAt = new Date(params[0]);
        const d = new Date(Date.UTC(
          createdAt.getUTCFullYear(),
          createdAt.getUTCMonth(),
          createdAt.getUTCDate()
        ));
        const y = d.getUTCFullYear();
        const m = String(d.getUTCMonth() + 1).padStart(2, '0');
        const day = String(d.getUTCDate()).padStart(2, '0');
        return { rows: [{ day: `${y}-${m}-${day}` }] };
      }

      // crisis_alerts insert (ON CONFLICT DO NOTHING)
      if (S.includes('INSERT INTO crisis_alerts')) {
        return { rowCount: 1 }; // pretend success
      }

      // Transaction statements as no-ops
      if (/^\s*(BEGIN|COMMIT|ROLLBACK)\s*;?\s*$/i.test(S)) {
        return { rows: [], rowCount: 0 };
      }

      // (Not used by these tests, but harmless to leave)
      if (S.includes('FROM mood_questions')) {
        return { rows: [] };
      }

      return { rows: [], rowCount: 0 };
    },
    release() { }
  };
}

// Install mocks before tests and restore after
before(() => {
  pool.connect = async () => makeFakeClient();
  pool.query = (...args) => makeFakeClient().query(...args);
});

after(() => {
  pool.connect = realConnect;
  pool.query = realQuery;
});

/**
 * TEST 1: Low mood (score < 6) is persisted and creates a LOW_MOOD_TODAY alert.
 * Your app’s mapping is A=1, B=2, C=3, D=4 → five A’s = 5 (< 6).
 */
test('low mood is persisted and creates LOW_MOOD_TODAY alert', async () => {
  const answers = { a: 'A', b: 'A', c: 'A', d: 'A', e: 'A' };
  const score = computeScore(answers);
  assert.equal(score, 5);
  assert.equal(isLowMood(score, 6), true);

  const userId = 101;

  // Persist mood entry
  const saved = await saveAnswers(userId, score);
  assert.equal(saved.ok, true);
  assert.equal(saved.userId, userId);
  assert.equal(saved.score, score);
  assert.ok(saved.entry && saved.entry.created_at, 'created_at should be set');

  // Insert alert for that entry/day
  const alertRes = await addLowMoodAlert({
    userId,
    moodEntryId: null, // saveAnswers doesn’t currently return id
    score,
    createdAt: saved.entry.created_at,
  });
  assert.equal(alertRes.inserted, true);
});

/**
 * TEST 2: Non-low mood (score >= 6) is persisted; no alert is needed.
 * We prove isLowMood=false and intentionally DO NOT call addLowMoodAlert().
 */
test('non-low mood is persisted; no alert when score >= threshold', async () => {
  const answers = { a: 'D', b: 'C', c: 'D' }; // 4+3+4 = 11
  const score = computeScore(answers);
  assert.equal(score >= 6, true);
  assert.equal(isLowMood(score, 6), false);

  const userId = 202;

  const saved = await saveAnswers(userId, score);
  assert.equal(saved.ok, true);
  assert.equal(saved.userId, userId);
  assert.equal(saved.score, score);
  assert.ok(saved.entry && saved.entry.created_at, 'created_at should be set');

  // no alert call here on purpose
});

/**
 * TEST 3: Guard — saveAnswers should return NO_USER when userId is missing.
 */
test('saveAnswers returns NO_USER when userId is missing', async () => {
  const answers = { a: 'A', b: 'A', c: 'A', d: 'A', e: 'A' };
  const score = computeScore(answers);
  const res = await saveAnswers(undefined, score);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'NO_USER');
});


