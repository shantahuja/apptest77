/**
 * apptest77 run - Dynamic batch runner with coverage collection.
 *
 * Discovers batches from the filesystem, runs each with a configurable
 * test command + --coverage, and saves results to the metrics directory.
 */
import {parseArgs} from 'node:util';
import {spawnSync, spawn} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {loadConfig} from '../core/config.js';
import {discoverAll} from '../core/discover.js';

const HELP = `
apptest77 run [options]

Discover test batches and run them with coverage.

Options:
  --config <path>   Path to config file (default: auto-discover)
  --app <name>      Run only this app (default: all)
  --type <name>     Run only this test type (default: all)
  --dry-run         Show what would run without executing
  --parallel        Run batches in parallel within each type
  --json            Output results as JSON
  --help            Show this help

The runner discovers batches from your directory structure:
  <root>/<app>/<testType>/<batch>/

For each batch, it runs the configured test command with --coverage
and saves metrics to the metrics directory.
`;

/**
 * Run a single batch asynchronously (for --parallel mode).
 * Uses spawn instead of spawnSync to allow concurrent execution.
 */
function runBatchAsync(item) {
  return new Promise((resolve) => {
    const start = Date.now();
    const cmdLine = item.cmd
      .replace(/\{batch\}/g, item.batchPath)
      .replace(/\{name\}/g, item.batch)
      .replace(/\{app\}/g, item.app)
      .replace(/\{type\}/g, item.testType);

    const child = spawn('sh', ['-c', cmdLine], {
      cwd: item.batchPath,
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 300000
    });

    child.on('close', (code) => {
      const duration = Date.now() - start;
      // code is null when the process was killed by a signal — treat as failure
      const exitCode = code ?? 1;
      resolve({
        app: item.app,
        testType: item.testType,
        batch: item.batch,
        status: exitCode === 0 ? 'pass' : 'fail',
        exitCode,
        duration,
        files: item.files
      });
    });

    child.on('error', () => {
      const duration = Date.now() - start;
      resolve({
        app: item.app,
        testType: item.testType,
        batch: item.batch,
        status: 'fail',
        exitCode: 1,
        duration,
        files: item.files
      });
    });
  });
}

export default async function run(argv) {
  const {values} = parseArgs({
    args: argv,
    options: {
      config: {type: 'string'},
      app: {type: 'string'},
      type: {type: 'string'},
      'dry-run': {type: 'boolean', default: false},
      parallel: {type: 'boolean', default: false},
      json: {type: 'boolean', default: false},
      help: {type: 'boolean', default: false}
    },
    strict: true
  });

  if (values.help) {
    console.log(HELP.trim());
    process.exit(0);
  }

  const config = await loadConfig(process.cwd(), values.config);
  const testTypes = Object.keys(config.testTypes || config.strategies || {});
  const root = resolve(config.root || '.');

  // Discover
  const discovery = discoverAll(root, testTypes);

  if (discovery.total.batches === 0) {
    console.log('No batches discovered.');
    process.exit(0);
  }

  // Filter
  const filteredApps = values.app
    ? Object.fromEntries(Object.entries(discovery.apps).filter(([k]) => k === values.app))
    : discovery.apps;

  // Build run plan
  const plan = [];
  for (const [appName, types] of Object.entries(filteredApps)) {
    for (const [typeName, batches] of Object.entries(types)) {
      if (values.type && typeName !== values.type) continue;

      const runner = (config.testTypes || {})[typeName] || {};
      for (const batch of batches) {
        plan.push({
          app: appName,
          testType: typeName,
          batch: batch.name,
          batchPath: batch.path,
          files: batch.files,
          cmd: runner.cmd || `npx vitest run --coverage`,
          cost: runner.cost || 0
        });
      }
    }
  }

  // Sort by cost (cheapest first)
  plan.sort((a, b) => a.cost - b.cost);

  if (values['dry-run']) {
    if (values.json) {
      console.log(JSON.stringify(plan, null, 2));
    } else {
      console.log(`Discovered ${plan.length} batch(es) across ${Object.keys(filteredApps).length} app(s)\n`);
      for (const item of plan) {
        console.log(`  ${item.app}/${item.testType}/${item.batch}  (${item.files} files)  ->  ${item.cmd}`);
      }
      console.log('');
      console.log('(dry run - nothing executed)');
    }
    process.exit(0);
  }

  // Execute
  const metricsDir = resolve(config.metrics || './metrics');
  if (!existsSync(metricsDir)) mkdirSync(metricsDir, {recursive: true});

  const results = [];
  const mode = values.parallel ? 'parallel' : 'sequential';
  console.log(`Running ${plan.length} batch(es) (${mode})...\n`);

  if (values.parallel) {
    // Parallel: run all batches concurrently, print each result as it finishes
    const promises = plan.map((item) =>
      runBatchAsync(item).then((r) => {
        const icon = r.exitCode === 0 ? '\x1b[32m\u2714\x1b[0m' : '\x1b[31m\u2716\x1b[0m';
        console.log(`  [${r.testType}] ${r.app}/${r.testType}/${r.batch} ${icon} ${r.status} (${Math.round(r.duration / 1000)}s)`);
        results.push(r);
        return r;
      })
    );
    await Promise.all(promises);
  } else {
    // Sequential: run one at a time
    for (const item of plan) {
      const label = `${item.app}/${item.testType}/${item.batch}`;
      const start = Date.now();

      process.stdout.write(`  [${item.testType}] ${label} ...`);

      const cmdLine = item.cmd
        .replace(/\{batch\}/g, item.batchPath)
        .replace(/\{name\}/g, item.batch)
        .replace(/\{app\}/g, item.app)
        .replace(/\{type\}/g, item.testType);

      let exitCode = 0;
      let stdout = '';
      try {
        const result = spawnSync('sh', ['-c', cmdLine], {
          cwd: item.batchPath,
          encoding: 'utf8',
          timeout: 300000,
          stdio: ['pipe', 'pipe', 'pipe']
        });
        // status is null when the process was killed by a signal — treat as failure
        exitCode = result.status ?? 1;
        stdout = result.stdout || '';
      } catch (err) {
        exitCode = 1;
        stdout = err.message;
      }

      const duration = Date.now() - start;
      const status = exitCode === 0 ? 'pass' : 'fail';
      const icon = exitCode === 0 ? '\x1b[32m\u2714\x1b[0m' : '\x1b[31m\u2716\x1b[0m';

      console.log(` ${icon} ${status} (${Math.round(duration / 1000)}s)`);

      results.push({
        app: item.app,
        testType: item.testType,
        batch: item.batch,
        status,
        exitCode,
        duration,
        files: item.files
      });
    }
  }

  // Save run summary
  const summaryPath = join(metricsDir, '_run-summary.json');
  writeFileSync(summaryPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    results,
    total: results.length,
    passed: results.filter(r => r.status === 'pass').length,
    failed: results.filter(r => r.status === 'fail').length
  }, null, 2));

  console.log('');
  const passed = results.filter(r => r.status === 'pass').length;
  const failed = results.filter(r => r.status === 'fail').length;
  console.log(`Done. ${passed} passed, ${failed} failed.`);
  console.log(`Summary: ${summaryPath}`);

  if (values.json) {
    console.log(JSON.stringify(results, null, 2));
  }

  process.exit(failed > 0 ? 1 : 0);
}
