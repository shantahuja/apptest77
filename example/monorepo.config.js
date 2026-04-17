/**
 * Example config for a monorepo with multiple apps,
 * each having multiple test types (browser, smoke, integration, playwright).
 *
 * The directory structure:
 *   <root>/experience/browser/<batch>/
 *   <root>/experience/smoke/<batch>/
 *   <root>/experience/integration/<batch>/
 *   <root>/experience/playwright/<batch>/
 *   <root>/services/browser/<batch>/
 *   ...
 */
export default {
  root: '.',

  scopes: {
    'perf-head': {
      include: ['perf-head/**'],
      description: 'Performance-critical rendering paths',
      strategies: ['playwright', 'browser', 'smoke', 'integration']
    },
    experience: {
      include: ['experience/**'],
      description: 'User-facing experience layer',
      strategies: ['playwright', 'browser', 'smoke', 'integration'],
      regressions: {
        // Playwright has specific specs that prove business rules for search.
        // Don't flag playwright as redundant for these - it needs to be there.
        playwright: ['experience/search/**']
      }
    },
    services: {
      include: ['services/**'],
      description: 'Backend service layer',
      strategies: ['playwright', 'smoke', 'integration']
    }
  },

  testTypes: {
    playwright:   {cmd: 'npx playwright test {batch}', cost: 4},
    browser:      {cmd: 'npx vitest run --browser {batch}', cost: 3},
    smoke:        {cmd: 'npx vitest run {batch}', cost: 2},
    integration:  {cmd: 'npx vitest run {batch}', cost: 1}
  },

  strategies: {
    playwright:   {cost: 4},
    browser:      {cost: 3},
    smoke:        {cost: 2},
    integration:  {cost: 1}
  },

  metrics: './example/metrics',

  source: {
    include: ['src/**/*.{js,ts}'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    tests: ['**/*.test.*', '**/*.spec.*']
  },

  rules: {
    'min-coverage':       {level: 'error', threshold: 80},
    'no-ghost-scopes':    {level: 'warn'},
    'no-redundant-tiers': {level: 'warn', margin: 5},
    'no-orphan-tests':    {level: 'error'},
    'no-stale-data':      {level: 'warn', maxAgeDays: 7},
    'no-unmapped':        {level: 'warn'}
  }
};
