import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {checkMinCoverage} from '../../rules/min-coverage.js';

function makeCtx(scopeMetrics) {
  return {
    scopes: Object.fromEntries(Object.keys(scopeMetrics).map(k => [k, {strategies: Object.keys(scopeMetrics[k])}])),
    metrics: Object.fromEntries(
      Object.entries(scopeMetrics).map(([scope, strategies]) => [
        scope,
        Object.fromEntries(
          Object.entries(strategies).map(([s, data]) => [s, {summary: data}])
        )
      ])
    )
  };
}

describe('checkMinCoverage', () => {
  it('passes when all scopes meet threshold', () => {
    const ctx = makeCtx({
      api: {unit: {statements: 100, covered: 90, pct: 90}},
      auth: {unit: {statements: 100, covered: 85, pct: 85}}
    });
    const findings = checkMinCoverage(ctx, {threshold: 80});
    assert.equal(findings.length, 0);
  });

  it('flags scopes below threshold', () => {
    const ctx = makeCtx({
      api: {unit: {statements: 100, covered: 90, pct: 90}},
      auth: {unit: {statements: 100, covered: 40, pct: 40}}
    });
    const findings = checkMinCoverage(ctx, {threshold: 80});
    assert.equal(findings.length, 1);
    assert.equal(findings[0].scope, 'auth');
    assert.ok(findings[0].message.includes('40'));
  });

  it('flags scopes with no data', () => {
    const ctx = {
      scopes: {empty: {strategies: ['unit']}},
      metrics: {empty: {unit: null}}
    };
    const findings = checkMinCoverage(ctx, {threshold: 80});
    assert.equal(findings.length, 1);
    assert.ok(findings[0].message.includes('no metrics'));
  });

  it('uses default threshold of 80', () => {
    const ctx = makeCtx({
      api: {unit: {statements: 100, covered: 75, pct: 75}}
    });
    const findings = checkMinCoverage(ctx);
    assert.equal(findings.length, 1);
  });
});
