/**
 * Run manifest reader. Reads run-manifest.json files written by
 * playwright-batch-runner (or any compatible runner) after test execution.
 *
 * The manifest records which batches actually ran for a given runner.
 * This is the bridge that enables cross-coverage detection: if a scope
 * has coverage but its batch didn't run, the coverage is incidental.
 *
 * Expected manifest location:
 *   <metricsDir>/<runner>-coverage/run-manifest.json
 *
 * Manifest shape:
 *   {
 *     "runner": "e2e",
 *     "batches": ["foundation", "experience"],
 *     "allBatches": ["foundation", "experience", "commerce"],
 *     "tiers": ["tests"],
 *     "pinned": false,
 *     "results": { "foundation": "pass", "experience": "fail" }
 *   }
 */
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';

/**
 * Read a single run manifest for a runner.
 *
 * @param {string} metricsDir - metrics root directory
 * @param {string} runner - runner name (e.g. "e2e", "browser")
 * @returns {object|null}
 */
export function readManifest(metricsDir, runner) {
  const manifestPath = join(metricsDir, `${runner}-coverage`, 'run-manifest.json');
  if (!existsSync(manifestPath)) return null;
  try {
    return JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Read all run manifests found in the metrics directory.
 *
 * @param {string} metricsDir - metrics root directory
 * @returns {Map<string, object>} runner name -> manifest
 */
export function readAllManifests(metricsDir) {
  const manifests = new Map();
  if (!existsSync(metricsDir)) return manifests;

  try {
    for (const entry of readdirSync(metricsDir)) {
      if (!entry.endsWith('-coverage')) continue;
      const runner = entry.replace('-coverage', '');
      const manifest = readManifest(metricsDir, runner);
      if (manifest) manifests.set(runner, manifest);
    }
  } catch { /* unreadable dir */ }

  return manifests;
}

/**
 * Check if a batch actually ran for a given runner.
 *
 * @param {object|null} manifest - parsed run manifest
 * @param {string} batchName - batch to check
 * @returns {boolean}
 */
export function batchRan(manifest, batchName) {
  if (!manifest || !manifest.batches) return false;
  return manifest.batches.includes(batchName);
}

/**
 * Get batches that have coverage but didn't run (cross-coverage candidates).
 *
 * @param {object|null} manifest - parsed run manifest
 * @param {string[]} batchesWithCoverage - batches that have coverage data
 * @returns {string[]} batches with incidental coverage
 */
export function crossBatchCandidates(manifest, batchesWithCoverage) {
  if (!manifest || !manifest.batches) return batchesWithCoverage;
  const ranSet = new Set(manifest.batches);
  return batchesWithCoverage.filter(b => !ranSet.has(b));
}
