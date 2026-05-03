/**
 * Health score calculator.
 *
 * Health = coverage + richness.
 *
 * Coverage is the raw code coverage % across all scopes.
 * Richness comes from the rule-engine - rule findings reduce the score
 * because ghosts, redundancy, stale data, and dangling tests mean
 * the coverage number is less meaningful than it looks.
 *
 * Formula:
 *   base     = raw coverage %
 *   penalty  = (errors * 3 + warnings * 1) per finding, capped at 30
 *   health   = max(0, base - penalty)
 */
import {aggregateScope} from './context.js';

/**
 * Calculate health score from coverage + rule-engine findings.
 *
 * @param {{ findings: Array, ruleResults: object }} engineResult
 * @param {object} ctx - governance context
 * @returns {{ health: number, coverage: number, richness: number, grade: string, statements: number, covered: number }}
 */
export function calculateScore(engineResult, ctx) {
  let totalStatements = 0;
  let totalCovered = 0;

  // Use aggregateScope (file-level deduplication) so files appearing in
  // multiple strategies are not counted multiple times — matches the report view.
  for (const scopeName of Object.keys(ctx.scopes)) {
    const agg = aggregateScope(ctx, scopeName);
    totalStatements += agg.totalStatements;
    totalCovered += agg.coveredStatements;
  }

  const coverage = totalStatements > 0
    ? Math.round((totalCovered / totalStatements) * 100)
    : 0;

  // Richness penalty from rule-engine findings.
  // Weighted by rule category so high-impact rules (no data, ghosts) penalize
  // more heavily than informational ones (redundancy hints).
  const RULE_WEIGHTS = {
    'min-coverage':       {error: 5, warn: 2},
    'no-ghost-scopes':    {error: 4, warn: 2},
    'no-stale-data':      {error: 4, warn: 2},
    'no-dangle-tests':    {error: 3, warn: 1},
    'no-unmapped':        {error: 2, warn: 1},
    'no-redundant-tiers': {error: 2, warn: 1}
  };
  const DEFAULT_WEIGHT = {error: 3, warn: 1};

  let rawPenalty = 0;
  for (const f of engineResult.findings) {
    const weights = RULE_WEIGHTS[f.rule] || DEFAULT_WEIGHT;
    rawPenalty += weights[f.level] || 0;
  }
  const penalty = Math.min(30, rawPenalty);
  const richness = 100 - penalty;

  // Health = coverage weighted by richness
  const health = Math.max(0, Math.round((coverage * richness) / 100));

  const total = health;
  const grade = toGrade(total);

  return {total, health, coverage, richness, grade, statements: totalStatements, covered: totalCovered};
}

/**
 * Map a numeric score to a letter grade.
 */
function toGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}
