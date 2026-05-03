/**
 * Config loader. Reads apptest77.config.js (ESM) or apptest77.config.json
 * and validates the shape. Single file = single source of truth.
 */
import {existsSync, readFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';

const CONFIG_NAMES = ['apptest77.config.js', 'apptest77.config.json'];

const DEFAULTS = {
  strategies: {
    unit:        {cost: 0},
    integration: {cost: 1},
    smoke:       {cost: 2},
    browser:     {cost: 3},
    e2e:         {cost: 4}
  },
  source: {
    include: ['src/**'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    tests: ['**/*.test.*', '**/*.spec.*', 'test/**', 'tests/**']
  },
  rules: {
    'min-coverage':       {level: 'error', threshold: 80},
    'no-ghost-scopes':    {level: 'warn'},
    'no-redundant-tiers': {level: 'warn', margin: 5},
    'no-dangle-tests':    {level: 'error'},
    'no-stale-data':      {level: 'warn', maxAgeDays: 7},
    'no-unmapped':        {level: 'warn'}
  }
};

/**
 * Find and load config from the given directory.
 * @param {string} [dir=process.cwd()] - directory to search
 * @param {string} [explicitPath] - explicit config path overrides search
 * @returns {object} validated config
 */
export async function loadConfig(dir = process.cwd(), explicitPath) {
  const configPath = explicitPath
    ? resolve(explicitPath)
    : findConfig(dir);

  if (!configPath) {
    throw new Error(
      `No config found. Run "apptest77 init" or create ${CONFIG_NAMES[0]}`
    );
  }

  let raw;
  if (configPath.endsWith('.json')) {
    raw = JSON.parse(readFileSync(configPath, 'utf8'));
  } else {
    const mod = await import(pathToFileURL(configPath).href);
    raw = mod.default || mod;
  }

  return normalize(raw, configPath);
}

/**
 * Walk up from dir looking for a config file.
 */
const MAX_CONFIG_WALK_DEPTH = 10;

function findConfig(dir) {
  let current = resolve(dir);
  const root = resolve('/');
  let depth = 0;
  while (current !== root && depth < MAX_CONFIG_WALK_DEPTH) {
    for (const name of CONFIG_NAMES) {
      const candidate = join(current, name);
      if (existsSync(candidate)) return candidate;
    }
    const parent = resolve(current, '..');
    if (parent === current) break;
    current = parent;
    depth++;
  }
  return null;
}

/**
 * Merge raw config with defaults and validate.
 */
function normalize(raw, configPath) {
  if (!raw.scopes || typeof raw.scopes !== 'object') {
    throw new Error('Config must define "scopes" (object of scope definitions)');
  }

  const config = {
    configPath,
    root: raw.root || '.',
    scopes: {},
    strategies: {...DEFAULTS.strategies, ...raw.strategies},
    testTypes: raw.testTypes || null,
    metrics: raw.metrics || './metrics',
    source: {...DEFAULTS.source, ...raw.source},
    rules: {...DEFAULTS.rules, ...raw.rules}
  };

  // Validate scopes
  for (const [name, def] of Object.entries(raw.scopes)) {
    if (!def.include || !Array.isArray(def.include)) {
      throw new Error(`Scope "${name}" must have an "include" array`);
    }
    config.scopes[name] = {
      include: def.include,
      exclude: def.exclude || [],
      strategies: def.strategies || Object.keys(config.strategies),
      description: def.description || '',
      regressions: def.regressions || {}
    };
  }

  // Validate strategies
  for (const [name, def] of Object.entries(config.strategies)) {
    if (def.cost !== undefined && (typeof def.cost !== 'number' || def.cost < 0)) {
      throw new Error(`Strategy "${name}" cost must be a non-negative number`);
    }
  }

  // Validate rules
  const knownRules = new Set(Object.keys(DEFAULTS.rules));
  for (const [name, opts] of Object.entries(config.rules)) {
    if (opts.level && !['error', 'warn', 'off'].includes(opts.level)) {
      throw new Error(`Rule "${name}" level must be error, warn, or off`);
    }
    if (opts.threshold !== undefined && (typeof opts.threshold !== 'number' || opts.threshold < 0 || opts.threshold > 100)) {
      throw new Error(`Rule "${name}" threshold must be a number between 0 and 100`);
    }
    if (!knownRules.has(name)) {
      console.warn(`[apptest77] Warning: unknown rule "${name}" in config -- will be skipped`);
    }
  }

  return config;
}

export {DEFAULTS, CONFIG_NAMES};
