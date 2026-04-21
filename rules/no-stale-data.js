/**
 * Rule: no-stale-data
 *
 * Checks that metrics files are recent enough to be trustworthy.
 * Stale data means decisions are being made on outdated coverage numbers.
 *
 * Options:
 *   maxAgeDays (number, default 7) - maximum age in days before flagging
 */

export function checkNoStaleData(ctx, opts = {}) {
  const maxAgeDays = opts.maxAgeDays ?? 7;
  const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;
  const now = ctx.timestamp || Date.now();
  const findings = [];

  for (const [scopeName, scopeDef] of Object.entries(ctx.scopes)) {
    for (const strategy of scopeDef.strategies) {
      const key = `${scopeName}.${strategy}`;
      const data = ctx.raw[key];

      // Missing data entirely
      if (!data) {
        findings.push({
          scope: scopeName,
          strategy,
          message: `${scopeName}/${strategy}: no metrics file found`,
          data: {reason: 'missing'}
        });
        continue;
      }

      // Check file modification time
      if (data._lastModified) {
        const ageMs = now - data._lastModified;
        const ageDays = Math.round(ageMs / (24 * 60 * 60 * 1000) * 10) / 10;

        if (ageMs > maxAgeMs) {
          findings.push({
            scope: scopeName,
            strategy,
            message: `${scopeName}/${strategy}: metrics are ${ageDays} days old (max: ${maxAgeDays})`,
            data: {reason: 'stale', ageDays, maxAgeDays}
          });
        }
      }

      // Check embedded timestamp if present (skip if already flagged via _lastModified)
      const alreadyFlagged = findings.some(
        f => f.scope === scopeName && f.strategy === strategy && f.data?.reason === 'stale'
      );
      if (!alreadyFlagged && data.timestamp) {
        const dataTime = new Date(data.timestamp).getTime();
        if (!isNaN(dataTime)) {
          const ageMs = now - dataTime;
          const ageDays = Math.round(ageMs / (24 * 60 * 60 * 1000) * 10) / 10;

          if (ageMs > maxAgeMs) {
            findings.push({
              scope: scopeName,
              strategy,
              message: `${scopeName}/${strategy}: embedded timestamp is ${ageDays} days old`,
              data: {reason: 'stale-timestamp', ageDays, maxAgeDays}
            });
          }
        }
      }
    }
  }

  return findings;
}
