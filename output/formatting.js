/**
 * Shared formatting utilities for console output.
 *
 * Extracted from console.js and report.js to eliminate duplication
 * of coverageBar and pctColor across output formatters.
 */

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';

/**
 * Build a coverage bar for a percentage value.
 *
 * @param {number} pct - coverage percentage (0-100)
 * @param {number} [width=16] - bar width in characters
 * @returns {string} ANSI-colored bar string
 */
export function coverageBar(pct, width = 16) {
  const filled = Math.round((pct / 100) * width);
  const empty = width - filled;
  const color = pct >= 80 ? GREEN : pct >= 50 ? YELLOW : RED;
  return `${color}${'█'.repeat(filled)}${DIM}${'░'.repeat(empty)}${RESET}`;
}

/**
 * Get the ANSI color escape code for a percentage value.
 *
 * @param {number} pct - coverage percentage (0-100)
 * @returns {string} ANSI color escape code
 */
export function pctColor(pct) {
  if (pct >= 80) return GREEN;
  if (pct >= 50) return YELLOW;
  return RED;
}

export {RESET, BOLD, DIM, RED, GREEN, YELLOW, CYAN};
