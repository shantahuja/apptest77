import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {classifyChanges, resolveImpact} from '../../commands/affected.js';

describe('classifyChanges', () => {
  const sourceConfig = {
    include: ['src/**'],
    exclude: ['**/node_modules/**'],
    tests: ['**/*.test.*', '**/*.spec.*', 'test/**']
  };

  it('classifies source files', () => {
    const result = classifyChanges(['src/api/handler.js'], sourceConfig);
    assert.equal(result.source.length, 1);
    assert.equal(result.test.length, 0);
  });

  it('classifies test files', () => {
    const result = classifyChanges(['src/api/handler.test.js'], sourceConfig);
    assert.equal(result.test.length, 1);
    assert.equal(result.source.length, 0);
  });

  it('classifies excluded as other', () => {
    const result = classifyChanges(['node_modules/pkg/index.js'], sourceConfig);
    assert.equal(result.other.length, 1);
  });

  it('handles mixed files', () => {
    const files = [
      'src/api/handler.js',
      'src/api/handler.test.js',
      'node_modules/foo/bar.js',
      'test/integration/api.spec.ts'
    ];
    const result = classifyChanges(files, sourceConfig);
    assert.equal(result.source.length, 1);
    assert.equal(result.test.length, 2);
    assert.equal(result.other.length, 1);
  });
});

describe('resolveImpact', () => {
  const scopes = {
    api: {include: ['src/api/**'], exclude: []},
    auth: {include: ['src/auth/**'], exclude: []},
    shared: {include: ['src/shared/**'], exclude: []}
  };

  it('resolves affected scopes from source files', () => {
    const result = resolveImpact(['src/api/handler.js'], scopes);
    assert.deepStrictEqual(result.scopes, ['api']);
    assert.deepStrictEqual(result.plan.api, ['src/api/handler.js']);
  });

  it('resolves multiple scopes', () => {
    const files = ['src/api/handler.js', 'src/auth/session.js'];
    const result = resolveImpact(files, scopes);
    assert.deepStrictEqual(result.scopes, ['api', 'auth']);
  });

  it('returns empty for unrelated files', () => {
    const result = resolveImpact(['README.md'], scopes);
    assert.equal(result.scopes.length, 0);
  });

  it('handles file matching multiple scopes', () => {
    const overlapping = {
      broad: {include: ['src/**'], exclude: []},
      specific: {include: ['src/api/**'], exclude: []}
    };
    const result = resolveImpact(['src/api/handler.js'], overlapping);
    assert.ok(result.scopes.includes('broad'));
    assert.ok(result.scopes.includes('specific'));
  });
});
