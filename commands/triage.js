/**
 * apptest77 triage - KEEP/INVESTIGATE verdicts per scope.
 *
 * Decision tree priority order:
 *   1. Guardian protection (defect/regression tickets) -> KEEP
 *   2. Unique file coverage (files only this strategy covers) -> KEEP
 *   3. Cross-batch check (coverage exists but batch didn't run) -> INVESTIGATE
 *   4. Coverage delta (adds meaningful lines beyond other runners) -> KEEP
 *   5. Full redundancy (cheaper strategy already covers everything) -> INVESTIGATE
 *
 * If a scope has guardian-protected tests, it's KEEP regardless of
 * coverage or redundancy. You can't remove a defect regression scope
 * without custodian approval.
 */
import {parseArgs} from 'node:util';
import {existsSync, readFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {loadConfig} from '../core/config.js';
import {readAllManifests, batchRan} from '../core/manifest.js';
import {loadGuardians, isGuarded} from '../core/guardians.js';

const HELP = `
apptest77 triage [options]

KEEP/INVESTIGATE verdicts per scope with guardian protection.

Options:
  --config <path>      Config file path (default: auto-discover)
  --guardians <path>   Guardians registry path (default: auto-discover)
  --json               JSON output for CI
  --help               Show this help
`;

export default async function triage(argv) {
  const {values} = parseArgs({
    args: argv,
    options: {
      config: {type: 'string'},
      guardians: {type: 'string'},
      json: {type: 'boolean', default: false},
      help: {type: 'boolean', default: false}
    },
    strict: true
  });

  if (values.help) {
    console.log(HELP.trim());
    process.exit(0);
  }

  const config = await loadConfig(process.cwd(), values.config);
  const metricsDir = resolve(config.metrics || './metrics');
  const strategies = Object.keys(config.strategies || {});
  const strategyCosts = config.strategies || {};

  // Load guardians and manifests
  const guardians = loadGuardians(process.cwd(), values.guardians);
  const manifests = readAllManifests(metricsDir);

  // Build per-scope verdicts
  const verdicts = [];

  for (const scopeName of Object.keys(config.scopes).sort()) {
    // Load all strategy metrics for this scope
    const scopeMetrics = {};
    for (const strategy of strategies) {
      const metricsFile = join(metricsDir, `${scopeName}.${strategy}.json`);
      if (!existsSync(metricsFile)) continue;
      try {
        scopeMetrics[strategy] = JSON.parse(readFileSync(metricsFile, 'utf8'));
      } catch { continue; }
    }

    const activeStrategies = Object.keys(scopeMetrics);
    if (activeStrategies.length === 0) {
      verdicts.push({
        scope: scopeName,
        verdict: 'INVESTIGATE',
        reason: 'no coverage data',
        details: {}
      });
      continue;
    }

    // Check guardian protection first (highest priority)
    const guard = isGuarded(guardians, scopeName);
    if (guard.protected) {
      verdicts.push({
        scope: scopeName,
        verdict: 'KEEP',
        reason: `guardian-protected: ${guard.tickets.join(', ')}`,
        guardianTickets: guard.tickets,
        details: buildDetails(scopeMetrics, manifests, scopeName)
      });
      continue;
    }

    // Check for unique file coverage
    const details = buildDetails(scopeMetrics, manifests, scopeName);
    const uniqueFiles = findUniqueFiles(scopeMetrics);
    if (uniqueFiles.count > 0) {
      verdicts.push({
        scope: scopeName,
        verdict: 'KEEP',
        reason: `uniquely covers ${uniqueFiles.count} file(s) not tested by other strategies`,
        uniqueFiles: uniqueFiles.count,
        details
      });
      continue;
    }

    // Check cross-batch
    const crossStrategies = [];
    for (const strategy of activeStrategies) {
      const manifest = manifests.get(strategy);
      if (manifest && !batchRan(manifest, scopeName)) {
        crossStrategies.push(strategy);
      }
    }
    if (crossStrategies.length === activeStrategies.length && crossStrategies.length > 0) {
      verdicts.push({
        scope: scopeName,
        verdict: 'INVESTIGATE',
        reason: `all coverage is cross-batch (${crossStrategies.join(', ')})`,
        crossBatch: crossStrategies,
        details
      });
      continue;
    }

    // Check coverage delta vs cheaper strategies
    const delta = computeDelta(scopeMetrics, strategyCosts);
    if (delta.marginalLines > 0) {
      verdicts.push({
        scope: scopeName,
        verdict: 'KEEP',
        reason: `adds ${delta.marginalLines} lines (${delta.marginalPct}%) beyond cheaper strategies`,
        delta,
        details
      });
      continue;
    }

    // Full redundancy
    const cheapest = delta.cheapestCovering;
    verdicts.push({
      scope: scopeName,
      verdict: 'INVESTIGATE',
      reason: cheapest
        ? `fully redundant with ${cheapest} (cheaper strategy)`
        : 'no meaningful coverage delta',
      details
    });
  }

  if (values.json) {
    const keepCount = verdicts.filter(v => v.verdict === 'KEEP').length;
    const investigateCount = verdicts.filter(v => v.verdict === 'INVESTIGATE').length;
    console.log(JSON.stringify({verdicts, summary: {keep: keepCount, investigate: investigateCount}}, null, 2));
    process.exit(0);
  }

  // Human output
  console.log('');
  console.log('apptest77 triage  scope verdicts');
  console.log('');

  const keepVerdicts = verdicts.filter(v => v.verdict === 'KEEP');
  const investigateVerdicts = verdicts.filter(v => v.verdict === 'INVESTIGATE');

  for (const v of keepVerdicts) {
    console.log(`  \x1b[32m\u2714\x1b[0m @${v.scope} - KEEP`);
    console.log(`    ${v.reason}`);
    printDetails(v.details);
  }

  for (const v of investigateVerdicts) {
    console.log(`  \x1b[33m?\x1b[0m @${v.scope} - INVESTIGATE`);
    console.log(`    ${v.reason}`);
    printDetails(v.details);
  }

  console.log('');
  console.log(`TRIAGE SUMMARY`);
  console.log(`  KEEP:        ${keepVerdicts.length} scope(s)`);
  console.log(`  INVESTIGATE: ${investigateVerdicts.length} scope(s)`);
  console.log('');
}

function buildDetails(scopeMetrics, manifests, scopeName) {
  const details = {};
  for (const [strategy, data] of Object.entries(scopeMetrics)) {
    const summary = data.summary || {};
    const manifest = manifests.get(strategy);
    details[strategy] = {
      pct: summary.pct != null ? summary.pct : 0,
      statements: summary.statements || 0,
      covered: summary.covered || 0,
      crossBatch: manifest ? !batchRan(manifest, scopeName) : false
    };
  }
  return details;
}

function printDetails(details) {
  for (const [strategy, d] of Object.entries(details)) {
    const cross = d.crossBatch ? ' (cross-batch)' : '';
    console.log(`    ${strategy}: ${d.pct}%${cross}`);
  }
}

/**
 * Find files uniquely covered by only one strategy (no other strategy covers them).
 */
function findUniqueFiles(scopeMetrics) {
  const allFiles = new Map(); // file -> Set<strategy>

  for (const [strategy, data] of Object.entries(scopeMetrics)) {
    for (const file of Object.keys(data.files || {})) {
      if (!allFiles.has(file)) allFiles.set(file, new Set());
      allFiles.get(file).add(strategy);
    }
  }

  let uniqueCount = 0;
  for (const [, strats] of allFiles) {
    if (strats.size === 1) uniqueCount++;
  }

  return {count: uniqueCount};
}

/**
 * Compute how many lines the most expensive strategy adds beyond cheaper ones.
 */
function computeDelta(scopeMetrics, strategyCosts) {
  const strategies = Object.keys(scopeMetrics);
  if (strategies.length < 2) {
    return {marginalLines: 0, marginalPct: 0, cheapestCovering: null};
  }

  // Sort by cost (cheapest first)
  const sorted = strategies
    .map(s => ({name: s, cost: strategyCosts[s]?.cost || 0, data: scopeMetrics[s]}))
    .sort((a, b) => a.cost - b.cost);

  // Collect all covered lines from cheaper strategies
  const cheaperFiles = new Map();
  for (let i = 0; i < sorted.length - 1; i++) {
    for (const [file, cov] of Object.entries(sorted[i].data.files || {})) {
      const existing = cheaperFiles.get(file) || 0;
      cheaperFiles.set(file, Math.max(existing, cov.covered || 0));
    }
  }

  // How many lines does the most expensive strategy add?
  const expensive = sorted[sorted.length - 1];
  let marginalLines = 0;
  let totalLines = 0;
  for (const [file, cov] of Object.entries(expensive.data.files || {})) {
    const cheaperCovered = cheaperFiles.get(file) || 0;
    const expensiveCovered = cov.covered || 0;
    const delta = Math.max(0, expensiveCovered - cheaperCovered);
    marginalLines += delta;
    totalLines += cov.statements || 0;
  }

  const marginalPct = totalLines > 0 ? Math.round((marginalLines / totalLines) * 100) : 0;
  const cheapestWithFullCoverage = sorted.find(s =>
    s.name !== expensive.name && (s.data.summary?.pct || 0) >= (expensive.data.summary?.pct || 0)
  );

  return {
    marginalLines,
    marginalPct,
    cheapestCovering: cheapestWithFullCoverage?.name || null
  };
}
