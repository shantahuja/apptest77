import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {checkNoStaleData} from '../../rules/no-stale-data.js';

describe('checkNoStaleData', () => {
  it('passes for fresh data', () => {
    const now = Date.now();
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      raw: {'api.unit': {summary: {}, _lastModified: now - 1000}},
      timestamp: now
    };
    assert.equal(checkNoStaleData(ctx, {maxAgeDays: 7}).length, 0);
  });

  it('flags stale file modification time', () => {
    const now = Date.now();
    const tenDaysAgo = now - (10 * 24 * 60 * 60 * 1000);
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      raw: {'api.unit': {summary: {}, _lastModified: tenDaysAgo}},
      timestamp: now
    };
    const findings = checkNoStaleData(ctx, {maxAgeDays: 7});
    assert.ok(findings.length > 0);
    assert.ok(findings[0].message.includes('days old'));
  });

  it('flags missing metrics file', () => {
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      raw: {},
      timestamp: Date.now()
    };
    const findings = checkNoStaleData(ctx, {maxAgeDays: 7});
    assert.equal(findings.length, 1);
    assert.equal(findings[0].data.reason, 'missing');
  });

  it('checks embedded timestamp', () => {
    const now = Date.now();
    const oldTimestamp = new Date(now - (20 * 24 * 60 * 60 * 1000)).toISOString();
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      raw: {'api.unit': {summary: {}, timestamp: oldTimestamp, _lastModified: now}},
      timestamp: now
    };
    const findings = checkNoStaleData(ctx, {maxAgeDays: 7});
    assert.ok(findings.some(f => f.data.reason === 'stale-timestamp'));
  });

  it('defaults maxAgeDays to 7', () => {
    const now = Date.now();
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      raw: {'api.unit': {summary: {}, _lastModified: now - 1000}},
      timestamp: now
    };
    assert.equal(checkNoStaleData(ctx).length, 0);
  });
});
