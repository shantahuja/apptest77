/**
 * Rule: no-unmapped
 *
 * Checks that every source file referenced in metrics is claimed by
 * at least one scope's include patterns. An unmapped file has coverage
 * data but no owner - nobody is accountable for its test quality.
 */
import {simpleMatch} from '../core/glob.js';

export function checkNoUnmapped(ctx, _opts = {}) {
  const findings = [];

  // Collect file paths only from known scopes' metrics (not orphan data)
  const knownScopes = new Set(Object.keys(ctx.scopes));
  const allMetricFiles = new Set();
  for (const [rawKey, data] of Object.entries(ctx.raw)) {
    const dotIdx = rawKey.indexOf('.');
    if (dotIdx < 0) continue;
    const scopeName = rawKey.substring(0, dotIdx);
    if (!knownScopes.has(scopeName)) continue;
    if (data && data.files) {
      for (const f of Object.keys(data.files)) allMetricFiles.add(f);
    }
  }

  if (allMetricFiles.size === 0) return findings;

  // Build a set of files that match at least one scope's include patterns
  const mapped = new Set();
  for (const scopeDef of Object.values(ctx.scopes)) {
    for (const file of allMetricFiles) {
      if (mapped.has(file)) continue;
      const included = scopeDef.include.some(p => simpleMatch(p, file));
      const excluded = scopeDef.exclude.some(p => simpleMatch(p, file));
      if (included && !excluded) mapped.add(file);
    }
  }

  const unmapped = [...allMetricFiles].filter(f => !mapped.has(f)).sort();

  if (unmapped.length > 0) {
    findings.push({
      message: `${unmapped.length} source file(s) have coverage data but no scope claims them`,
      data: {count: unmapped.length, files: unmapped.slice(0, 20)}
    });
  }

  return findings;
}
