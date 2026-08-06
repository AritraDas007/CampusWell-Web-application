// test/accountServiceTest.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import pool from '../config/db.js';
import { computeAccountAge, tenureTier } from '../services/account.service.js';

const originalQuery = pool.query;

test('computeAccountAge returns {days, years, createdAt} and tier', async () => {
  try {
    // ultra-tolerant mock: any SELECT mentioning created_at will return our fixed row
    pool.query = async (sql, params) => {
      const s = String(sql);
      if (/select/i.test(s) && /created_at/i.test(s)) {
        // pretend account was created exactly 10 days ago
        return {
          rows: [{
            created_at: new Date(Date.now() - 10 * 86_400_000),
            // we also provide `days` so computeAccountAge can read it directly
            days: 10,
          }],
        };
      }
      return { rows: [] };
    };

    const age = await computeAccountAge(123);
    assert.equal(age.days, 10, 'days should be 10');
    assert.equal(age.years, 0, 'years should be floor(10/365) = 0');
    assert.ok(age.createdAt instanceof Date, 'createdAt is a Date');

    const tier = tenureTier(age.days);
    // For 10 days, your function returns "First Month"
    assert.equal(tier, 'First Month');
  } finally {
    pool.query = originalQuery;
  }
});
