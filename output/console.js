/**
 * Rich console output formatter. Produces a styled report with
 * health score, per-test-type coverage bars, insights, and cross-coverage.
 */
import {aggregateScope} from '../core/context.js';
import {detectCross, summarizeCross} from '../core/cross.js';

const ICONS = {
  error: '\x1b[31m\u2716\x1b[0m',   // red X
  warn:  '\x1b[33m\u25B2\x1b[0m',    // yellow triangle
  pass:  '\x1b[32m\u2714\x1b[0m',    // green check
  info:  '\x1b[36m\u25C6\x1b[0m',    // cyan diamond
  off:   '\x1b[90m\u2500\x1b[0m'     // dim dash
};

const GRADE_COLORS = {
  A: '\x1b[32m',  // green
  B: '\x1b[36m',  // cyan
  C: '\x1b[33m',  // yellow
  D: '\x1b[33m',  // yellow
  F: '\x1b[31m'   // red
};

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';

/**
 * Format a full check report for the terminal.
 *
 * @param {{ findings, counts, ruleResults }} engineResult
 * @param {{ total, dimensions, grade }} score
 * @param {object} ctx - governance context
 * @returns {string[]} lines to print
 */
export function formatConsoleReport(engineResult, score, ctx, opts = {}) {
  const lines = [];

  // Header
  lines.push('');
  lines.push(`${BOLD}apptest77${RESET} ${DIM}test governance linter${RESET}`);
  lines.push('');

  // Health score = coverage * richness
  const gradeColor = GRADE_COLORS[score.grade] || '';
  lines.push(`  ${BOLD}Health:${RESET}  ${gradeColor}${BOLD}${score.health}%${RESET}  ${gradeColor}${score.grade}${RESET}  ${DIM}(coverage ${score.coverage}% x richness ${score.richness}%)${RESET}`);
  lines.push('');

  // Scope coverage bars with overall (this is the primary view)
  const scopeTotals = buildScopeTotals(ctx);
  const scopeNames = Object.keys(scopeTotals);

  if (scopeNames.length > 0) {
    const maxScopeLen = Math.max(...scopeNames.map(s => s.length), 10);

    for (const scope of scopeNames) {
      const {statements, covered, pct} = scopeTotals[scope];
      const label = scope.padEnd(maxScopeLen);
      const bar = coverageBar(pct);
      const pctStr = statements > 0 ? `${pct}%` : 'no data';
      const detail = statements > 0 ? `${DIM}(${covered}/${statements})${RESET}` : '';
      lines.push(`  ${label}  ${bar}  ${pctColor(pct)}${pctStr}${RESET}  ${detail}`);
    }

    // Overall = scope coverage total
    lines.push(`  ${DIM}${'─'.repeat(maxScopeLen + 32)}${RESET}`);
    lines.push(`  ${'overall'.padEnd(maxScopeLen)}  ${coverageBar(score.coverage)}  ${pctColor(score.coverage)}${BOLD}${score.coverage}%${RESET}  ${DIM}(${score.covered}/${score.statements})${RESET}`);
    lines.push('');
  }

  // Per-strategy (test type) coverage bars
  const strategyTotals = buildStrategyTotals(ctx);
  const strategyNames = Object.keys(strategyTotals);

  if (strategyNames.length > 0) {
    lines.push(`  ${BOLD}By test type${RESET}`);
    lines.push('');
    const maxLabelLen = Math.max(...strategyNames.map(s => s.length), 10);

    for (const strategy of strategyNames) {
      const {statements, covered, pct} = strategyTotals[strategy];
      const label = strategy.padEnd(maxLabelLen);
      const bar = coverageBar(pct);
      const pctStr = statements > 0 ? `${pct}%` : 'no data';
      const detail = statements > 0 ? `${DIM}(${covered}/${statements})${RESET}` : '';
      lines.push(`  ${label}  ${bar}  ${pctColor(pct)}${pctStr}${RESET}  ${detail}`);
    }
    lines.push('');
  }

  // Findings section
  const findingCount = engineResult.findings.length;
  if (findingCount === 0) {
    lines.push(`  ${ICONS.pass}  All checks passed. Clean governance.`);
  } else {
    lines.push(`  ${BOLD}Findings (${findingCount})${RESET}`);
    lines.push('');

    const sorted = [...engineResult.findings].sort((a, b) => {
      if (a.level === b.level) return 0;
      return a.level === 'error' ? -1 : 1;
    });

    for (const f of sorted) {
      const icon = ICONS[f.level] || ' ';
      const levelTag = f.level === 'error'
        ? `${RED}${f.level.toUpperCase().padEnd(5)}${RESET}`
        : `${YELLOW}${f.level.toUpperCase().padEnd(5)}${RESET}`;
      lines.push(`  ${icon} ${levelTag}  ${f.message}`);

      // Expand file lists when --detail is on
      if (opts.detail && f.data && f.data.files && f.data.files.length > 0) {
        for (const file of f.data.files) {
          lines.push(`  ${DIM}          ${file}${RESET}`);
        }
      }
    }
  }

  lines.push('');

  // Insights - written observations about the suite
  const insights = buildInsights(ctx, engineResult, strategyTotals);
  if (insights.length > 0) {
    lines.push(`  ${BOLD}Insights${RESET}`);
    lines.push('');
    for (const insight of insights) {
      lines.push(`  ${insight.icon}  ${insight.text}`);
    }
    lines.push('');
  }

  // Cross-coverage warnings
  const crossLines = buildCrossSection(ctx);
  if (crossLines.length > 0) {
    lines.push(`  ${BOLD}Cross-coverage${RESET}`);
    lines.push('');
    for (const cl of crossLines) {
      lines.push(`  ${cl}`);
    }
    lines.push('');
  }

  // Footer
  lines.push(`  ${DIM}Rules:${RESET} ${engineResult.counts.pass} passed, ${engineResult.counts.error} errors, ${engineResult.counts.warn} warnings`);
  lines.push(`  ${DIM}Scopes:${RESET} ${Object.keys(ctx.scopes).length}  ${DIM}Strategies:${RESET} ${strategyNames.length}`);
  lines.push('');

  return lines;
}

