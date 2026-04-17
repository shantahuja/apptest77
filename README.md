# apptest77

Test governance linter. Health scores, rule-based checks, and change impact analysis for test suites at scale.

Think ESLint, but for your test strategy. Define scopes, attach test strategies, and get a governance health score from 0-100.

Zero dependencies. Node.js only.

## Quick start

```bash
apptest77 init                  # generate starter config + sample metrics
apptest77 check                 # run all rules, see your health score
apptest77 affected --base main  # which scopes does your diff impact?
```

## What it does

```
$ apptest77 check

apptest77  test governance linter

  Health Score:  73/100  C

  Dimension              Score
  ────────────────────── ────────
  Coverage health        ████████░░░░ 18/30
  Governance reach       █████████████ 25/25
  Data freshness         █████████████ 15/15
  Test efficiency        ██████░░░░░░ 15/30

  Findings (3)

  ✖ ERROR min-coverage           auth: 40% coverage (minimum: 80%)
  ▲ WARN  no-ghost-scopes        ui/unit: 100 statements, 0% own coverage
  ▲ WARN  no-redundant-tiers     api: e2e is 95% redundant with unit (cheaper)

  Rules: 3 passed, 1 errors, 2 warnings
  Scopes: 3
```

## Config

One file. Single source of truth.

```js
// apptest77.config.js
export default {
  scopes: {
    api: {
      include: ['src/api/**'],
      description: 'HTTP handlers, routing, middleware',
      strategies: ['unit', 'integration', 'e2e']
    },
    auth: {
      include: ['src/auth/**'],
      strategies: ['unit', 'e2e']
    }
  },

  strategies: {
    unit:        { cost: 0 },
    integration: { cost: 1 },
    smoke:       { cost: 2 },
    browser:     { cost: 3 },
    e2e:         { cost: 4 }
  },

  metrics: './metrics',

  source: {
    include: ['src/**/*.{js,ts}'],
    exclude: ['**/node_modules/**'],
    tests: ['**/*.test.*', '**/*.spec.*']
  },

  rules: {
    'min-coverage':       { level: 'error', threshold: 80 },
    'no-ghost-scopes':    { level: 'warn' },
    'no-redundant-tiers': { level: 'warn', margin: 5 },
    'no-orphan-tests':    { level: 'error' },
    'no-stale-data':      { level: 'warn', maxAgeDays: 7 },
    'no-unmapped':        { level: 'warn' }
  }
};
```

## Metrics data

Flat files named `scope.strategy.json` in your metrics directory:

```
metrics/
  api.unit.json
  api.e2e.json
  auth.unit.json
```

Each file:

```json
{
  "summary": { "statements": 200, "covered": 180, "pct": 90 },
  "files": {
    "src/api/handler.js": { "statements": 80, "covered": 75 },
    "src/api/router.js": { "statements": 60, "covered": 55 }
  },
  "timestamp": "2026-04-15T10:00:00Z"
}
```

## Commands

### `apptest77 check`

Run all governance rules and report a health score.

| Option | Description |
|--------|-------------|
| `--config <path>` | Config file path (default: auto-discover) |
| `--json` | JSON output for CI |
| `--strict` | Exit 1 on any error-level finding |

### `apptest77 affected`

Determine which scopes are impacted by a code change.

| Option | Description |
|--------|-------------|
| `--base <ref>` | Git ref to diff against |
| `--config <path>` | Config file path |
| `--stdin` | Read file list from stdin |
| `--json` | JSON output |

```bash
apptest77 affected --base main
echo "src/api/handler.js" | apptest77 affected --stdin
```

### `apptest77 init`

Generate a starter `apptest77.config.js` and sample metrics.

## Rules

### `min-coverage`

Every scope must meet a minimum coverage percentage.

| Option | Default |
|--------|---------|
| `threshold` | `80` |

### `no-ghost-scopes`

Flags scopes that have test strategies configured but 0% own coverage. A ghost scope means tests exist but aren't exercising the scope's code.

### `no-redundant-tiers`

Detects when an expensive strategy (e.g. e2e) is fully covered by a cheaper one (e.g. unit). Why pay for E2E when unit already covers the same code?

| Option | Default |
|--------|---------|
| `margin` | `5` (%) |

### `no-orphan-tests`

Flags files that appear in metrics but aren't governed by any scope. Orphan coverage has no owner.

### `no-stale-data`

Checks that metrics files are recent enough to trust.

| Option | Default |
|--------|---------|
| `maxAgeDays` | `7` |

### `no-unmapped`

Flags source files that have coverage data but no scope claims them.

## Health score

The score is 0-100 across four dimensions:

| Dimension | Points | What it measures |
|-----------|--------|-----------------|
| Coverage health | 30 | Are scopes meeting thresholds? |
| Governance reach | 25 | Are all files governed by a scope? |
| Data freshness | 15 | Is metrics data recent? |
| Test efficiency | 30 | No ghosts, no redundant tiers? |

Grades: A (90+), B (80+), C (70+), D (60+), F (<60)

## Architecture

```
apptest77/
  cli.js              Entry point (3 commands)
  commands/
    check.js           Run rules, compute score, format output
    affected.js        Classify changes, resolve scope impact
    init.js            Generate starter config
  core/
    config.js          Load + validate apptest77.config.js
    context.js         Build shared context from config + metrics
    engine.js          Run rules against context, collect findings
    score.js           Calculate 0-100 health score from findings
    glob.js            Minimal glob matching (zero deps)
  rules/
    index.js           Rule registry
    min-coverage.js    Threshold check per scope
    no-ghost-scopes.js Ghost detection (0% own coverage)
    no-redundant-tiers.js  Redundancy between cheap/expensive strategies
    no-orphan-tests.js Unowned coverage files
    no-stale-data.js   Metrics freshness check
    no-unmapped.js     Ungoverned source files
  output/
    console.js         Rich terminal output with score bars
    json.js            Structured JSON for CI
```

## Tests

```bash
npm test
# 67 tests, 0 dependencies
```

## License

MIT
