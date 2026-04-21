import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {calculateScore} from '../../core/score.js';

describe('calculateScore', () => {
  it('returns full health when no findings', () => {
    const engineResult = {findings: [], ruleResults: {}};
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      metrics: {api: {unit: {summary: {statements: 100, covered: 85, pct: 85}}}}
    };
    const score = calculateScore(engineResult, ctx);
    assert.equal(score.coverage, 85);
    assert.equal(score.richness, 100);
    assert.equal(score.health, 85);
    assert.equal(score.grade, 'B');
  });

  it('reduces health for rule-engine findings', () => {
    const engineResult = {
      findings: [
        {level: 'error', rule: 'min-coverage'},
        {level: 'warn', rule: 'no-ghost-scopes'},
        {level: 'warn', rule: 'no-redundant-tiers'}
      ],
      ruleResults: {}
    };
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      metrics: {api: {unit: {summary: {statements: 100, covered: 80, pct: 80}}}}
    };
    const score = calculateScore(engineResult, ctx);
    assert.equal(score.coverage, 80);
    // weighted penalty: min-coverage error=5, no-ghost-scopes warn=2, no-redundant-tiers warn=1 = 8
    assert.equal(score.richness, 92);
    // health = round(80 * 92 / 100) = 74
    assert.equal(score.health, 74);
  });

  it('caps penalty at 30', () => {
    const findings = [];
    for (let i = 0; i < 20; i++) findings.push({level: 'error', rule: 'test'});
    const engineResult = {findings, ruleResults: {}};
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      metrics: {api: {unit: {summary: {statements: 100, covered: 90, pct: 90}}}}
    };
    const score = calculateScore(engineResult, ctx);
    assert.equal(score.richness, 70);
    // health = round(90 * 70 / 100) = 63
    assert.equal(score.health, 63);
  });

  it('returns 0 for no data', () => {
    const engineResult = {findings: [], ruleResults: {}};
    const ctx = {scopes: {api: {strategies: ['unit']}}, metrics: {}};
    const score = calculateScore(engineResult, ctx);
    assert.equal(score.health, 0);
    assert.equal(score.grade, 'F');
  });

  it('assigns correct grades', () => {
    const makeCtx = (pct) => ({
      scopes: {api: {strategies: ['unit']}},
      metrics: {api: {unit: {summary: {statements: 100, covered: pct, pct}}}}
    });
    const er = {findings: [], ruleResults: {}};
    assert.equal(calculateScore(er, makeCtx(95)).grade, 'A');
    assert.equal(calculateScore(er, makeCtx(85)).grade, 'B');
    assert.equal(calculateScore(er, makeCtx(75)).grade, 'C');
    assert.equal(calculateScore(er, makeCtx(65)).grade, 'D');
    assert.equal(calculateScore(er, makeCtx(50)).grade, 'F');
  });
});
