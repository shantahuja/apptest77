/**
 * apptest77 report - Coverage visualization dashboard.
 *
 * Reads metrics data and displays a per-app, per-test-type breakdown
 * with coverage bars, ghost detection, and cross-coverage analysis.
 */
import {parseArgs} from 'node:util';
import {loadConfig} from '../core/config.js';
import {buildContext} from '../core/context.js';
import {detectCross, summarizeCross} from '../core/cross.js';

const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';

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

    let scopeStatements = 0;
    let scopeCovered = 0;

    for (const strategy of strategies) {
      const data = strategyMetrics[strategy];

      if (!data || !data.summary) {
        console.log(`  ${strategy.padEnd(16)} ${DIM}no data${RESET}`);
        continue;
      }

      const {statements, covered, pct} = data.summary;
      scopeStatements += statements;
      scopeCovered += covered;
      overallStatements += statements;
      overallCovered += covered;

      const bar = coverageBar(pct);
      const pctStr = `${pct}%`.padStart(4);
      const ghost = statements > 0 && covered === 0;
      const tag = ghost ? ` ${YELLOW}ghost${RESET}` : '';

      console.log(`  ${strategy.padEnd(16)} ${bar} ${pctColor(pct)}${pctStr}${RESET}  ${DIM}(${covered}/${statements})${RESET}${tag}`);
    }

    // Scope total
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
    printCrossCoverage(ctx, scopeNames);
  }

  process.exit(0);
}

/**
 * Print cross-coverage analysis.
 */
function printCrossCoverage(ctx, scopeNames) {
  console.log(`  ${BOLD}Cross-coverage${RESET}`);
  console.log(`  ${DIM}${'─'.repeat(48)}${RESET}`);

  let anyFound = false;

  for (const scopeName of scopeNames) {
    const strategyMetrics = ctx.metrics[scopeName] || {};

    // Build per-strategy file maps for cross-detection
    const appMetrics = {};
    for (const [strategy, data] of Object.entries(strategyMetrics)) {
      if (data && data.files) {
        appMetrics[strategy] = data;
      }
    }

    if (Object.keys(appMetrics).length < 2) continue;

    const crossEntries = detectCross(appMetrics);
    if (crossEntries.length === 0) continue;

    anyFound = true;
    const summary = summarizeCross(crossEntries);

    for (const s of summary) {
      console.log(`  ${CYAN}${scopeName}${RESET}: ${s.crossType} covers ${s.fileCount} files owned by ${s.ownType} (avg ${s.avgCrossPct}%)`);
    }
  }

  if (!anyFound) {
    console.log(`  ${DIM}No significant cross-coverage detected.${RESET}`);
  }

  console.log('');
}

/**
 * Build a coverage bar.
 */
function coverageBar(pct) {
  const width = 16;
  const filled = Math.round((pct / 100) * width);
  const empty = width - filled;
  const color = pct >= 80 ? GREEN : pct >= 50 ? YELLOW : RED;
  return `${color}${'█'.repeat(filled)}${DIM}${'░'.repeat(empty)}${RESET}`;
}

/**
 * Color for a percentage value.
 */
function pctColor(pct) {
  if (pct >= 80) return GREEN;
  if (pct >= 50) return YELLOW;
  return RED;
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
