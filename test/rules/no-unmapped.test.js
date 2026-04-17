import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {checkNoUnmapped} from '../../rules/no-unmapped.js';

describe('checkNoUnmapped', () => {
  it('passes when all metric files are in a scope', () => {
    const ctx = {
      scopes: {api: {include: ['src/api/**'], exclude: []}},
      raw: {'api.unit': {files: {'src/api/handler.js': {statements: 100, covered: 80}}}}
    };
    assert.equal(checkNoUnmapped(ctx).length, 0);
  });

  it('flags files not claimed by any scope', () => {
    const ctx = {
      scopes: {api: {include: ['src/api/**'], exclude: []}},
      raw: {'api.unit': {files: {
        'src/api/handler.js': {statements: 100, covered: 80},
        'src/other/widget.js': {statements: 50, covered: 40}
      }}}
    };
    const findings = checkNoUnmapped(ctx);
    assert.equal(findings.length, 1);
    assert.ok(findings[0].message.includes('1 source file'));
  });

  it('returns empty for no metrics', () => {
    const ctx = {
      scopes: {api: {include: ['src/api/**'], exclude: []}},
      raw: {}
    };
    assert.equal(checkNoUnmapped(ctx).length, 0);
  });

  it('respects scope exclude patterns', () => {
    const ctx = {
      scopes: {api: {include: ['src/**'], exclude: ['src/vendor/**']}},
      raw: {'api.unit': {files: {
        'src/api/handler.js': {statements: 100, covered: 80},
        'src/vendor/lib.js': {statements: 50, covered: 30}
      }}}
    };
    const findings = checkNoUnmapped(ctx);
    assert.equal(findings.length, 1);
    assert.ok(findings[0].data.files.includes('src/vendor/lib.js'));
  });
});
