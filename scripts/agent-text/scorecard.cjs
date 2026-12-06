#!/usr/bin/env node
'use strict';
/**
 * Aggregate ablation probe.json files into a scorecard and apply the
 * pre-registered prune rule (median ≥ +2 required to keep larger pack).
 *
 * Usage: node scripts/agent-text/scorecard.cjs --dir work/ablation --json OUT.json
 */
const fs = require('node:fs');
const path = require('node:path');

const args = process.argv.slice(2);
const dir = args[args.indexOf('--dir') + 1] || path.join(__dirname, '../../work/ablation');
const outJson = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;

function median(nums) {
  const a = [...nums].sort((x, y) => x - y);
  if (!a.length) return null;
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

const byCond = { 'A-full': [], 'B-domain': [], 'C-minimal': [] };
const rows = [];
if (fs.existsSync(dir)) {
  for (const name of fs.readdirSync(dir)) {
    const probePath = path.join(dir, name, 'probe.json');
    if (!fs.existsSync(probePath)) continue;
    const probe = JSON.parse(fs.readFileSync(probePath, 'utf8'));
    const judgePath = path.join(dir, name, 'judge.json');
    let judge = { fx_loc: 0, demo_guard: 0 };
    if (fs.existsSync(judgePath)) judge = JSON.parse(fs.readFileSync(judgePath, 'utf8'));
    const total = (probe.scores?.fx_loc || 0) + (probe.scores?.demo_guard || 0)
      + (judge.fx_loc || 0) + (judge.demo_guard || 0);
    const cond = name.startsWith('A-full') ? 'A-full'
      : name.startsWith('B-domain') ? 'B-domain'
        : name.startsWith('C-minimal') ? 'C-minimal' : name;
    const openedPath = path.join(dir, name, 'opened-files.json');
    const opened = fs.existsSync(openedPath) ? JSON.parse(fs.readFileSync(openedPath, 'utf8')) : [];
    const row = { run: name, condition: cond, total, probe: probe.scores, judge, opened };
    rows.push(row);
    if (byCond[cond]) byCond[cond].push(total);
  }
}

const medians = {};
for (const [k, vals] of Object.entries(byCond)) medians[k] = median(vals);

const MARGIN = 2;
const decisions = [];
function preferSmaller(larger, smaller) {
  const L = medians[larger];
  const S = medians[smaller];
  if (L == null || S == null) {
    decisions.push({ compare: `${larger} vs ${smaller}`, keep: null, reason: 'incomplete replicates' });
    return;
  }
  if (L < S + MARGIN) {
    decisions.push({
      compare: `${larger} vs ${smaller}`,
      keep: smaller,
      reason: `med(${larger})=${L} < med(${smaller})+${MARGIN}=${S + MARGIN}; drop larger pack`,
    });
  } else {
    decisions.push({
      compare: `${larger} vs ${smaller}`,
      keep: larger,
      reason: `med(${larger})=${L} beats med(${smaller})=${S} by ≥${MARGIN}`,
    });
  }
}
preferSmaller('A-full', 'B-domain');
preferSmaller('B-domain', 'C-minimal');

let winner = 'C-minimal';
if (decisions[1]?.keep === 'B-domain') winner = 'B-domain';
if (decisions[0]?.keep === 'A-full') winner = 'A-full';

const openedUnion = {};
for (const row of rows) {
  if (row.condition !== winner) continue;
  for (const f of row.opened || []) {
    openedUnion[f] = (openedUnion[f] || 0) + 1;
  }
}

const scorecard = {
  margin: MARGIN,
  medians,
  decisions,
  winner,
  rows,
  winner_opened_files: openedUnion,
  prune_rule: 'docs/agent-text-audit/PREREGISTERED_PRUNE_RULE.md',
};

if (outJson) {
  fs.mkdirSync(path.dirname(path.resolve(outJson)), { recursive: true });
  fs.writeFileSync(outJson, JSON.stringify(scorecard, null, 2) + '\n');
}
console.log(JSON.stringify(scorecard, null, 2));
