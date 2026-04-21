/**
 * apptest77 report - Coverage visualization dashboard.
 *
 * Reads metrics data and displays a per-app, per-test-type breakdown
 * with coverage bars, ghost detection, and cross-coverage analysis.
 */
import {parseArgs} from 'node:util';
import {loadConfig} from '../core/config.js';
import {buildContext, aggregateScope} from '../core/context.js';
import {crossDataForAllScopes} from '../core/cross.js';
import {coverageBar, pctColor, BOLD, DIM, RESET, RED, GREEN, YELLOW, CYAN} from '../output/formatting.js';

const HELP = `
apptest77 report [options]

Display a coverage dashboard for your test suite.

Options:
  --config <path>   Path to config file (default: auto-discover)
  --app <name>      Show only this app/scope
  --cross           Show cross-coverage analysis
  --json            Output as JSON
  --help            Show this help
`;

export default async function report(argv) {
  const {values} = parseArgs({
    args: argv,
    options: {
      config: {type: 'string'},
      app: {type: 'string'},
      cross: {type: 'boolean', default: false},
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
  const ctx = buildContext(config);

  if (values.json) {
    outputJson(ctx, values);
    process.exit(0);
  }

  console.log('');
  console.log(`${BOLD}apptest77${RESET}  ${DIM}coverage report${RESET}`);
  console.log('');

  const scopeNames = values.app
    ? Object.keys(ctx.scopes).filter(s => s === values.app)
    : Object.keys(ctx.scopes).sort();

  if (scopeNames.length === 0) {
    console.log('  No scopes found.');
    process.exit(0);
  }

  // Per-scope dashboard
  let overallStatements = 0;
  let overallCovered = 0;

  for (const scopeName of scopeNames) {
    console.log(`  ${BOLD}${scopeName}${RESET}`);
    console.log(`  ${DIM}${'─'.repeat(48)}${RESET}`);

    const strategyMetrics = ctx.metrics[scopeName] || {};
    const strategies = ctx.scopes[scopeName].strategies || [];

    for (const strategy of strategies) {
      const data = strategyMetrics[strategy];

      if (!data || !data.summary) {
        console.log(`  ${strategy.padEnd(16)} ${DIM}no data${RESET}`);
        continue;
      }

      const {statements, covered, pct} = data.summary;

      const bar = coverageBar(pct);
      const pctStr = `${pct}%`.padStart(4);
      const ghost = statements > 0 && covered === 0;
      const tag = ghost ? ` ${YELLOW}ghost${RESET}` : '';

      console.log(`  ${strategy.padEnd(16)} ${bar} ${pctColor(pct)}${pctStr}${RESET}  ${DIM}(${covered}/${statements})${RESET}${tag}`);
    }

    // Scope total (deduplicated via aggregateScope to avoid double-counting
    // files that appear in multiple strategies)
    const agg = aggregateScope(ctx, scopeName);
    const scopeStatements = agg.totalStatements;
    const scopeCovered = agg.coveredStatements;
    overallStatements += scopeStatements;
    overallCovered += scopeCovered;
    const scopePct = scopeStatements > 0
      ? Math.round((scopeCovered / scopeStatements) * 100)
      : 0;
    console.log(`  ${DIM}${'─'.repeat(48)}${RESET}`);
    console.log(`  ${'total'.padEnd(16)} ${coverageBar(scopePct)} ${pctColor(scopePct)}${scopePct}%${RESET}  ${DIM}(${scopeCovered}/${scopeStatements})${RESET}`);
    console.log('');
  }

  // Overall
  const overallPct = overallStatements > 0
    ? Math.round((overallCovered / overallStatements) * 100)
    : 0;
  console.log(`  ${BOLD}Overall${RESET}  ${pctColor(overallPct)}${overallPct}%${RESET}  ${DIM}(${overallCovered}/${overallStatements} statements)${RESET}`);
  console.log('');

  // Cross-coverage
  if (values.cross) {
    printCrossCoverage(ctx);
  }

  process.exit(0);
}

/**
 * Print cross-coverage analysis.
 */
function printCrossCoverage(ctx) {
  console.log(`  ${BOLD}Cross-coverage${RESET}`);
  console.log(`  ${DIM}${'─'.repeat(48)}${RESET}`);

  const crossData = crossDataForAllScopes(ctx);

  if (crossData.length === 0) {
    console.log(`  ${DIM}No significant cross-coverage detected.${RESET}`);
  } else {
    for (const s of crossData) {
      console.log(`  ${CYAN}${s.scope}${RESET}: ${s.crossType} covers ${s.fileCount} files owned by ${s.ownType} (avg ${s.avgCrossPct}%)`);
    }
  }

  console.log('');
}

/**
 * JSON output mode.
 */
function outputJson(ctx, values) {
  const result = {};

  for (const [scopeName, scopeDef] of Object.entries(ctx.scopes)) {
    if (values.app && scopeName !== values.app) continue;

    const strategyMetrics = ctx.metrics[scopeName] || {};
    result[scopeName] = {};

    for (const strategy of scopeDef.strategies) {
      const data = strategyMetrics[strategy];
      result[scopeName][strategy] = data && data.summary
        ? {pct: data.summary.pct, covered: data.summary.covered, statements: data.summary.statements}
        : null;
    }
  }

  console.log(JSON.stringify(result, null, 2));
}
