/**
 * Rule registry. Each rule is a function: (context, options) => Finding[]
 *
 * Rules are pure functions - they read from the context, never mutate it.
 * A rule returns an empty array if everything is clean.
 */
import {checkMinCoverage} from './min-coverage.js';
import {checkNoGhostScopes} from './no-ghost-scopes.js';
import {checkNoRedundantTiers} from './no-redundant-tiers.js';
import {checkNoDangleTests} from './no-dangle-tests.js';
import {checkNoStaleData} from './no-stale-data.js';
import {checkNoUnmapped} from './no-unmapped.js';

/**
 * Return all built-in rules as a name -> function map.
 */
export function loadBuiltinRules() {
  return {
    'min-coverage':       checkMinCoverage,
    'no-ghost-scopes':    checkNoGhostScopes,
    'no-redundant-tiers': checkNoRedundantTiers,
    'no-dangle-tests':    checkNoDangleTests,
    'no-stale-data':      checkNoStaleData,
    'no-unmapped':        checkNoUnmapped
  };
}
