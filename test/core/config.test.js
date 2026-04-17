import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {loadConfig, DEFAULTS} from '../../core/config.js';
import {join} from 'node:path';

const EXAMPLE_DIR = join(import.meta.dirname, '../../example');

describe('loadConfig', () => {
  it('loads a JS config file', async () => {
    const config = await loadConfig(EXAMPLE_DIR, join(EXAMPLE_DIR, 'apptest77.config.js'));
    assert.ok(config.scopes.api);
    assert.ok(config.scopes.auth);
    assert.ok(config.scopes.ui);
    assert.deepStrictEqual(config.scopes.api.strategies, ['unit', 'integration', 'e2e']);
  });

  it('normalizes scopes with defaults', async () => {
    const config = await loadConfig(EXAMPLE_DIR, join(EXAMPLE_DIR, 'apptest77.config.js'));
    assert.ok(Array.isArray(config.scopes.api.include));
    assert.ok(Array.isArray(config.scopes.api.exclude));
    assert.equal(typeof config.scopes.api.description, 'string');
  });

  it('merges strategy defaults', async () => {
    const config = await loadConfig(EXAMPLE_DIR, join(EXAMPLE_DIR, 'apptest77.config.js'));
    assert.equal(config.strategies.unit.cost, 0);
    assert.equal(config.strategies.e2e.cost, 4);
  });

  it('throws for missing scopes', async () => {
    await assert.rejects(
      () => loadConfig('/tmp', '/dev/null'),
      /scopes/
    );
  });

  it('throws for scope without include', async () => {
    // Create an inline config that has a bad scope
    const badConfigPath = join(import.meta.dirname, '.tmp-bad-config.json');
    const {writeFileSync, unlinkSync} = await import('node:fs');
    writeFileSync(badConfigPath, JSON.stringify({scopes: {bad: {description: 'x'}}}));
    try {
      await assert.rejects(
        () => loadConfig(import.meta.dirname, badConfigPath),
        /include/
      );
    } finally {
      unlinkSync(badConfigPath);
    }
  });
});

describe('DEFAULTS', () => {
  it('defines 5 strategies', () => {
    assert.equal(Object.keys(DEFAULTS.strategies).length, 5);
  });

  it('defines 6 rules', () => {
    assert.equal(Object.keys(DEFAULTS.rules).length, 6);
  });
});
