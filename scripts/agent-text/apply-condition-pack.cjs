#!/usr/bin/env node
'use strict';
/**
 * Overlay an ablation text pack onto the working tree.
 * Differs ONLY agent-facing markdown (AGENTS.md + skills/<name>/SKILL.md).
 *
 * Usage: node scripts/agent-text/apply-condition-pack.cjs A-full|B-domain|C-minimal
 */
const fs = require('node:fs');
const path = require('node:path');

const repo = path.resolve(__dirname, '../..');
const name = process.argv[2];
if (!name) {
  console.error('Usage: apply-condition-pack.cjs A-full|B-domain|C-minimal');
  process.exit(2);
}
const pack = path.join(repo, 'docs/agent-text-audit/conditions', name);
if (!fs.existsSync(pack)) {
  console.error('missing pack', pack);
  process.exit(2);
}

function copyFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

copyFile(path.join(pack, 'AGENTS.md'), path.join(repo, 'AGENTS.md'));
const skillsRoot = path.join(pack, 'skills');
for (const ent of fs.readdirSync(skillsRoot, { withFileTypes: true })) {
  if (!ent.isDirectory()) continue;
  const src = path.join(skillsRoot, ent.name, 'SKILL.md');
  if (!fs.existsSync(src)) continue;
  copyFile(src, path.join(repo, 'skills', ent.name, 'SKILL.md'));
}

const meta = {
  condition: name,
  applied_at: new Date().toISOString(),
  agents_bytes: fs.statSync(path.join(repo, 'AGENTS.md')).size,
  skill_bytes: fs.readdirSync(path.join(repo, 'skills'))
    .filter(d => fs.existsSync(path.join(repo, 'skills', d, 'SKILL.md')))
    .reduce((s, d) => s + fs.statSync(path.join(repo, 'skills', d, 'SKILL.md')).size, 0),
};
fs.mkdirSync(path.join(repo, 'docs/agent-text-audit'), { recursive: true });
fs.writeFileSync(
  path.join(repo, 'docs/agent-text-audit/last-applied-condition.json'),
  JSON.stringify(meta, null, 2) + '\n'
);
console.log(JSON.stringify(meta, null, 2));
