import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {simpleMatch} from '../../core/glob.js';

describe('simpleMatch', () => {
  it('matches exact path', () => {
    assert.ok(simpleMatch('src/index.js', 'src/index.js'));
  });

  it('rejects non-matching path', () => {
    assert.ok(!simpleMatch('src/index.js', 'src/other.js'));
  });

  it('matches * wildcard (single segment)', () => {
    assert.ok(simpleMatch('src/*.js', 'src/index.js'));
    assert.ok(!simpleMatch('src/*.js', 'src/sub/index.js'));
  });

  it('matches ** wildcard (multi segment)', () => {
    assert.ok(simpleMatch('src/**', 'src/index.js'));
    assert.ok(simpleMatch('src/**', 'src/sub/deep/file.js'));
  });

  it('matches **/*.ext pattern', () => {
    assert.ok(simpleMatch('**/*.js', 'src/index.js'));
    assert.ok(simpleMatch('**/*.js', 'deep/nested/file.js'));
    assert.ok(!simpleMatch('**/*.js', 'src/index.ts'));
  });

  it('matches ? wildcard', () => {
    assert.ok(simpleMatch('src/?.js', 'src/a.js'));
    assert.ok(!simpleMatch('src/?.js', 'src/ab.js'));
  });

  it('handles brace expansion', () => {
    assert.ok(simpleMatch('src/**/*.{js,ts}', 'src/index.js'));
    assert.ok(simpleMatch('src/**/*.{js,ts}', 'src/index.ts'));
    assert.ok(!simpleMatch('src/**/*.{js,ts}', 'src/index.css'));
  });

  it('handles test file patterns', () => {
    assert.ok(simpleMatch('**/*.test.*', 'src/api/handler.test.js'));
    assert.ok(simpleMatch('**/*.spec.*', 'test/auth.spec.ts'));
    assert.ok(!simpleMatch('**/*.test.*', 'src/api/handler.js'));
  });

  it('matches directory patterns', () => {
    assert.ok(simpleMatch('test/**', 'test/foo.js'));
    assert.ok(simpleMatch('test/**', 'test/sub/bar.js'));
    assert.ok(!simpleMatch('test/**', 'src/test.js'));
  });
});
