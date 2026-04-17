/**
 * Rule engine. Loads enabled rules from config, runs each against the
 * governance context, and collects findings.
 *
 * Architecture: each rule is a function that receives (context, options)
 * and returns an array of findings. The rule-engine orchestrates execution
 * and merges results.
 */
import {loadBuiltinRules} from '../rules/index.js';

/**
 * @typedef {object} Finding
 * @property {string} rule - rule name
 * @property {'error'|'warn'} level - severity
 * @property {string} message - human-readable description
 * @property {string} [scope] - affected scope name
 * @property {string} [strategy] - affected strategy name
 * @property {string} [file] - affected file path
 * @property {object} [data] - rule-specific structured data
 */

/**
 * Run all enabled rules against a governance context.
 *
 * @param {object} ctx - built context from buildContext
 * @returns {{ findings: Finding[], counts: {error: number, warn: number, pass: number}, ruleResults: object }}
 */
export function runChecks(ctx) {
  const builtins = loadBuiltinRules();
  const ruleConfig = ctx.config.rules || {};

  const findings = [];
  const ruleResults = {};

  for (const [ruleName, ruleFn] of Object.entries(builtins)) {
    const opts = ruleConfig[ruleName] || {};
    if (opts.level === 'off') {
      ruleResults[ruleName] = {status: 'off', findings: []};
      continue;
    }

    const level = opts.level || 'warn';
    let ruleFindings;

    try {
      ruleFindings = ruleFn(ctx, opts);
    } catch (err) {
      ruleFindings = [{
        rule: ruleName,
        level: 'error',
        message: `Rule crashed: ${err.message}`
      }];
    }

    // Stamp each finding with the rule name and configured level
    const stamped = ruleFindings.map(f => ({
      ...f,
      rule: ruleName,
      level: f.level || level
    }));

    ruleResults[ruleName] = {
      status: stamped.length > 0 ? 'fail' : 'pass',
      findings: stamped
    };

    findings.push(...stamped);
  }

  const counts = {
    error: findings.filter(f => f.level === 'error').length,
    warn: findings.filter(f => f.level === 'warn').length,
    pass: Object.values(ruleResults).filter(r => r.status === 'pass').length
  };

  return {findings, counts, ruleResults};
}

/**
 * Filter findings by level.
 */
export function findingsByLevel(findings, level) {
  return findings.filter(f => f.level === level);
}

/**
 * Group findings by scope.
 */
export function findingsByScope(findings) {
  const grouped = {};
  for (const f of findings) {
    const key = f.scope || '_global';
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(f);
  }
  return grouped;
}
