/**
 * JSON output formatter. Produces a structured object suitable
 * for CI pipelines, dashboards, or downstream tooling.
 */

/**
 * Format engine results + score as a JSON-serializable object.
 *
 * @param {{ findings, counts, ruleResults }} engineResult
 * @param {{ total, dimensions, grade }} score
 * @param {object} ctx - governance context
 * @returns {object}
 */
export function formatJsonReport(engineResult, score, ctx) {
  return {
    score: {
      health: score.health,
      coverage: score.coverage,
      richness: score.richness,
      grade: score.grade,
      statements: score.statements,
      covered: score.covered
    },
    findings: engineResult.findings.map(f => ({
      rule: f.rule,
      level: f.level,
      scope: f.scope || null,
      strategy: f.strategy || null,
      message: f.message,
      data: f.data || null
    })),
    summary: {
      errors: engineResult.counts.error,
      warnings: engineResult.counts.warn,
      passed: engineResult.counts.pass,
      scopes: Object.keys(ctx.scopes).length
    },
    rules: Object.fromEntries(
      Object.entries(engineResult.ruleResults).map(([name, r]) => [
        name,
        {status: r.status, findingCount: r.findings.length}
      ])
    )
  };
}
