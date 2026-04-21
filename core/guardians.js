/**
 * Guardian registry -- defect/regression protection for scopes.
 *
 * A guardian is a defect or regression ticket that protects a scope from
 * removal. If a scope has guardian-protected tests, triage will always
 * verdict KEEP regardless of coverage or redundancy.
 *
 * Guardians are declared in guardians.json:
 *   {
 *     "experience": {
 *       "REG-001": { "description": "checkout flow regression", "specs": ["checkout.spec.js"] },
 *       "REG-002": { "description": "search result ordering", "specs": ["search.spec.js"] }
 *     }
 *   }
 *
 * The registry is optional. If it doesn't exist, triage falls through
 * to coverage-based verdicts.
 */
import {existsSync, readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';

const GUARDIANS_NAMES = ['guardians.json', 'apptest77.guardians.json'];

/**
 * Load guardians registry from the config directory.
 *
 * @param {string} dir - directory to search
 * @param {string} [explicitPath] - explicit path override
 * @returns {object} scope -> { ticketId -> { description, specs } }
 */
export function loadGuardians(dir, explicitPath) {
  const filePath = explicitPath
    ? resolve(explicitPath)
    : findGuardians(dir);

  if (!filePath) return {};

  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return {};
  }
}

/**
 * Check if a scope has guardian protection.
 *
 * @param {object} guardians - loaded guardians registry
 * @param {string} scopeName - scope to check
 * @returns {{ protected: boolean, tickets: string[] }}
 */
export function isGuarded(guardians, scopeName) {
  const scopeGuardians = guardians[scopeName];
  if (!scopeGuardians || typeof scopeGuardians !== 'object') {
    return { protected: false, tickets: [] };
  }
  const tickets = Object.keys(scopeGuardians).filter(k => !k.startsWith('_'));
  return {
    protected: tickets.length > 0,
    tickets
  };
}

/**
 * Get all guardian tickets across all scopes.
 *
 * @param {object} guardians - loaded guardians registry
 * @returns {Array<{scope: string, ticket: string, description: string, specs: string[]}>}
 */
export function allGuardianEntries(guardians) {
  const entries = [];
  for (const [scope, tickets] of Object.entries(guardians)) {
    if (typeof tickets !== 'object') continue;
    for (const [ticket, meta] of Object.entries(tickets)) {
      if (ticket.startsWith('_')) continue;
      entries.push({
        scope,
        ticket,
        description: meta?.description || '',
        specs: meta?.specs || []
      });
    }
  }
  return entries;
}

function findGuardians(dir) {
  const current = resolve(dir);
  for (const name of GUARDIANS_NAMES) {
    const candidate = join(current, name);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}
