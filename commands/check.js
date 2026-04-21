/**
 * apptest77 check - Run all governance rules and report a health score.
 */
import {parseArgs} from 'node:util';
import {loadConfig} from '../core/config.js';
import {buildContext} from '../core/context.js';
import {runChecks} from '../core/rule-engine.js';
import {calculateScore} from '../core/score.js';
import {formatConsoleReport} from '../output/console.js';
import {formatJsonReport} from '../output/json.js';
import {crossDataForAllScopes} from '../core/cross.js';

const HELP = `
apptest77 check [options]

Run all governance rules against your test suite and report a health score.

Options:
  --config <path>   Path to config file (default: auto-discover)
  --json            Output as JSON
  --detail          Expand findings to show affected files
  --cross           Include cross-coverage analysis
  --strict          Exit 1 on any error-level finding
  --help            Show this help
`;

export default async function check(argv) {
  const {values} = parseArgs({
    args: argv,
    options: {
      config: {type: 'string'},
      json: {type: 'boolean', default: false},
      detail: {type: 'boolean', default: false},
      cross: {type: 'boolean', default: false},
      strict: {type: 'boolean', default: false},
      help: {type: 'boolean', default: false}
    },
    strict: true
  });

  if (values.help) {
    console.log(HELP.trim());
    process.exit(0);
  }

  const config = await loadConfig(process.cwd(), values.config);
  const ctx = buildContext(config);
  const engineResult = runChecks(ctx);
  const score = calculateScore(engineResult, ctx);

  if (values.json) {
    const report = formatJsonReport(engineResult, score, ctx);
    if (values.cross) {
      report.crossCoverage = crossDataForAllScopes(ctx);
    }
    console.log(JSON.stringify(report, null, 2));
  } else {
    const lines = formatConsoleReport(engineResult, score, ctx, {detail: values.detail, cross: values.cross});
    for (const line of lines) console.log(line);
  }

  if (values.strict && engineResult.counts.error > 0) {
    process.exit(1);
  }

  process.exit(0);
}

