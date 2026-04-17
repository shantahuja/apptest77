import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {checkNoRedundantTiers} from '../../rules/no-redundant-tiers.js';

describe('checkNoRedundantTiers', () => {
  it('passes when strategies cover different files', () => {
    const ctx = {
      scopes: {api: {strategies: ['unit', 'e2e'], exclude: []}},
      strategies: {unit: {cost: 0}, e2e: {cost: 4}},
      metrics: {
        api: {
          unit: {files: {'a.js': {statements: 100, covered: 80}}},
          e2e: {files: {'b.js': {statements: 100, covered: 90}}}
        }
      }
    };
    assert.equal(checkNoRedundantTiers(ctx).length, 0);
  });

  it('flags when expensive strategy is fully redundant with cheap one', () => {
    const files = {
      'a.js': {statements: 100, covered: 90},
      'b.js': {statements: 100, covered: 85}
    };
    const ctx = {
      scopes: {api: {strategies: ['unit', 'e2e'], exclude: []}},
      strategies: {unit: {cost: 0}, e2e: {cost: 4}},
      metrics: {
        api: {
          unit: {files},
          e2e: {files}
        }
      }
    };
    const findings = checkNoRedundantTiers(ctx, {margin: 5});
    assert.equal(findings.length, 1);
    assert.ok(findings[0].message.includes('redundant'));
    assert.equal(findings[0].data.expensive, 'e2e');
    assert.equal(findings[0].data.cheap, 'unit');
  });

  it('does not flag when only one strategy', () => {
    const ctx = {
      scopes: {api: {strategies: ['unit'], exclude: []}},
      strategies: {unit: {cost: 0}},
      metrics: {api: {unit: {files: {'a.js': {statements: 100, covered: 80}}}}}
    };
    assert.equal(checkNoRedundantTiers(ctx).length, 0);
  });

  it('does not flag when expensive covers significantly more', () => {
    const ctx = {
      scopes: {api: {strategies: ['unit', 'e2e'], exclude: []}},
      strategies: {unit: {cost: 0}, e2e: {cost: 4}},
      metrics: {
        api: {
          unit: {files: {'a.js': {statements: 100, covered: 30}}},
          e2e: {files: {'a.js': {statements: 100, covered: 90}}}
        }
      }
    };
    assert.equal(checkNoRedundantTiers(ctx, {margin: 5}).length, 0);
  });

  it('excludes regression-protected files from expensive redundancy', () => {
    const files = {
      'src/search/bar.js': {statements: 100, covered: 90},
      'src/layout/nav.js': {statements: 100, covered: 85}
    };
    const ctx = {
      scopes: {app: {
        strategies: ['unit', 'e2e'],
        exclude: [],
        regressions: {e2e: ['src/search/**']}
      }},
      strategies: {unit: {cost: 0}, e2e: {cost: 4}},
      metrics: {
        app: {
          unit: {files},
          e2e: {files}
        }
      }
    };
    const findings = checkNoRedundantTiers(ctx, {margin: 5});
    // e2e should NOT be flagged as fully redundant because search is protected
    // Only nav.js is eligible (1 file), so 100% of eligible = redundant
    const expensiveFindings = findings.filter(f => f.data.expensive === 'e2e' && !f.data.reason);
    assert.ok(expensiveFindings.length > 0);
    assert.ok(expensiveFindings[0].message.includes('1 file(s) protected'));
    // unit should be flagged as redundant for search (the flip)
    const flipped = findings.filter(f => f.data.reason === 'regression-protected');
    assert.ok(flipped.length > 0);
    assert.equal(flipped[0].data.cheap, 'unit');
    assert.ok(flipped[0].data.files.includes('src/search/bar.js'));
  });

  it('does not flag expensive at all if all files are protected', () => {
    const files = {'src/search/bar.js': {statements: 100, covered: 90}};
    const ctx = {
      scopes: {app: {
        strategies: ['unit', 'e2e'],
        exclude: [],
        regressions: {e2e: ['src/search/**']}
      }},
      strategies: {unit: {cost: 0}, e2e: {cost: 4}},
      metrics: {
        app: {
          unit: {files},
          e2e: {files}
        }
      }
    };
    const findings = checkNoRedundantTiers(ctx, {margin: 5});
    // e2e should NOT be flagged (0 eligible files)
    const expensiveFindings = findings.filter(f => f.data.expensive === 'e2e' && !f.data.reason);
    assert.equal(expensiveFindings.length, 0);
    // But unit IS flagged as redundant for the protected file
    const flipped = findings.filter(f => f.data.reason === 'regression-protected');
    assert.equal(flipped.length, 1);
    assert.equal(flipped[0].data.cheap, 'unit');
  });
});
