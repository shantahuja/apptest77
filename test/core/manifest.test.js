import {describe, it, beforeEach, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync, rmSync, existsSync} from 'node:fs';
import {join} from 'node:path';
import {readManifest, readAllManifests, batchRan, crossBatchCandidates} from '../../core/manifest.js';

const TMP = join(import.meta.dirname, '_tmp_manifest');

describe('manifest: readManifest', () => {
  beforeEach(() => mkdirSync(join(TMP, 'e2e-coverage'), {recursive: true}));
  afterEach(() => rmSync(TMP, {recursive: true, force: true}));

  it('reads a valid manifest', () => {
    const manifest = {runner: 'e2e', batches: ['foundation', 'experience'], allBatches: ['foundation', 'experience', 'commerce']};
    writeFileSync(join(TMP, 'e2e-coverage', 'run-manifest.json'), JSON.stringify(manifest));
    const result = readManifest(TMP, 'e2e');
    assert.deepStrictEqual(result.batches, ['foundation', 'experience']);
  });

  it('returns null for missing manifest', () => {
    assert.strictEqual(readManifest(TMP, 'browser'), null);
  });

  it('returns null for invalid JSON', () => {
    writeFileSync(join(TMP, 'e2e-coverage', 'run-manifest.json'), 'not json');
    assert.strictEqual(readManifest(TMP, 'e2e'), null);
  });
});

describe('manifest: readAllManifests', () => {
  beforeEach(() => {
    mkdirSync(join(TMP, 'e2e-coverage'), {recursive: true});
    mkdirSync(join(TMP, 'browser-coverage'), {recursive: true});
  });
  afterEach(() => rmSync(TMP, {recursive: true, force: true}));

  it('reads all manifests from directory', () => {
    writeFileSync(join(TMP, 'e2e-coverage', 'run-manifest.json'), JSON.stringify({runner: 'e2e', batches: ['a']}));
    writeFileSync(join(TMP, 'browser-coverage', 'run-manifest.json'), JSON.stringify({runner: 'browser', batches: ['b']}));
    const result = readAllManifests(TMP);
    assert.strictEqual(result.size, 2);
    assert.ok(result.has('e2e'));
    assert.ok(result.has('browser'));
  });

  it('returns empty map for nonexistent directory', () => {
    const result = readAllManifests('/nonexistent/path');
    assert.strictEqual(result.size, 0);
  });
});

describe('manifest: batchRan', () => {
  it('returns true when batch is in manifest', () => {
    assert.ok(batchRan({batches: ['foundation', 'experience']}, 'foundation'));
  });

  it('returns false when batch is not in manifest', () => {
    assert.ok(!batchRan({batches: ['foundation']}, 'commerce'));
  });

  it('returns false for null manifest', () => {
    assert.ok(!batchRan(null, 'foundation'));
  });
});

describe('manifest: crossBatchCandidates', () => {
  it('identifies batches with coverage that did not run', () => {
    const manifest = {batches: ['foundation']};
    const result = crossBatchCandidates(manifest, ['foundation', 'experience', 'commerce']);
    assert.deepStrictEqual(result, ['experience', 'commerce']);
  });

  it('returns all batches when manifest is null', () => {
    const result = crossBatchCandidates(null, ['foundation', 'experience']);
    assert.deepStrictEqual(result, ['foundation', 'experience']);
  });

  it('returns empty when all batches ran', () => {
    const manifest = {batches: ['foundation', 'experience']};
    const result = crossBatchCandidates(manifest, ['foundation', 'experience']);
    assert.deepStrictEqual(result, []);
  });
});
