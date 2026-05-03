/**
 * Minimal glob matching. Supports:
 *   *     - match any characters except /
 *   **    - match any characters including /
 *   ?     - match single character except /
 *   {a,b} - match a or b
 *
 * Zero dependencies. Intentionally simple.
 */

/**
 * Test whether a file path matches a glob pattern.
 *
 * @param {string} pattern - glob pattern
 * @param {string} path - file path to test
 * @returns {boolean}
 */
const MAX_PATTERN_LENGTH = 500;
const regexCache = new Map();

export function simpleMatch(pattern, path) {
  if (pattern.length > MAX_PATTERN_LENGTH) {
    throw new Error(`Glob pattern exceeds max length (${MAX_PATTERN_LENGTH}): ${pattern.slice(0, 50)}...`);
  }
  let regex = regexCache.get(pattern);
  if (!regex) {
    regex = patternToRegex(pattern);
    regexCache.set(pattern, regex);
  }
  return regex.test(path);
}

/**
 * Convert a glob pattern to a RegExp.
 */
function patternToRegex(pattern) {
  // Handle brace expansion first: {a,b} -> (a|b)
  let expanded = pattern.replace(/\{([^}]+)\}/g, (_, inner) => {
    return '(' + inner.split(',').map(s => escapeForRegex(s.trim())).join('|') + ')';
  });

  // Now handle glob characters (skip already-expanded braces)
  let regex = '';
  let i = 0;
  while (i < expanded.length) {
    const ch = expanded[i];
    const next = expanded[i + 1];

    if (ch === '*' && next === '*') {
      // ** matches everything including /
      regex += '.*';
      i += 2;
      // Skip trailing /
      if (expanded[i] === '/') i++;
    } else if (ch === '*') {
      // * matches everything except /
      regex += '[^/]*';
      i++;
    } else if (ch === '?') {
      regex += '[^/]';
      i++;
    } else if (ch === '(' || ch === ')' || ch === '|') {
      // Already processed from brace expansion
      regex += ch;
      i++;
    } else if ('.+^$[]\\'.includes(ch)) {
      // Note: { and } are intentionally excluded — they are consumed by brace
      // expansion above and never reach this point as literal characters.
      regex += '\\' + ch;
      i++;
    } else {
      regex += ch;
      i++;
    }
  }

  return new RegExp('^' + regex + '$');
}

/**
 * Escape special regex characters in a string.
 */
function escapeForRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export {patternToRegex};
