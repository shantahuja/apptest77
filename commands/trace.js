/**
 * apptest77 trace - Per-scope coverage matrix with cross-batch detection.
 *
 * Reads coverage metrics + run manifests, produces a matrix showing:
 *   - Per-scope coverage across all test types
 *   - Which coverage is own-batch vs cross-batch (incidental)
 *   - Gate warnings when specs exist but the batch didn't run
 *
 * Cross-batch detection: if a scope has coverage for a test type but
 * the run manifest says that scope's batch didn't run for that runner,
 * the coverage is marked "(cross-batch)" -- it came from another batch's
 * tests exercising shared code.
 */
import {parseArgs} from 'node:util';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {loadConfig} from '../core/config.js';
import {readAllManifests, batchRan, crossBatchCandidates} from '../core/manifest.js';

const HELP = `
apptest77 trace [options]

Per-scope coverage matrix with cross-batch detection.

Options:
  --config <path>   Config file path (default: auto-discover)
  --json            JSON output for CI
  --help            Show this help
`;

export default async function trace(argv) {
  const {values} = parseArgs({
    args: argv,
    options: {
      config: {type: 'string'},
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

  // Load all run manifests
  const manifests = readAllManifests(metricsDir);

  // Load all metrics files
  const scopeData = {};
  for (const scopeName of Object.keys(config.scopes).sort()) {
    scopeData[scopeName] = {strategies: {}, warnings: []};

    for (const strategy of strategies) {
      const metricsFile = join(metricsDir, `${scopeName}.${strategy}.json`);
      if (!existsSync(metricsFile)) continue;

      try {
        const raw = JSON.parse(readFileSync(metricsFile, 'utf8'));
        const summary = raw.summary || {};
        const files = raw.files || {};
        const fileCount = Object.keys(files).length;
        const totalStatements = summary.statements || 0;
        const covered = summary.covered || 0;
        const pct = summary.pct != null ? summary.pct : (totalStatements > 0 ? Math.round((covered / totalStatements) * 100) : 0);

        // Check if this is cross-batch
        const manifest = manifests.get(strategy);
        const isCross = manifest ? !batchRan(manifest, scopeName) : false;

        scopeData[scopeName].strategies[strategy] = {
          pct,
          fileCount,
          statements: totalStatements,
          covered,
          crossBatch: isCross
        };

        // Gate warning: specs exist but batch didn't run
        if (isCross && hasSpecs(scopeName, strategy, config)) {
          scopeData[scopeName].warnings.push(
            `${strategy}: own tests exist but batch did not run (coverage is cross-batch)`
          );
        }
      } catch { /* skip unreadable metrics */ }
    }
  }

  if (values.json) {
    console.log(JSON.stringify({scopes: scopeData, manifests: Object.fromEntries(manifests)}, null, 2));
    process.exit(0);
  }

  // Human output
  console.log('');
  console.log('apptest77 trace  per-scope coverage matrix');
  console.log('');

  const gateWarnings = [];

  for (const [scopeName, data] of Object.entries(scopeData)) {
    const strategyLines = [];
    for (const [strategy, cov] of Object.entries(data.strategies)) {
      const crossTag = cov.crossBatch ? ' (cross-batch)' : '';
      strategyLines.push(
        `    ${strategy.padEnd(16)} ${String(cov.pct).padStart(3)}%  (${cov.fileCount} files, ${cov.covered}/${cov.statements} stmts)${crossTag}`
      );
    }

    if (strategyLines.length === 0) {
      console.log(`  @${scopeName} [no coverage data]`);
    } else {
      console.log(`  @${scopeName}`);
      for (const line of strategyLines) console.log(line);
    }

    for (const w of data.warnings) {
      gateWarnings.push({scope: scopeName, warning: w});
    }

    console.log('');
  }

  if (gateWarnings.length > 0) {
    console.log('GATE WARNINGS:');
    for (const {scope, warning} of gateWarnings) {
      console.log(`  @${scope}: ${warning}`);
    }
    console.log('');
  }

  // Manifest summary
  if (manifests.size > 0) {
    console.log('Run manifests:');
    for (const [runner, m] of manifests) {
      console.log(`  ${runner}: ${m.batches.length} batch(es) ran [${m.batches.join(', ')}]`);
    }
    console.log('');
  }
}

/**
 * Heuristic: does a scope have spec files for a strategy?
 * Checks config regressions and general scope definition.
 */
function hasSpecs(scopeName, strategy, config) {
  const scope = config.scopes[scopeName];
  if (!scope) return false;
  // If strategies are explicitly listed, check if this strategy is included
  if (scope.strategies && !scope.strategies.includes(strategy)) return false;
  return true;
}
