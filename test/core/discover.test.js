import {describe, it, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {discoverAll, discoverBatches, isTestFile} from '../../core/discover.js';

const TMP = join(import.meta.dirname, '.tmp-discover');

describe('isTestFile', () => {
  it('matches .test.js', () => assert.ok(isTestFile('foo.test.js')));
  it('matches .spec.ts', () => assert.ok(isTestFile('bar.spec.ts')));
  it('matches .smoke.mjs', () => assert.ok(isTestFile('baz.smoke.mjs')));
  it('matches .integration.js', () => assert.ok(isTestFile('api.integration.js')));
  it('rejects regular files', () => assert.ok(!isTestFile('index.js')));
  it('rejects .test in path', () => assert.ok(!isTestFile('test.js')));
});

describe('discoverBatches', () => {
  before(() => {
    mkdirSync(join(TMP, 'batch-a'), {recursive: true});
    mkdirSync(join(TMP, 'batch-b'), {recursive: true});
    mkdirSync(join(TMP, 'empty-dir'), {recursive: true});
    writeFileSync(join(TMP, 'batch-a', 'login.test.js'), '');
    writeFileSync(join(TMP, 'batch-a', 'signup.test.js'), '');
    writeFileSync(join(TMP, 'batch-b', 'profile.spec.ts'), '');
  });

  after(() => rmSync(TMP, {recursive: true, force: true}));

  it('finds batch directories with test files', () => {
    const batches = discoverBatches(TMP);
    assert.equal(batches.length, 2);
    assert.equal(batches[0].name, 'batch-a');
    assert.equal(batches[0].files, 2);
    assert.equal(batches[1].name, 'batch-b');
    assert.equal(batches[1].files, 1);
  });

  it('skips empty directories', () => {
    const batches = discoverBatches(TMP);
    const names = batches.map(b => b.name);
    assert.ok(!names.includes('empty-dir'));
  });
});

describe('discoverAll', () => {
  const ROOT = join(import.meta.dirname, '.tmp-discover-all');

  before(() => {
    // experience/playwright/batch-login/
    mkdirSync(join(ROOT, 'experience', 'playwright', 'batch-login'), {recursive: true});
    writeFileSync(join(ROOT, 'experience', 'playwright', 'batch-login', 'login.test.js'), '');

    // experience/browser/batch-ui/
    mkdirSync(join(ROOT, 'experience', 'browser', 'batch-ui'), {recursive: true});
    writeFileSync(join(ROOT, 'experience', 'browser', 'batch-ui', 'render.test.js'), '');

    // services/integration/batch-api/
    mkdirSync(join(ROOT, 'services', 'integration', 'batch-api'), {recursive: true});
    writeFileSync(join(ROOT, 'services', 'integration', 'batch-api', 'api.spec.ts'), '');

    // node_modules should be skipped
    mkdirSync(join(ROOT, 'node_modules', 'playwright', 'batch-x'), {recursive: true});
    writeFileSync(join(ROOT, 'node_modules', 'playwright', 'batch-x', 'x.test.js'), '');
  });

  after(() => rmSync(ROOT, {recursive: true, force: true}));

  it('discovers apps with test types', () => {
    const result = discoverAll(ROOT, ['playwright', 'browser', 'smoke', 'integration']);
    assert.equal(result.total.apps, 2);
    assert.ok(result.apps.experience);
    assert.ok(result.apps.services);
  });

  it('finds test types within apps', () => {
    const result = discoverAll(ROOT, ['playwright', 'browser', 'smoke', 'integration']);
    assert.ok(result.apps.experience.playwright);
    assert.ok(result.apps.experience.browser);
    assert.ok(result.apps.services.integration);
  });

  it('counts batches correctly', () => {
    const result = discoverAll(ROOT, ['playwright', 'browser', 'smoke', 'integration']);
    assert.equal(result.total.batches, 3);
  });

  it('skips node_modules', () => {
    const result = discoverAll(ROOT, ['playwright', 'browser', 'smoke', 'integration']);
    assert.ok(!result.apps.node_modules);
  });
});
