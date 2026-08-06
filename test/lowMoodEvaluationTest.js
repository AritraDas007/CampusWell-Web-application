// test/lowMoodEvaluation.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLowMood } from '../services/crisis.alert.js';

// The default threshold is Number(process.env.CRISIS_THRESHOLD || 6)
// We'll test explicitly with a threshold so the test is stable.
const THRESH = 6;

test('isLowMood returns true for scores below threshold', () => {
  assert.equal(isLowMood(0, THRESH), true);
  assert.equal(isLowMood(5, THRESH), true);
});

test('isLowMood returns false for scores equal/above threshold', () => {
  assert.equal(isLowMood(6, THRESH), false);
  assert.equal(isLowMood(10, THRESH), false);
});

test('isLowMood throws on invalid input', () => {
  assert.throws(() => isLowMood('A', THRESH));
  assert.throws(() => isLowMood(NaN, THRESH));
  assert.throws(() => isLowMood(undefined, THRESH));
});
