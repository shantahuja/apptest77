export default {
  scopes: {
    api: {
      include: ['src/api/**'],
      description: 'HTTP handlers, routing, middleware',
      strategies: ['unit', 'integration', 'e2e']
    },
    auth: {
      include: ['src/auth/**'],
      description: 'Authentication and session management',
      strategies: ['unit', 'e2e']
    },
    ui: {
      include: ['src/ui/**'],
      description: 'Frontend components and rendering',
      strategies: ['unit', 'browser']
    }
  },

  strategies: {
    unit:        {cost: 0},
    integration: {cost: 1},
    browser:     {cost: 3},
    e2e:         {cost: 4}
  },

  metrics: './example/metrics',

  source: {
    include: ['src/**/*.{js,ts}'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    tests: ['**/*.test.*', '**/*.spec.*', 'test/**']
  },

  rules: {
    'min-coverage':       {level: 'error', threshold: 80},
    'no-ghost-scopes':    {level: 'warn'},
    'no-redundant-tiers': {level: 'warn', margin: 5},
    'no-orphan-tests':    {level: 'error'},
    'no-stale-data':      {level: 'off'},
    'no-unmapped':        {level: 'warn'}
  }
};
