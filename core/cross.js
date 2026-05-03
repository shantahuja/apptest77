/**
 * Cross-coverage analysis. Detects when one test type incidentally
 * covers files that belong to another test type's scope.
 *
 * Example: playwright E2E runs might cover files that are "owned" by
 * the browser test suite. That coverage is incidental, not intentional.
 *
 * This helps answer: "If I remove the browser tests, would playwright
 * still cover those files?"
 */
import {simpleMatch} from './glob.js';

/**
 * Detect cross-coverage between test types within an app.
 *
 * @param {object} appMetrics - { testType: { files: { path: {statements, covered} } } }
 * @returns {Array<{file: string, ownType: string, crossType: string, ownPct: number, crossPct: number}>}
 */
export function detectCross(appMetrics, regressions = {}) {
  const entries = [];

  // Build a map of which test type "owns" each file
  // Owner = config-driven regressions first, then highest coverage
  const fileOwners = assignOwners(appMetrics, regressions);

  // Now find cross-coverage: files covered by a type that doesn't own them
  for (const [testType, data] of Object.entries(appMetrics)) {
    if (!data || !data.files) continue;

    for (const [file, coverage] of Object.entries(data.files)) {
      const owner = fileOwners[file];
      if (!owner || owner.type === testType) continue;

      const pct = coverage.statements > 0
        ? Math.round((coverage.covered / coverage.statements) * 100)
        : 0;

      if (pct > 0) {
        entries.push({
          file,
          ownType: owner.type,
          crossType: testType,
          ownPct: owner.pct,
          crossPct: pct
        });
      }
    }
  }

  return entries.sort((a, b) => b.crossPct - a.crossPct);
}

/**
 * For each file, determine which test type "owns" it
 * (highest coverage = owner).
 */
function assignOwners(appMetrics, regressions = {}) {
  const owners = {};

  // Phase 1: highest-coverage heuristic
  for (const [testType, data] of Object.entries(appMetrics)) {
    if (!data || !data.files) continue;

    for (const [file, coverage] of Object.entries(data.files)) {
      const pct = coverage.statements > 0
        ? Math.round((coverage.covered / coverage.statements) * 100)
        : 0;

      if (!owners[file] || pct > owners[file].pct) {
        owners[file] = {type: testType, pct};
      }
    }
  }

  // Phase 2: config-driven overrides from regressions
  // regressions format: { 'unit': ['src/handlers/**'], 'e2e': ['src/pages/**'] }
  if (regressions && Object.keys(regressions).length > 0) {
    for (const [pinnedType, patterns] of Object.entries(regressions)) {
      if (!Array.isArray(patterns)) continue;
      for (const file of Object.keys(owners)) {
        for (const pattern of patterns) {
          if (simpleMatch(pattern, file)) {
            owners[file] = {type: pinnedType, pct: owners[file].pct, pinned: true};
            break;
          }
        }
      }
    }
  }

  return owners;
}

/**
 * Build cross-coverage data for all scopes in a context.
 *
 * Iterates scopes, collects strategy-level file maps, runs detectCross +
 * summarizeCross, and returns per-scope summaries. Shared by check.js,
 * report.js, and console.js to avoid duplicating the iteration pattern.
 *
 * @param {object} ctx - governance context
 * @returns {Array<{scope: string, ownType: string, crossType: string, fileCount: number, avgCrossPct: number}>}
 */
export function crossDataForAllScopes(ctx) {
  const results = [];

  for (const scopeName of Object.keys(ctx.scopes).sort()) {
    const strategyMetrics = ctx.metrics[scopeName] || {};
    const appMetrics = {};

    for (const [strategy, data] of Object.entries(strategyMetrics)) {
      if (data && data.files) appMetrics[strategy] = data;
    }

    if (Object.keys(appMetrics).length < 2) continue;

    const crossEntries = detectCross(appMetrics, ctx.scopes[scopeName].regressions || {});
    if (crossEntries.length === 0) continue;

    const summary = summarizeCross(crossEntries);
    for (const s of summary) {
      results.push({scope: scopeName, ...s});
    }
  }

  return results;
}

/**
 * Summarize cross-coverage for an app as aggregate numbers per test type pair.
 *
 * @param {Array} crossEntries - output of detectCross
 * @returns {Array<{ownType: string, crossType: string, fileCount: number, avgCrossPct: number}>}
 */
export function summarizeCross(crossEntries) {
  const buckets = {};

  for (const e of crossEntries) {
    const key = `${e.ownType}|${e.crossType}`;
    if (!buckets[key]) {
      buckets[key] = {ownType: e.ownType, crossType: e.crossType, files: [], totalPct: 0};
    }
    buckets[key].files.push(e.file);
    buckets[key].totalPct += e.crossPct;
  }

  return Object.values(buckets).map(b => ({
    ownType: b.ownType,
    crossType: b.crossType,
    fileCount: b.files.length,
    files: b.files,
    avgCrossPct: Math.round(b.totalPct / b.files.length)
  })).sort((a, b) => b.fileCount - a.fileCount);
}
