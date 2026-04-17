import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {checkNoGhostScopes} from '../../rules/no-ghost-scopes.js';

describe('checkNoGhostScopes', () => {
  it('passes when all strategies have coverage', () => {
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      metrics: {api: {unit: {summary: {statements: 100, covered: 80}}}}
    };
    assert.equal(checkNoGhostScopes(ctx).length, 0);
  });

  it('flags strategies with 0 covered but has statements', () => {
    const ctx = {
      scopes: {ui: {strategies: ['unit', 'browser']}},
      metrics: {
        ui: {
          unit: {summary: {statements: 100, covered: 0}},
          browser: {summary: {statements: 50, covered: 30}}
        }
      }
    };
    const findings = checkNoGhostScopes(ctx);
    assert.equal(findings.length, 1);
    assert.equal(findings[0].scope, 'ui');
    assert.equal(findings[0].strategy, 'unit');
  });

  it('ignores missing metrics (handled by other rules)', () => {
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      metrics: {api: {unit: null}}
    };
    assert.equal(checkNoGhostScopes(ctx).length, 0);
  });

  it('ignores 0 statements with 0 covered', () => {
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      metrics: {api: {unit: {summary: {statements: 0, covered: 0}}}}
    };
    assert.equal(checkNoGhostScopes(ctx).length, 0);
  });
});
