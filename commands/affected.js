/**
 * apptest77 affected - Determine which scopes are impacted by a code change.
 *
 * Reads changed files from git diff or stdin, classifies them,
 * and resolves which scopes need to be tested.
 */
import {parseArgs} from 'node:util';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {loadConfig} from '../core/config.js';
import {simpleMatch} from '../core/glob.js';

const HELP = `
apptest77 affected [options]

Determine which scopes are impacted by a code change.

Options:
  --base <ref>      Git ref to diff against (required unless --stdin)
  --config <path>   Path to config file (default: auto-discover)
  --stdin           Read file list from stdin instead of git
  --json            Output as JSON
  --help            Show this help
`;

export default async function affected(argv) {
  const {values} = parseArgs({
    args: argv,
    options: {
      base: {type: 'string'},
      config: {type: 'string'},
      stdin: {type: 'boolean', default: false},
      json: {type: 'boolean', default: false},
      help: {type: 'boolean', default: false}
    },
    strict: true
  });

  if (values.help) {
    console.log(HELP.trim());
    process.exit(0);
  }

  if (!values.base && !values.stdin) {
    console.error('Error: --base <ref> or --stdin is required');
    process.exit(1);
  }

  const config = await loadConfig(process.cwd(), values.config);

  // Get changed files
  const changedFiles = values.stdin
    ? readStdin()
    : gitDiff(values.base);

  if (changedFiles.length === 0) {
    if (values.json) console.log('[]');
    else console.log('No changed files.');
    process.exit(0);
  }

  // Classify changes
  const classified = classifyChanges(changedFiles, config.source);

  // Resolve impacted scopes
  const impacted = resolveImpact(classified.source, config.scopes);

  if (values.json) {
    console.log(JSON.stringify({
      changedFiles: changedFiles.length,
      classified,
      impacted: impacted.scopes,
      plan: impacted.plan
    }, null, 2));
    process.exit(0);
  }

  // Human output
  console.log(`Changed files: ${changedFiles.length}`);
  console.log(`  source: ${classified.source.length}, test: ${classified.test.length}, other: ${classified.other.length}`);
  console.log('');

  if (impacted.scopes.length === 0) {
    console.log('No scopes impacted (changes are test/config/doc only).');
  } else {
    console.log(`Impacted scopes (${impacted.scopes.length}):`);
    for (const s of impacted.scopes) {
      const files = impacted.plan[s] || [];
      console.log(`  ${s}  (${files.length} file${files.length !== 1 ? 's' : ''})`);
    }
  }

  console.log('');
  process.exit(0);
}

/**
 * Classify changed files into source, test, and other.
 */
export function classifyChanges(files, sourceConfig) {
  const result = {source: [], test: [], other: []};
  const testPatterns = sourceConfig.tests || [];
  const excludePatterns = sourceConfig.exclude || [];

  for (const file of files) {
    const isExcluded = excludePatterns.some(p => simpleMatch(p, file));
    if (isExcluded) {
      result.other.push(file);
      continue;
    }

    const isTest = testPatterns.some(p => simpleMatch(p, file));
    if (isTest) {
      result.test.push(file);
    } else {
      result.source.push(file);
    }
  }

  return result;
}

/**
 * Resolve which scopes are impacted by changed source files.
 */
export function resolveImpact(sourceFiles, scopes) {
  const plan = {};

  for (const file of sourceFiles) {
    for (const [scopeName, scopeDef] of Object.entries(scopes)) {
      const included = scopeDef.include.some(p => simpleMatch(p, file));
      const excluded = (scopeDef.exclude || []).some(p => simpleMatch(p, file));

      if (included && !excluded) {
        if (!plan[scopeName]) plan[scopeName] = [];
        plan[scopeName].push(file);
      }
    }
  }

  return {
    scopes: Object.keys(plan).sort(),
    plan
  };
}

/**
 * Read file list from stdin.
 */
function readStdin() {
  try {
    const input = readFileSync(0, 'utf8');
    return input.split('\n').map(l => l.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Get changed files from git diff.
 */
function gitDiff(base) {
  const result = spawnSync('git', ['diff', '--name-only', base], {encoding: 'utf8'});
  if (result.status !== 0) {
    throw new Error(`Git diff failed: ${result.stderr || 'unknown error'}`);
  }
  return result.stdout.split('\n').map(l => l.trim()).filter(Boolean);
}
