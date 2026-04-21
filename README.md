Regressions happen quickly, and the response needs to be just as fast — **not** only **from the custodians of the repository**. When a **customer** reports an issue, **someone** needs to be able to **quickly map that problem** to the underlying **business need**, even if they are **not close to the code.**
**Application tests are where that mapping lives.**
The it() block defines what the **product** does and why in **human-readable terms**, rather than how the code works internally. When those tests are annotated and **tracked through app-test-analyze**, we establish a **direct line from customer problem** → **business need** → **test** → **production code**.

# apptest77

Test governance linter for monorepos. Coverage dashboards, rule-based checks, cross-coverage detection, and change impact analysis.

Think ESLint, but for your test strategy. Define scopes, attach test strategies (playwright, browser, smoke, integration), and get a health score that factors in both coverage and rule-engine richness.

Zero dependencies. Node.js >= 18 (uses ESM, top-level `await`, `node:` imports).

## Quick start

```bash
apptest77 init                  # generate starter config + sample metrics
apptest77 check                 # run rules, see your health score
apptest77 check --detail        # expand findings to show affected files
apptest77 affected --base main  # which scopes does your diff impact?
```

## What it does

```
$ apptest77 check

apptest77  test governance linter

  Health:  58%  F  (coverage 72% x richness 81%)

  experience  ████████████░░░░  76%  (955/1250)
  perf-head   ██████████████░░  88%  (317/360)
  services    █████████░░░░░░░  55%  (375/680)
  ──────────────────────────────────────────
  overall     ████████████░░░░  72%  (1647/2290)

  By test type

  playwright   █████████████░░░  79%  (652/830)
  browser      ████████████░░░░  76%  (365/480)
  smoke        ████░░░░░░░░░░░░  24%  (90/380)
  integration  ██████████████░░  90%  (540/600)

  Findings (13)

  ✖ ERROR  experience: 76.4% coverage (minimum: 80%)
  ✖ ERROR  services: 55.1% coverage (minimum: 80%)
  ▲ WARN   services/smoke: 180 statements, 0% own coverage
  ▲ WARN   experience: playwright is 100% redundant with
           integration (cheaper) [2 file(s) protected by regression specs]
  ▲ WARN   experience: integration covers 2 file(s) already proven by
           playwright regression specs - consider removing integration tests

  Insights

  ▲  1 ghost tier(s) detected: services/smoke.
  ◆  7 redundant tier(s) found. Cheaper strategies already cover the same files.
  ✖  experience is closest to passing at 76.4% (needs 80%).

  Cross-coverage

  ▲  experience: playwright covers 3 file(s) owned by integration at avg 87%
  ▲  perf-head: browser covers 2 file(s) owned by playwright at avg 86%

  Rules: 1 passed, 3 errors, 10 warnings
  Scopes: 3  Strategies: 4
```

## Config

One file. Single source of truth.

```js
// apptest77.config.js
export default {
  scopes: {
    experience: {
      include: ['experience/**'],
      strategies: ['playwright', 'browser', 'smoke', 'integration'],
      regressions: {
        // Playwright has specs that prove business rules for search.
        // Don't flag playwright as redundant for these files.
        playwright: ['experience/search/**']
      }
    },
    services: {
      include: ['services/**'],
      strategies: ['playwright', 'smoke', 'integration']
    }
  },

  strategies: {
    integration: { cost: 1 },
    smoke:       { cost: 2 },
    browser:     { cost: 3 },
    playwright:  { cost: 4 }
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
    'no-dangle-tests':    { level: 'error' },
    'no-stale-data':      { level: 'warn', maxAgeDays: 7 },
    'no-unmapped':        { level: 'warn' },
  }
};
```

### Regressions

If an expensive strategy (e.g. playwright) has dedicated specs that prove a business rule or regression, mark those files as protected:

```js
regressions: {
  playwright: ['experience/search/**', 'experience/checkout/**']
}
```

Protected files are excluded from redundancy checks against that strategy. Instead, if a cheaper tier also covers them, the cheaper tier is flagged as redundant for those files. The logic flips - playwright keeps its tests, the cheaper one should drop them.

## Metrics data

Flat files named `scope.strategy.json` in your metrics directory:

```
metrics/
  experience.playwright.json
  experience.browser.json
  services.integration.json
```

Each file:

