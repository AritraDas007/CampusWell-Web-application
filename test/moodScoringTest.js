// test/moodScoringTest.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeScore } from '../services/mood.service.js';

test('computeScore sums A..D values across answers', () => {
  assert.equal(computeScore({ q1: 'A', q2: 'A', q3: 'A', q4: 'A', q5: 'A' }), 5);
  assert.equal(computeScore({ q1: 'D', q2: 'D', q3: 'D', q4: 'D', q5: 'D' }), 20);
  assert.equal(computeScore({ q1: 'C', q2: 'D', q3: 'B', q4: 'C', q5: 'D' }), 3 + 4 + 2 + 3 + 4);
});

test('computeScore ignores invalid/missing values', () => {
  assert.equal(computeScore({ q1: 'A', q2: '', q3: null, q4: 'Z' }), 1);
  assert.equal(computeScore({}), 0);
});

