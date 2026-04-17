/**
 * Rule: no-dangle-tests
 *
 * Checks that all coverage data files (scope.strategy.json) correspond
 * to a scope defined in the config. A dangling test is a coverage data file
 * whose scope name doesn't exist - e.g. "legacy.unit.json" when there
 * is no "legacy" scope in apptest77.config.js. This means someone ran
 * coverage for a scope that nobody is tracking.
 */

export function checkNoDangleTests(ctx, _opts = {}) {
  const findings = [];
  const knownScopes = new Set(Object.keys(ctx.scopes));
  const danglingKeys = [];

  for (const rawKey of Object.keys(ctx.raw)) {
    // rawKey format: "scopeName.strategyName"
    const dotIdx = rawKey.indexOf('.');
    if (dotIdx < 0) continue;

    const scopeName = rawKey.substring(0, dotIdx);
    if (!knownScopes.has(scopeName)) {
      danglingKeys.push(rawKey);
    }
  }

  if (danglingKeys.length > 0) {
    const danglingScopes = [...new Set(danglingKeys.map(k => k.substring(0, k.indexOf('.'))))].sort();
    findings.push({
      message: `${danglingKeys.length} coverage file(s) for unknown scope(s): ${danglingScopes.join(', ')}`,
      data: {count: danglingKeys.length, files: danglingKeys.sort()}
    });
  }

  return findings;
}