```json
{
  "summary": { "statements": 200, "covered": 180, "pct": 90 },
  "files": {
    "experience/layout/header.js": { "statements": 80, "covered": 75 },
    "experience/search/bar.js": { "statements": 120, "covered": 100 }
  },
  "timestamp": "2025-04-15T10:00:00Z"
}
```

## Commands

### `apptest77 check`

Run all governance rules and report health score with coverage dashboard.

| Option | Description |
|--------|-------------|
| `--config <path>` | Config file path (default: auto-discover) |
| `--detail` | Expand findings to show affected files |
| `--json` | JSON output for CI |
| `--cross` | Include cross-coverage analysis between test types |
| `--strict` | Exit 1 on any error-level finding |

### `apptest77 run`

Discover test batches and run them with coverage collection.

| Option | Description |
|--------|-------------|
| `--config <path>` | Config file path |
| `--app <name>` | Filter to specific app |
| `--type <name>` | Filter to specific test type |
| `--dry-run` | Show what would run without executing |
| `--parallel` | Run batches in parallel |
| `--json` | Output results as JSON |

### `apptest77 report`

Coverage dashboard per app and test type with cross-coverage analysis.

| Option | Description |
|--------|-------------|
| `--config <path>` | Config file path |
| `--app <name>` | Filter to specific app |
| `--cross` | Show cross-coverage analysis |
| `--json` | JSON output |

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
echo "experience/search/bar.js" | apptest77 affected --stdin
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

Detects when an expensive strategy is fully covered by a cheaper one. Respects `regressions` config - protected files are excluded and the check flips for them.

| Option | Default |
|--------|---------|
| `margin` | `5` (%) |

### `no-dangle-tests`

Two checks:
1. Flags coverage data files whose scope name doesn't exist in config. Dangling coverage means someone ran tests for a scope nobody is tracking.
2. Flags test files that appear in metrics but are not claimed by any scope's include patterns. A dangling test runs and produces coverage, but no scope owns the code it exercises.

### `no-stale-data`

Checks that metrics files are recent enough to trust.

| Option | Default |
|--------|---------|
| `maxAgeDays` | `7` |

### `no-unmapped`

Flags source files within known scopes that have coverage data but no scope's include pattern claims them.

## Health score

Health = coverage x richness.

- **Coverage** is the raw code coverage % across all scopes
- **Richness** comes from the rule-engine - findings reduce it because ghosts, redundancy, stale data, and dangling tests mean the coverage number is less meaningful than it looks

```
penalty  = min(30, errors * 3 + warnings * 1)
richness = 100 - penalty
health   = coverage * richness / 100
```

Grades: A (90+), B (80+), C (70+), D (60+), F (<60)

## Architecture

```
apptest77/
  cli.js                 Entry point (5 commands)
  commands/
    check.js             Run rules, compute score, format output
    run.js               Discover batches, run tests with coverage
    report.js            Coverage dashboard per app/test type
    affected.js          Classify changes, resolve scope impact
    init.js              Generate starter config
  core/
    config.js            Load + validate apptest77.config.js
    context.js           Build shared context from config + metrics
    rule-engine.js       Run rules against context, collect findings
    score.js             Health score = coverage x richness
    glob.js              Minimal glob matching (zero deps)
    discover.js          Filesystem discovery of apps/types/batches
    cross.js             Cross-coverage detection between test types
  rules/
    index.js             Rule registry
    min-coverage.js        Threshold check per scope
    no-ghost-scopes.js     Ghost detection (0% own coverage)
    no-redundant-tiers.js  Redundancy with regression protection
    no-dangle-tests.js     Dangling coverage data + unclaimed test files
    no-stale-data.js       Metrics freshness check
    no-unmapped.js         Ungoverned source files
  output/
    console.js           Terminal output with scope/type bars + insights
    json.js              Structured JSON for CI
  example/
    monorepo.config.js   Example monorepo config
    metrics/             Example coverage data per scope/strategy
```

## How it fits with playwright-batch-runner

```
playwright-batch-runner          apptest77
─────────────────────           ──────────
cli.js (E2E)            ──┐
smokeRunner.js          ──┤    metrics/
browserRunner.js        ──┼──> scope.strategy.json ──> check (health score)
integrationRunner.js    ──┤                        ──> report (dashboard)
coverageReport.js       ──┘                        ──> affected (change impact)
analyze.js (batch selection)                       ──> run (batch execution)
```

`playwright-batch-runner` runs tests and produces coverage. `apptest77` consumes those metrics and governs quality.

## Tests

```bash
pnpm test
# 88 tests, 0 dependencies
```

## License

MIT
 
