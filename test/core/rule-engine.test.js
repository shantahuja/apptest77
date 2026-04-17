import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {runChecks, findingsByLevel, findingsByScope} from '../../core/rule-engine.js';

describe('runChecks', () => {
  it('returns findings and counts', () => {
    const ctx = {
      config: {rules: {'min-coverage': {level: 'error', threshold: 80}}},
      scopes: {api: {strategies: ['unit'], include: ['src/api/**'], exclude: []}},
      strategies: {unit: {cost: 0}},
      metrics: {api: {unit: {summary: {statements: 100, covered: 90, pct: 90}, files: {'src/api/handler.js': {statements: 100, covered: 90}}}}},
      raw: {'api.unit': {summary: {statements: 100, covered: 90, pct: 90}, files: {'src/api/handler.js': {statements: 100, covered: 90}}, timestamp: new Date().toISOString()}}
    };
    const result = runChecks(ctx);
    assert.ok(Array.isArray(result.findings));
    assert.ok(typeof result.counts.error === 'number');
    assert.ok(typeof result.counts.warn === 'number');
    assert.ok(typeof result.counts.pass === 'number');
  });

  it('respects rule level = off', () => {
    const ctx = {
      config: {rules: {'min-coverage': {level: 'off'}, 'no-ghost-scopes': {level: 'off'}, 'no-redundant-tiers': {level: 'off'}, 'no-dangle-tests': {level: 'off'}, 'no-stale-data': {level: 'off'}, 'no-unmapped': {level: 'off'}}},
      scopes: {api: {strategies: ['unit'], include: ['src/**'], exclude: []}},
      strategies: {unit: {cost: 0}},
      metrics: {api: {unit: null}},
      raw: {}
    };
    const result = runChecks(ctx);
    assert.equal(result.findings.length, 0);
  });

  it('each finding has rule and level', () => {
    const ctx = {
      config: {rules: {'min-coverage': {level: 'error', threshold: 80}}},
      scopes: {api: {strategies: ['unit'], include: ['src/api/**'], exclude: []}},
      strategies: {unit: {cost: 0}},
      metrics: {api: {unit: {summary: {statements: 100, covered: 50, pct: 50}, files: {'src/api/handler.js': {statements: 100, covered: 50}}}}},
      raw: {'api.unit': {summary: {statements: 100, covered: 50, pct: 50}, files: {'src/api/handler.js': {statements: 100, covered: 50}}, timestamp: new Date().toISOString()}}
    };
    const result = runChecks(ctx);
    for (const f of result.findings) {
      assert.ok(f.rule, 'finding must have rule');
      assert.ok(f.level, 'finding must have level');
    }
  });

  it('detects auth below coverage threshold', () => {
    const ctx = {
      config: {rules: {'min-coverage': {level: 'error', threshold: 80}}},
      scopes: {
        api: {strategies: ['unit'], include: ['src/api/**'], exclude: []},
        auth: {strategies: ['unit'], include: ['src/auth/**'], exclude: []}
      },
      strategies: {unit: {cost: 0}},
      metrics: {
        api: {unit: {summary: {statements: 100, covered: 90, pct: 90}, files: {'src/api/handler.js': {statements: 100, covered: 90}}}},
        auth: {unit: {summary: {statements: 100, covered: 40, pct: 40}, files: {'src/auth/session.js': {statements: 100, covered: 40}}}}
      },
      raw: {
        'api.unit': {summary: {statements: 100, covered: 90, pct: 90}, files: {'src/api/handler.js': {statements: 100, covered: 90}}, timestamp: new Date().toISOString()},
        'auth.unit': {summary: {statements: 100, covered: 40, pct: 40}, files: {'src/auth/session.js': {statements: 100, covered: 40}}, timestamp: new Date().toISOString()}
      }
    };
    const result = runChecks(ctx);
    const authFindings = result.findings.filter(f => f.scope === 'auth' && f.rule === 'min-coverage');
    assert.ok(authFindings.length > 0, 'should flag auth scope');
  });

  it('detects ui ghost scope', () => {
    const ctx = {
      config: {rules: {'no-ghost-scopes': {level: 'warn'}}},
      scopes: {ui: {strategies: ['unit'], include: ['src/ui/**'], exclude: []}},
      strategies: {unit: {cost: 0}},
      metrics: {ui: {unit: {summary: {statements: 100, covered: 0, pct: 0}, files: {'src/ui/button.js': {statements: 100, covered: 0}}}}},
      raw: {'ui.unit': {summary: {statements: 100, covered: 0, pct: 0}, files: {'src/ui/button.js': {statements: 100, covered: 0}}, timestamp: new Date().toISOString()}}
    };
    const result = runChecks(ctx);
    const ghostFindings = result.findings.filter(f => f.rule === 'no-ghost-scopes');
    assert.ok(ghostFindings.length > 0, 'should flag ghost');
  });
});

describe('findingsByLevel', () => {
  it('filters by level', () => {
    const findings = [
      {rule: 'a', level: 'error', message: 'bad'},
      {rule: 'b', level: 'warn', message: 'meh'},
      {rule: 'c', level: 'error', message: 'worse'}
    ];
    assert.equal(findingsByLevel(findings, 'error').length, 2);
    assert.equal(findingsByLevel(findings, 'warn').length, 1);
  });
});

describe('findingsByScope', () => {
  it('groups findings by scope', () => {
    const findings = [
      {rule: 'a', level: 'error', scope: 'api', message: 'x'},
      {rule: 'b', level: 'warn', scope: 'api', message: 'y'},
      {rule: 'c', level: 'error', scope: 'ui', message: 'z'},
      {rule: 'd', level: 'warn', message: 'global'}
    ];
    const grouped = findingsByScope(findings);
    assert.equal(grouped.api.length, 2);
    assert.equal(grouped.ui.length, 1);
    assert.equal(grouped._global.length, 1);
  });
});
