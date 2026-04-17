/**
 * Rule: no-ghost-scopes
 *
 * A "ghost" is a scope that has strategies configured but 0% own coverage
 * in at least one of them. This usually means the scope's tests aren't
 * actually exercising its own code, or the scope is misconfigured.
 */

export function checkNoGhostScopes(ctx, _opts = {}) {
  const findings = [];

  for (const [scopeName, scopeDef] of Object.entries(ctx.scopes)) {
    const strategyMetrics = ctx.metrics[scopeName] || {};

    for (const strategy of scopeDef.strategies) {
      const data = strategyMetrics[strategy];

      // No data at all is handled by no-stale-data / min-coverage
      if (!data || !data.summary) continue;

      // Has statements but 0 covered = ghost
      if (data.summary.statements > 0 && data.summary.covered === 0) {
        findings.push({
          scope: scopeName,
          strategy,
          message: `${scopeName}/${strategy}: ${data.summary.statements} statements, 0% own coverage`,
          data: {statements: data.summary.statements}
        });
      }
    }
  }

  return findings;
}
