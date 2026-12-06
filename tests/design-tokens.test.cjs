'use strict';
/**
 * DESIGN.md color/typography claims that restate CSS are verified against
 * public/ui/styles.css. Prefer editing CSS; regenerate or delete DESIGN prose.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repo = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(repo, 'public/ui/styles.css'), 'utf8');
const designPath = path.join(repo, 'DESIGN.md');

const REQUIRED_VARS = {
  '--shell-bg': '#0A0E14',
  '--shell-bar': '#0E121A',
  '--shell-panel': '#121821',
  '--shell-accent': '#5EEAD4',
  '--shell-text': '#E7EEF6',
  '--shell-muted': '#8B9BB0',
  '--shell-danger': '#FFB1A8',
};

function cssVar(name) {
  const re = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:\\s*([^;]+);');
  const m = css.match(re);
  return m ? m[1].trim() : null;
}

test('composer shell CSS tokens exist (SoT for design)', () => {
  for (const [name, want] of Object.entries(REQUIRED_VARS)) {
    assert.equal(cssVar(name)?.toUpperCase(), want.toUpperCase(), name);
  }
});

test('DESIGN.md stays a pointer (or cites CSS tokens without drift)', () => {
  if (!fs.existsSync(designPath)) return;
  const design = fs.readFileSync(designPath, 'utf8');
  const mentioned = [...design.matchAll(/`--([^`]+)`:\s*`([^`]+)`/g)];
  if (mentioned.length === 0) {
    assert.match(design, /public\/ui\/styles\.css/);
    assert.ok(Buffer.byteLength(design, 'utf8') < 1200, 'pointer DESIGN.md should stay small');
    return;
  }
  for (const [, name, value] of mentioned) {
    const key = '--' + name;
    if (!(key in REQUIRED_VARS)) continue;
    assert.equal(value.toUpperCase(), REQUIRED_VARS[key].toUpperCase(), key);
    assert.equal(cssVar(key)?.toUpperCase(), value.toUpperCase(), key + ' vs css');
  }
});
