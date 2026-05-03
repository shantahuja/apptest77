/**
 * Context builder. Takes a validated config and loads all metrics data
 * into a shared context object that rules operate against.
 *
 * The context is immutable once built - rules read from it, never write to it.
 */
import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs';
import {resolve, join, basename} from 'node:path';

/**
 * Build a governance context from config + metrics on disk.
 *
 * @param {object} config - validated config from loadConfig
 * @returns {object} context with scopes, strategies, metrics, and timestamps
 */
export function buildContext(config) {
  const metricsDir = resolve(config.root, config.metrics);
  const metricsData = loadAllMetrics(metricsDir);

  // Build per-scope, per-strategy metric summaries
  const scopeMetrics = {};
  for (const [scopeName, scopeDef] of Object.entries(config.scopes)) {
    scopeMetrics[scopeName] = {};
    for (const strategy of scopeDef.strategies) {
      const key = `${scopeName}.${strategy}`;
      const data = metricsData[key] || null;
      scopeMetrics[scopeName][strategy] = data;
    }
  }

  return Object.freeze({
    config,
    scopes: config.scopes,
    strategies: config.strategies,
    metrics: scopeMetrics,
    raw: metricsData,
    metricsDir,
    timestamp: Date.now()
  });
}

/**
 * Load all metrics files from the flat directory.
 * Files are named: scope.strategy.json
 *
 * @param {string} dir - metrics directory path
 * @returns {object} map of "scope.strategy" -> parsed metrics
 */
function loadAllMetrics(dir) {
  const result = {};
  if (!existsSync(dir)) return result;

  const files = readdirSync(dir).filter(f => f.endsWith('.json'));
  for (const file of files) {
    const key = basename(file, '.json'); // "api.unit" from "api.unit.json"
    const fullPath = join(dir, file);
    try {
      const parsed = JSON.parse(readFileSync(fullPath, 'utf8'));
      // Attach file metadata
      const stat = statSync(fullPath);
      parsed._filePath = fullPath;
      parsed._lastModified = stat.mtimeMs;
      result[key] = parsed;
    } catch {
      // Skip malformed files
    }
  }
  return result;
}

/**
 * Aggregate metrics for a scope across all its strategies.
 * Returns total statements and covered statements.
 *
 * @param {object} ctx - governance context
 * @param {string} scopeName
 * @returns {{ totalStatements: number, coveredStatements: number, pct: number, byStrategy: object }}
 */
export function aggregateScope(ctx, scopeName) {
  const strategyMetrics = ctx.metrics[scopeName] || {};
  const byStrategy = {};

  // Track per-file best coverage to avoid double-counting files that appear
  // in multiple strategies (e.g. handler.js in both unit and e2e).
  const fileMap = new Map(); // file -> {statements, covered}

  for (const [strategy, data] of Object.entries(strategyMetrics)) {
    if (!data || !data.summary) continue;
    byStrategy[strategy] = {
      statements: data.summary.statements || 0,
      covered: data.summary.covered || 0,
      pct: data.summary.pct || 0
    };

    // Merge file-level data: take max covered per file
    if (data.files) {
      for (const [file, fileData] of Object.entries(data.files)) {
        const existing = fileMap.get(file);
        const stmts = fileData.statements || 0;
        const cov = fileData.covered || 0;
        if (!existing) {
          fileMap.set(file, {statements: stmts, covered: cov});
        } else {
          // Keep the higher coverage for this file
          existing.covered = Math.max(existing.covered, cov);
          existing.statements = Math.max(existing.statements, stmts);
        }
      }
    }
  }

  // Aggregate from deduplicated file map if available, else from summaries
  let totalStatements = 0;
  let coveredStatements = 0;

  if (fileMap.size > 0) {
    for (const {statements, covered} of fileMap.values()) {
      totalStatements += statements;
      coveredStatements += covered;
    }
  } else {
    // Fallback: sum strategy summaries (no file-level data available).
    // Note: this may overcount files that appear in multiple strategies,
    // since each strategy's summary is added independently. File-level data
    // (via collectMetrics with per-file breakdown) avoids this.
    for (const s of Object.values(byStrategy)) {
      totalStatements += s.statements;
      coveredStatements += s.covered;
    }
  }

  const pct = totalStatements > 0
    ? Math.round((coveredStatements / totalStatements) * 1000) / 10
    : 0;

  return {totalStatements, coveredStatements, pct, byStrategy};
}

/**
 * Get per-file metrics for a specific scope+strategy combo.
 *
 * @param {object} ctx
 * @param {string} scopeName
 * @param {string} strategy
 * @returns {object} file -> {statements, covered} or empty object
 */
export function scopeFiles(ctx, scopeName, strategy) {
  const data = (ctx.metrics[scopeName] || {})[strategy];
  return data && data.files ? data.files : {};
}
