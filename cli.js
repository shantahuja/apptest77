#!/usr/bin/env node
/**
 * apptest77 - Test governance linter.
 *
 * Commands:
 *   run       - Discover batches and run them with coverage
 *   report    - Coverage dashboard per app per test type
 *   check     - Run governance rules and report a health score
 *   affected  - Determine which scopes are impacted by a code change
 *   init      - Generate a starter config file
 */
import {parseArgs} from 'node:util';

const USAGE = `
apptest77 <command> [options]

Commands:
  run        Discover batches, run tests with coverage
  report     Coverage dashboard per app per test type
  check      Run governance rules and report a health score
  affected   Determine which scopes a code change impacts
  trace      Per-scope coverage matrix with cross-batch detection
  triage     KEEP/INVESTIGATE verdicts with guardian protection
  init       Generate a starter apptest77.config.js

Options:
  --help     Show help
`;

const command = process.argv[2];

if (!command || command === '--help' || command === '-h') {
  console.log(USAGE.trim());
  process.exit(0);
}

switch (command) {
  case 'run': {
    const {default: run} = await import('./commands/run.js');
    run(process.argv.slice(3));
    break;
  }
  case 'report': {
    const {default: report} = await import('./commands/report.js');
    report(process.argv.slice(3));
    break;
  }
  case 'check': {
    const {default: check} = await import('./commands/check.js');
    check(process.argv.slice(3));
    break;
  }
  case 'affected': {
    const {default: affected} = await import('./commands/affected.js');
    affected(process.argv.slice(3));
    break;
  }
  case 'trace': {
    const {default: trace} = await import('./commands/trace.js');
    trace(process.argv.slice(3));
    break;
  }
  case 'triage': {
    const {default: triage} = await import('./commands/triage.js');
    triage(process.argv.slice(3));
    break;
  }
  case 'init': {
    const {default: init} = await import('./commands/init.js');
    init(process.argv.slice(3));
    break;
  }
  default:
    console.error(`Unknown command: ${command}`);
    console.log(USAGE.trim());
    process.exit(1);
}
