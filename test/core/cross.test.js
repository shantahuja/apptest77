import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {detectCross, summarizeCross} from '../../core/cross.js';

describe('detectCross', () => {
  it('detects cross-coverage between test types', () => {
    const metrics = {
      integration: {
        files: {
          'src/handler.js': {statements: 100, covered: 90},
          'src/router.js': {statements: 80, covered: 70}
        }
      },
      playwright: {
        files: {
          'src/handler.js': {statements: 100, covered: 60},
          'src/router.js': {statements: 80, covered: 40}
        }
      }
    };

    const entries = detectCross(metrics);
    // integration owns both files (higher coverage)
    // playwright has cross-coverage on both
    assert.ok(entries.length > 0);
    assert.ok(entries.every(e => e.crossType === 'playwright'));
    assert.ok(entries.every(e => e.ownType === 'integration'));
  });

  it('returns empty when no overlap', () => {
    const metrics = {
      unit: {
        files: {'src/a.js': {statements: 100, covered: 80}}
      },
      e2e: {
        files: {'src/b.js': {statements: 100, covered: 70}}
      }
    };

    const entries = detectCross(metrics);
    assert.equal(entries.length, 0);
  });

  it('returns empty for single test type', () => {
    const metrics = {
      unit: {
        files: {'src/a.js': {statements: 100, covered: 80}}
      }
    };
    assert.equal(detectCross(metrics).length, 0);
  });

  it('handles 0% cross-coverage (not flagged)', () => {
    const metrics = {
      integration: {
        files: {'src/a.js': {statements: 100, covered: 90}}
      },
      playwright: {
        files: {'src/a.js': {statements: 100, covered: 0}}
      }
    };
    const entries = detectCross(metrics);
    assert.equal(entries.length, 0);
  });
});

describe('summarizeCross', () => {
  it('aggregates cross entries by type pair', () => {
    const entries = [
      {file: 'a.js', ownType: 'integration', crossType: 'playwright', ownPct: 90, crossPct: 60},
      {file: 'b.js', ownType: 'integration', crossType: 'playwright', ownPct: 85, crossPct: 40}
    ];

    const summary = summarizeCross(entries);
    assert.equal(summary.length, 1);
    assert.equal(summary[0].ownType, 'integration');
    assert.equal(summary[0].crossType, 'playwright');
    assert.equal(summary[0].fileCount, 2);
    assert.equal(summary[0].avgCrossPct, 50);
  });

  it('returns empty for no entries', () => {
    assert.equal(summarizeCross([]).length, 0);
  });
});