/**
 * Aggregate coverage per strategy across all scopes.
 */
function buildStrategyTotals(ctx) {
  const totals = {};

  // Collect all strategy names in cost order
  const allStrategies = new Set();
  for (const scopeDef of Object.values(ctx.scopes)) {
    for (const s of scopeDef.strategies) allStrategies.add(s);
  }

  // Sort by cost (expensive first for visual impact)
  const sorted = [...allStrategies].sort((a, b) => {
    const costA = (ctx.strategies[a] || {}).cost || 0;
    const costB = (ctx.strategies[b] || {}).cost || 0;
    return costB - costA;
  });

  for (const strategy of sorted) {
    let statements = 0;
    let covered = 0;

    for (const scopeName of Object.keys(ctx.scopes)) {
      const data = (ctx.metrics[scopeName] || {})[strategy];
      if (data && data.summary) {
        statements += data.summary.statements || 0;
        covered += data.summary.covered || 0;
      }
    }

    const pct = statements > 0 ? Math.round((covered / statements) * 100) : 0;
    totals[strategy] = {statements, covered, pct};
  }

  return totals;
}

/**
 * Aggregate coverage per scope across all strategies.
 */
function buildScopeTotals(ctx) {
  const totals = {};

  for (const scopeName of Object.keys(ctx.scopes).sort()) {
    let statements = 0;
    let covered = 0;

    const strategyMetrics = ctx.metrics[scopeName] || {};
    for (const data of Object.values(strategyMetrics)) {
      if (data && data.summary) {
        statements += data.summary.statements || 0;
        covered += data.summary.covered || 0;
      }
    }

    const pct = statements > 0 ? Math.round((covered / statements) * 100) : 0;
    totals[scopeName] = {statements, covered, pct};
  }

  return totals;
}

/**
 * Generate human-readable insights about the test suite.
 */
