/**
 * Rule: no-redundant-tiers
 *
 * Detects when a strategy covers the same files as another strategy
 * of different cost, making one of them redundant.
 *
 * Respects regression protections:
 *   If a scope defines `regressions: { playwright: ['src/auth/**'] }`,
 *   those files are protected. Playwright is NOT redundant for them
 *   (it proves a business rule). Instead, if a cheaper tier also covers
 *   them, the cheaper tier is the redundant one for those files.
 *
 * Options:
 *   margin (number, default 5) - max % difference to consider redundant
 */
import {scopeFiles} from '../core/context.js';
import {simpleMatch} from '../core/glob.js';

export function checkNoRedundantTiers(ctx, opts = {}) {
  const margin = opts.margin ?? 5;
  const findings = [];

  for (const [scopeName, scopeDef] of Object.entries(ctx.scopes)) {
    const strategyList = scopeDef.strategies
      .filter(s => ctx.strategies[s])
      .sort((a, b) => (ctx.strategies[a].cost || 0) - (ctx.strategies[b].cost || 0));

    if (strategyList.length < 2) continue;

    const regressions = scopeDef.regressions || {};

    // Compare each expensive strategy against each cheaper one
    for (let i = 1; i < strategyList.length; i++) {
      const expensive = strategyList[i];
      const expFiles = scopeFiles(ctx, scopeName, expensive);
      const expFileNames = Object.keys(expFiles);
      if (expFileNames.length === 0) continue;

      // Files that the expensive strategy protects via regression specs
      const protectedPatterns = regressions[expensive] || [];

      for (let j = 0; j < i; j++) {
        const cheap = strategyList[j];
        const cheapFiles = scopeFiles(ctx, scopeName, cheap);

        let redundantCount = 0;
        let protectedCount = 0;
        const cheapRedundantFiles = [];

        for (const file of expFileNames) {
          const expData = expFiles[file];
          const cheapData = cheapFiles[file];
          if (!expData || !cheapData) continue;
          if (expData.statements === 0) continue;

          const expPct = (expData.covered / expData.statements) * 100;
          const cheapPct = cheapData.statements > 0
            ? (cheapData.covered / cheapData.statements) * 100
            : 0;
          const isRedundant = cheapPct >= expPct - margin;

          // Is this file protected by a regression spec in the expensive tier?
          const isProtected = protectedPatterns.some(p => simpleMatch(p, file));

          if (isProtected) {
            protectedCount++;
            // Flip: if cheap ALSO covers this file, cheap is the redundant one here
            if (isRedundant) {
              cheapRedundantFiles.push(file);
            }
          } else if (isRedundant) {
            redundantCount++;
          }
        }

        // Expensive tier redundancy (excluding protected files)
        const eligibleFiles = expFileNames.length - protectedCount;
        const redundantPct = eligibleFiles > 0
          ? Math.round((redundantCount / eligibleFiles) * 100)
          : 0;

        if (eligibleFiles > 0 && redundantPct >= 90) {
          findings.push({
            scope: scopeName,
            strategy: expensive,
            message: `${scopeName}: ${expensive} is ${redundantPct}% redundant with ${cheap} (cheaper)${protectedCount > 0 ? ` [${protectedCount} file(s) protected by regression specs]` : ''}`,
            data: {
              expensive,
              cheap,
              redundantPct,
              redundantFiles: redundantCount,
              protectedFiles: protectedCount,
              totalFiles: expFileNames.length,
              expensiveCost: ctx.strategies[expensive].cost,
              cheapCost: ctx.strategies[cheap].cost
            }
          });
        }

        // Flipped: cheap tier is redundant for regression-protected files
        if (cheapRedundantFiles.length > 0) {
          findings.push({
            scope: scopeName,
            strategy: cheap,
            message: `${scopeName}: ${cheap} covers ${cheapRedundantFiles.length} file(s) already proven by ${expensive} regression specs - consider removing ${cheap} tests for those files`,
            data: {
              expensive,
              cheap,
              redundantFiles: cheapRedundantFiles.length,
              files: cheapRedundantFiles,
              reason: 'regression-protected'
            }
          });
        }
      }
    }
  }

  return findings;
}
