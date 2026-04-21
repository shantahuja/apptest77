/**
 * Filesystem discovery. Walks a monorepo to find the structure:
 *
 *   <root>/<app>/<testType>/<batch>/
 *
 * Each app (experience, services, perf-head, etc.) contains test type
 * directories (browser, smoke, integration, playwright), which contain
 * batch directories (groups of related tests).
 *
 * Discovery is pure filesystem - no config files needed to define batches.
 * The directory tree IS the config.
 */
import {existsSync, readdirSync, statSync, lstatSync} from 'node:fs';
import {join} from 'node:path';

const SKIP = new Set(['node_modules', 'dist', '.git', '__mocks__', 'coverage', 'target']);

/**
 * Discover the full app -> testType -> batch tree.
 *
 * @param {string} root - monorepo root
 * @param {string[]} testTypes - known test type names
 * @returns {{ apps: object, total: { apps: number, testTypes: number, batches: number } }}
 */
export function discoverAll(root, testTypes) {
  const typeSet = new Set(testTypes);
  const apps = {};
  let totalBatches = 0;
  let totalTypes = 0;

  const topLevel = listDirs(root);

  for (const appDir of topLevel) {
    if (SKIP.has(appDir)) continue;

    const appPath = join(root, appDir);
    const appTypes = {};
    let hasAnyType = false;

    for (const child of listDirs(appPath)) {
      if (typeSet.has(child)) {
        const typePath = join(appPath, child);
        const batches = discoverBatches(typePath);

        if (batches.length > 0) {
          appTypes[child] = batches;
          totalBatches += batches.length;
          totalTypes++;
          hasAnyType = true;
        }
      }
    }

    if (hasAnyType) {
      apps[appDir] = appTypes;
    }
  }

  return {
    apps,
    total: {
      apps: Object.keys(apps).length,
      testTypes: totalTypes,
      batches: totalBatches
    }
  };
}

/**
 * Discover batch directories within a test type directory.
 * A batch is a subdirectory that contains at least one test file.
 *
 * @param {string} typePath - path to the test type directory
 * @returns {Array<{name: string, path: string, files: number}>}
 */
export function discoverBatches(typePath) {
  const batches = [];

  for (const entry of listDirs(typePath)) {
    if (SKIP.has(entry)) continue;
    const batchPath = join(typePath, entry);
    const testFiles = countTestFiles(batchPath);

    if (testFiles > 0) {
      batches.push({name: entry, path: batchPath, files: testFiles});
    }
  }

  return batches.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Count test files recursively in a directory.
 */
function countTestFiles(dir) {
  let count = 0;
  try {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      // Use statSync (follows symlinks) so symlinked dirs/files are counted
      const stat = statSync(full);
      if (stat.isDirectory() && !SKIP.has(entry)) {
        count += countTestFiles(full);
      } else if (stat.isFile() && isTestFile(entry)) {
        count++;
      }
    }
  } catch { /* unreadable dir or broken symlink */ }
  return count;
}

/**
 * Check if a filename looks like a test file.
 */
function isTestFile(name) {
  return /\.(test|spec|smoke|integration)\.(js|ts|mjs|cjs|jsx|tsx)$/.test(name);
}

/**
 * List subdirectories of a path.
 */
function listDirs(dir) {
  try {
    return readdirSync(dir).filter(entry => {
      try {
        // statSync follows symlinks so symlinked directories are included
        return statSync(join(dir, entry)).isDirectory();
      } catch { return false; } // broken symlink or permission error
    });
  } catch { return []; }
}

export {isTestFile, countTestFiles};