function buildInsights(ctx, engineResult, strategyTotals) {
  const insights = [];

  // Cheapest strategy with best coverage
  const withData = Object.entries(strategyTotals).filter(([, v]) => v.statements > 0);
  if (withData.length >= 2) {
    const sorted = [...withData].sort((a, b) => b[1].pct - a[1].pct);
    const best = sorted[0];
    const bestCost = (ctx.strategies[best[0]] || {}).cost || 0;

    const cheapest = [...withData].sort((a, b) => {
      const ca = (ctx.strategies[a[0]] || {}).cost || 0;
      const cb = (ctx.strategies[b[0]] || {}).cost || 0;
      return ca - cb;
    })[0];

    if (best[0] !== cheapest[0] && cheapest[1].pct >= best[1].pct - 5) {
      insights.push({
        icon: ICONS.info,
        text: `${cheapest[0]} (cheapest) covers ${cheapest[1].pct}%, nearly matching ${best[0]} at ${best[1].pct}%. Consider reducing ${best[0]} runs.`
      });
    }
  }

  // Ghost detection summary
  const ghosts = engineResult.findings.filter(f => f.rule === 'no-ghost-scopes');
  if (ghosts.length > 0) {
    const ghostScopes = ghosts.map(g => `${g.scope}/${g.strategy}`).join(', ');
    insights.push({
      icon: ICONS.warn,
      text: `${ghosts.length} ghost tier(s) detected: ${ghostScopes}. Tests exist but produce 0% own coverage.`
    });
  }

  // Redundancy summary
  const redundant = engineResult.findings.filter(f => f.rule === 'no-redundant-tiers');
  if (redundant.length > 0) {
    let totalSaved = 0;
    for (const r of redundant) {
      if (r.data && r.data.totalFiles) totalSaved += r.data.totalFiles;
    }
    insights.push({
      icon: ICONS.info,
      text: `${redundant.length} redundant tier(s) found. Cheaper strategies already cover the same files. Potential to reduce CI time.`
    });
  }

  // Coverage below threshold
  const belowThreshold = engineResult.findings.filter(f => f.rule === 'min-coverage' && f.data && f.data.pct > 0);
  if (belowThreshold.length > 0) {
    const closest = belowThreshold.sort((a, b) => b.data.pct - a.data.pct)[0];
    insights.push({
      icon: ICONS.error,
      text: `${closest.scope} is closest to passing at ${closest.data.pct}% (needs ${closest.data.threshold}%). Focus testing there for quickest score improvement.`
    });
  }

  // No data scopes
  const noData = engineResult.findings.filter(f => f.rule === 'min-coverage' && f.data && f.data.statements === 0);
  if (noData.length > 0) {
    insights.push({
      icon: ICONS.warn,
      text: `${noData.length} scope(s) have no metrics data at all. Run tests with coverage to populate.`
    });
  }

  return insights;
}

/**
 * Build cross-coverage warning lines.
 */
function buildCrossSection(ctx) {
  const lines = [];

  for (const scopeName of Object.keys(ctx.scopes).sort()) {
    const strategyMetrics = ctx.metrics[scopeName] || {};
    const appMetrics = {};

    for (const [strategy, data] of Object.entries(strategyMetrics)) {
      if (data && data.files) appMetrics[strategy] = data;
    }

    if (Object.keys(appMetrics).length < 2) continue;

    const crossEntries = detectCross(appMetrics);
    if (crossEntries.length === 0) continue;

    const summary = summarizeCross(crossEntries);
    for (const s of summary) {
      const severity = s.avgCrossPct >= 70 ? ICONS.warn : ICONS.info;
      lines.push(`${severity}  ${CYAN}${scopeName}${RESET}: ${s.crossType} covers ${s.fileCount} file(s) owned by ${s.ownType} at avg ${s.avgCrossPct}%`);
    }
  }

  if (lines.length === 0) {
    lines.push(`${ICONS.pass}  No significant cross-coverage detected.`);
  }

  return lines;
}

/**
 * Coverage bar for a percentage.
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
