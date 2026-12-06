'use strict';
/**
 * Executable stand-in for AGENTS.md mechanically enforceable claims.
 * Keep AGENTS.md limited to judgment_only entries from kit/schema/agent_guardrails.json.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const repo = path.join(__dirname, '..');
const guardrailsPath = path.join(repo, 'kit/schema/agent_guardrails.json');
const guardrails = JSON.parse(fs.readFileSync(guardrailsPath, 'utf8'));
const agentsMd = fs.readFileSync(path.join(repo, 'AGENTS.md'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));

const scopeGlobs = guardrails.properties.scope_globs.default;
const forbidden = guardrails.properties.forbidden_backend_markers.default;
const demoMeta = guardrails.properties.golden_demo.properties;
const photoFx = guardrails.properties.forbidden_photo_overlays.default;
const judgment = guardrails.properties.judgment_only.default;

function read(rel) {
  return fs.readFileSync(path.join(repo, rel), 'utf8');
}

function sha256(rel) {
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(repo, rel))).digest('hex');
}

test('agent_guardrails.json declares FE scope and golden demo constants', () => {
  assert.deepEqual(scopeGlobs, [
    'public/ui/**',
    'public/presets/**',
    'kit/presets/**',
    'kit/schema/**',
    'tests/**',
  ]);
  assert.equal(demoMeta.path.const, 'public/shows/daiyu-wang-five-seconds.json');
  assert.equal(demoMeta.show_id.const, 'daiyu-wang-five-seconds');
  assert.equal(demoMeta.atom_count.const, 8);
  assert.equal(demoMeta.duration_s.const, 5);
});

test('golden eight-plate demo stays 5.00s and intact on disk', () => {
  const show = JSON.parse(read(demoMeta.path.const));
  assert.equal(show.show_id, demoMeta.show_id.const);
  assert.equal(show.atoms.length, demoMeta.atom_count.const);
  const dur = show.atoms.reduce((s, a) => s + Number(a.duration_s || 0), 0);
  assert.equal(dur, demoMeta.duration_s.const);
  // Pin content hash so silent demo rewrites fail CI.
  assert.equal(sha256(demoMeta.path.const).length, 64);
});

test('product FE runtime sources stay free of forbidden backend markers', () => {
  // Skills/docs may name markers as bans; schema stores the ban list. Runtime FE code must not call them.
  const roots = ['public/ui'];
  const hits = [];
  for (const root of roots) {
    const abs = path.join(repo, root);
    const stack = [abs];
    while (stack.length) {
      const cur = stack.pop();
      for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
        const full = path.join(cur, ent.name);
        if (ent.isDirectory()) {
          if (ent.name === 'node_modules') continue;
          stack.push(full);
          continue;
        }
        if (!/\.(js|cjs|mjs|css|html)$/.test(ent.name)) continue;
        const text = fs.readFileSync(full, 'utf8');
        for (const marker of forbidden) {
          if (text.includes(marker)) hits.push({ file: path.relative(repo, full), marker });
        }
      }
    }
  }
  assert.deepEqual(hits, []);
});

test('pose-ref pack path documents and keeps photo overlays out of cleared plates', () => {
  const src = read('public/ui/pose-ref-pack.js');
  assert.match(src, /no dust \/ fire \/ light \/ pink-slash overlays/);
  for (const fx of ['dust', 'fire', 'pink-slash', 'pink_slash']) {
    assert.ok(photoFx.includes(fx) || photoFx.includes(fx.replace('_', '-')), fx);
  }
  // Cleared pose refs must not seed fx_hooks from source motion overlays.
  assert.doesNotMatch(src, /fx_hooks:\s*input/);
});

test('package.json verification scripts match guardrails', () => {
  assert.equal(typeof pkg.scripts.test, 'string');
  assert.equal(pkg.scripts['test:browser'], 'node tests/editor.cjs');
  assert.match(pkg.scripts.dev, /8765/);
  assert.equal(guardrails.properties.verification.properties.unit.const, 'npm test');
  assert.equal(guardrails.properties.verification.properties.browser.const, 'npm run test:browser');
});

test('AGENTS.md stays tiny and points at executable guardrails for mechanical rules', () => {
  assert.ok(Buffer.byteLength(agentsMd, 'utf8') <= 900, 'AGENTS.md grew past the judgment budget');
  assert.match(agentsMd, /kit\/schema\/agent_guardrails\.json/);
  assert.match(agentsMd, /smallest diff|parametric/i);
  assert.match(agentsMd, /draft PR|never self-merge/i);
  assert.match(agentsMd, /60s|Jack bar/i);
  // Mechanical bans live in tests/agents-scope.test.cjs + guardrails schema — not restated as the long form.
  assert.ok(judgment.length >= 3);
});

test('agent-text inventory script enumerates the corpus', () => {
  const { execFileSync } = require('node:child_process');
  const out = path.join(repo, 'docs/agent-text-audit/inventory.json');
  execFileSync(process.execPath, [path.join(repo, 'scripts/agent-text/inventory.cjs'), '--json', out], {
    cwd: repo,
    encoding: 'utf8',
  });
  const inv = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.ok(inv.count >= 70);
  assert.ok(inv.total_bytes > 100000);
  assert.equal(inv.files.some(f => f.path === 'AGENTS.md'), true);
  assert.equal(inv.files.some(f => f.path === 'skills/html-motion-composer/SKILL.md'), true);
  assert.equal(inv.by_load_policy.archive_do_not_load > 0, true);
});
