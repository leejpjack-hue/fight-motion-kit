#!/usr/bin/env node
'use strict';
/**
 * Inventory agent-facing prose (AGENTS.md, skills, architecture/spec markdown).
 * Usage: node scripts/agent-text/inventory.cjs [--json PATH]
 */
const fs = require('node:fs');
const path = require('node:path');

const repo = path.resolve(__dirname, '../..');
const outArg = process.argv.indexOf('--json');
const outPath = outArg >= 0 ? path.resolve(process.argv[outArg + 1])
  : path.join(repo, 'docs/agent-text-audit/inventory.json');

function walk(dir, acc = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'work') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

function classifyKind(rel) {
  if (rel === 'AGENTS.md') return 'root_instruction';
  if (rel.startsWith('skills/') && rel.endsWith('/SKILL.md')) return 'skill';
  if (rel.startsWith('skills/') && rel.endsWith('.md')) return 'skill_reference';
  if (rel.startsWith('.cursor/rules/') || rel.endsWith('.mdc') || rel === '.cursorrules') return 'cursor_rule';
  if (rel === 'DESIGN.md') return 'architecture_spec';
  // Ablation packs + audit notes are meta, not product agent context.
  if (rel.startsWith('docs/agent-text-audit/')) return 'audit_meta';
  if (rel.startsWith('docs/') && rel.endsWith('.md')) return 'architecture_spec';
  if (rel.startsWith('ops/') && rel.endsWith('.md')) return 'ops_agent_doc';
  if (rel.startsWith('kit/qa/') || rel.startsWith('kit/feedback/')) return 'historical_qa';
  return null;
}

function defaultLoadPolicy(kind, rel) {
  if (kind === 'root_instruction') return 'always';
  if (kind === 'skill' || kind === 'skill_reference') return 'on_demand';
  if (kind === 'historical_qa' || kind === 'audit_meta') return 'archive_do_not_load';
  if (rel.startsWith('docs/proof/')) return 'archive_do_not_load';
  if (/-\d{4}-\d{2}-\d{2}\.md$/.test(rel)) return 'archive_do_not_load';
  if (rel.startsWith('docs/product-flow/')) return 'on_demand_spec';
  if (kind === 'ops_agent_doc') return 'on_demand_ops';
  if (kind === 'architecture_spec') return 'on_demand_spec';
  return 'unknown';
}

const files = [];
for (const full of walk(repo)) {
  const rel = path.relative(repo, full).split(path.sep).join('/');
  const kind = classifyKind(rel);
  if (!kind) continue;
  // skip non-prose under kit/qa proofs except md
  if (kind === 'historical_qa' && !rel.endsWith('.md')) continue;
  const st = fs.statSync(full);
  files.push({
    path: rel,
    bytes: st.size,
    kind,
    load_policy: defaultLoadPolicy(kind, rel),
  });
}
files.sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path));

const summary = {
  generated_at: new Date().toISOString(),
  count: files.length,
  total_bytes: files.reduce((s, f) => s + f.bytes, 0),
  by_kind: {},
  by_load_policy: {},
  files,
};
for (const f of files) {
  summary.by_kind[f.kind] = (summary.by_kind[f.kind] || 0) + 1;
  summary.by_load_policy[f.load_policy] = (summary.by_load_policy[f.load_policy] || 0) + 1;
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(summary, null, 2) + '\n');
process.stdout.write(JSON.stringify({
  count: summary.count,
  total_bytes: summary.total_bytes,
  by_kind: summary.by_kind,
  by_load_policy: summary.by_load_policy,
  out: path.relative(repo, outPath),
}, null, 2) + '\n');
