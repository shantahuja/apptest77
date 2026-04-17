import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {checkNoDangleTests} from '../../rules/no-dangle-tests.js';

describe('checkNoDangleTests', () => {
  it('passes when all coverage data keys match known scopes', () => {
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      raw: {'api.unit': {files: {'src/api/handler.js': {statements: 100, covered: 80}}}}
    };
    assert.equal(checkNoDangleTests(ctx).length, 0);
  });

  it('flags coverage files for unknown scopes', () => {
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      raw: {
        'api.unit': {files: {'src/api/handler.js': {statements: 100, covered: 80}}},
        'orphan.unit': {files: {'src/orphan/thing.js': {statements: 50, covered: 20}}}
      }
    };
    const findings = checkNoDangleTests(ctx);
    assert.equal(findings.length, 1);
    assert.ok(findings[0].message.includes('orphan'));
    assert.ok(findings[0].data.files.includes('orphan.unit'));
  });

  it('flags multiple unknown scopes', () => {
    const ctx = {
      scopes: {api: {}},
      raw: {
        'api.unit': {},
        'legacy.smoke': {},
        'legacy.browser': {},
        'old.unit': {}
      }
    };
    const findings = checkNoDangleTests(ctx);
    assert.equal(findings.length, 1);
    assert.equal(findings[0].data.count, 3);
    assert.ok(findings[0].message.includes('legacy'));
    assert.ok(findings[0].message.includes('old'));
  });

  it('returns empty when no raw data exists', () => {
    const ctx = {
      scopes: {api: {strategies: ['unit']}},
      raw: {}
    };
    assert.equal(checkNoDangleTests(ctx).length, 0);
  });
});
