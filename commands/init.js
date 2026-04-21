/**
 * apptest77 init - Generate a starter config file.
 */
import {existsSync, writeFileSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';

const STARTER_CONFIG = `export default {
  // Directory scopes - each scope groups related source code
  scopes: {
    app: {
      include: ['src/**'],
      description: 'Main application code',
      strategies: ['unit', 'integration']
    }
  },

  // Test strategies ranked by cost (0 = cheapest)
  strategies: {
    unit:        { cost: 0 },
    integration: { cost: 1 },
    smoke:       { cost: 2 },
    browser:     { cost: 3 },
    e2e:         { cost: 4 }
  },

  // Where to find metrics data (scope.strategy.json files)
  metrics: './metrics',

  // Source file discovery
  source: {
    include: ['src/**'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    tests: ['**/*.test.*', '**/*.spec.*', 'test/**', 'tests/**']
  },

  // Governance rules
  rules: {
    'min-coverage':       { level: 'error', threshold: 80 },
    'no-ghost-scopes':    { level: 'warn' },
    'no-redundant-tiers': { level: 'warn', margin: 5 },
    'no-dangle-tests':    { level: 'error' },
    'no-stale-data':      { level: 'warn', maxAgeDays: 7 },
    'no-unmapped':        { level: 'warn' }
  }
};
`;

const SAMPLE_METRICS = {
  summary: {statements: 100, covered: 85, pct: 85},
  files: {
    'src/index.js': {statements: 60, covered: 55},
    'src/utils.js': {statements: 40, covered: 30}
  },
  timestamp: new Date().toISOString()
};

export default function init(_argv) {
  const configPath = join(process.cwd(), 'apptest77.config.js');

  if (existsSync(configPath)) {
    console.log('Config already exists: apptest77.config.js');
    process.exit(0);
  }

  writeFileSync(configPath, STARTER_CONFIG);
  console.log('Created apptest77.config.js');

  // Create example metrics
  const metricsDir = join(process.cwd(), 'metrics');
  if (!existsSync(metricsDir)) {
    mkdirSync(metricsDir, {recursive: true});
    writeFileSync(
      join(metricsDir, 'app.unit.json'),
      JSON.stringify(SAMPLE_METRICS, null, 2)
    );
    console.log('Created metrics/app.unit.json (sample)');
  }

  console.log('');
  console.log('Run "apptest77 check" to see your governance score.');
}
