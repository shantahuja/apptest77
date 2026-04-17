/**
 * Rule: min-coverage
 *
 * Checks that every scope meets a minimum coverage percentage
 * across its combined strategies.
 *
 * Options:
 *   threshold (number, default 80) - minimum acceptable coverage %
 */
import {aggregateScope} from '../core/context.js';

export function checkMinCoverage(ctx, opts = {}) {
  const threshold = opts.threshold ?? 80;
  const findings = [];

  for (const scopeName of Object.keys(ctx.scopes)) {
    const agg = aggregateScope(ctx, scopeName);

    // No metrics at all - different finding
    if (agg.totalStatements === 0) {
      findings.push({
        scope: scopeName,
        message: `${scopeName}: no metrics data available`,
        data: {pct: 0, threshold, statements: 0}
      });
      continue;
    }

    if (agg.pct < threshold) {
      findings.push({
        scope: scopeName,
        message: `${scopeName}: ${agg.pct}% coverage (minimum: ${threshold}%)`,
        data: {pct: agg.pct, threshold, statements: agg.totalStatements}
      });
    }
  }

  return findings;
}
