import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {buildContext, aggregateScope, scopeFiles} from '../../core/context.js';
import {loadConfig} from '../../core/config.js';
import {join} from 'node:path';

const EXAMPLE_DIR = join(import.meta.dirname, '../../example');

async function getCtx() {
  const config = await loadConfig(EXAMPLE_DIR, join(EXAMPLE_DIR, 'apptest77.config.js'));
  return buildContext(config);
}

describe('buildContext', () => {
  it('builds a frozen context', async () => {
    const ctx = await getCtx();
    assert.ok(Object.isFrozen(ctx));
    assert.ok(ctx.scopes);
    assert.ok(ctx.strategies);
    assert.ok(ctx.metrics);
  });

  it('loads metrics from flat files', async () => {
    const ctx = await getCtx();
    assert.ok(ctx.metrics.api);
    assert.ok(ctx.metrics.api.unit);
    assert.equal(ctx.metrics.api.unit.summary.pct, 90);
  });

  it('returns null for missing strategy metrics', async () => {
    const ctx = await getCtx();
    // auth has no e2e metrics file
    assert.equal(ctx.metrics.auth.e2e, null);
  });
});

describe('aggregateScope', () => {
  it('aggregates across strategies', async () => {
    const ctx = await getCtx();
    const agg = aggregateScope(ctx, 'api');
    assert.ok(agg.totalStatements > 0);
    assert.ok(agg.coveredStatements > 0);
    assert.ok(agg.pct > 0);
    assert.ok(agg.byStrategy.unit);
    assert.ok(agg.byStrategy.e2e);
  });

  it('returns 0 for scope with no data', async () => {
    const ctx = await getCtx();
    const agg = aggregateScope(ctx, 'nonexistent');
    assert.equal(agg.totalStatements, 0);
    assert.equal(agg.pct, 0);
  });
});

describe('scopeFiles', () => {
  it('returns per-file data for a scope+strategy', async () => {
    const ctx = await getCtx();
    const files = scopeFiles(ctx, 'api', 'unit');
    assert.ok(files['src/api/handler.js']);
    assert.equal(files['src/api/handler.js'].statements, 80);
  });

  it('returns empty for missing combo', async () => {
    const ctx = await getCtx();
    const files = scopeFiles(ctx, 'auth', 'e2e');
    assert.deepStrictEqual(files, {});
  });
});
