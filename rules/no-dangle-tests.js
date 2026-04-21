/**
 * Rule: no-dangle-tests
 *
 * Two checks:
 *
 * 1. Dangling coverage data -- coverage files (scope.strategy.json) whose
 *    scope name doesn't exist in the config. e.g. "legacy.unit.json" when
 *    there is no "legacy" scope. Someone ran tests for a scope nobody tracks.
 *
 * 2. Dangling test files -- test files that appear in metrics but are not
 *    claimed by any scope's include patterns. The test runs and may produce
 *    coverage, but no scope owns the code it exercises.
 */
import {simpleMatch} from '../core/glob.js';

export function checkNoDangleTests(ctx, _opts = {}) {
  const findings = [];
  const knownScopes = new Set(Object.keys(ctx.scopes));

  // --- Check 1: dangling coverage data files ---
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

  // --- Check 2: dangling test files not claimed by any scope ---
  const scopes = ctx.scopes || {};
  const config = ctx.config || {};
  const testPatterns = config.source?.tests || ['**/*.test.*', '**/*.spec.*'];

  const allFiles = new Set();
  for (const [, strategies] of Object.entries(ctx.metrics || {})) {
    for (const [, data] of Object.entries(strategies || {})) {
      if (!data?.files) continue;
      for (const file of Object.keys(data.files)) {
        allFiles.add(file);
      }
    }
  }

  const testFiles = [...allFiles].filter(file =>
    testPatterns.some(pat => simpleMatch(pat, file))
  );

  if (testFiles.length > 0) {
    const dangling = [];
    for (const testFile of testFiles) {
      let claimed = false;
      for (const [, scope] of Object.entries(scopes)) {
        const included = (scope.include || []).some(pat => simpleMatch(pat, testFile));
        const excluded = (scope.exclude || []).some(pat => simpleMatch(pat, testFile));
        if (included && !excluded) {
          claimed = true;
          break;
        }
      }
      if (!claimed) {
        dangling.push(testFile);
      }
    }

    if (dangling.length > 0) {
      findings.push({
        message: `${dangling.length} test file(s) not claimed by any scope: ${dangling.slice(0, 5).join(', ')}${dangling.length > 5 ? ` (+${dangling.length - 5} more)` : ''}`,
        data: {count: dangling.length, files: dangling.sort()}
      });
    }
  }

  return findings;
}
