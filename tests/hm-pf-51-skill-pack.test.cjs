const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repo = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(repo, rel), 'utf8');
const skillPack = JSON.parse(read('kit/schema/skill_pack.json'));
const packMd = read('docs/product-flow/HM-PF-51-skill-pack.md');
const rows = [...packMd.matchAll(/^\| (\d+) \| `([^`]+)` \| `([^`]+)` \| (shipped|stub|designed-hold) \|$/gm)]
  .map(m => ({ step: m[1], name: m[2], file: m[3], kind: m[4] }));

test('HM-PF-51 machine index matches markdown name set', () => {
  assert.deepEqual(skillPack.sequence.map(r => r.name), rows.map(r => r.name));
  assert.deepEqual(skillPack.sequence.map(r => String(r.step)), rows.map(r => r.step));
  assert.deepEqual(skillPack.sequence.map(r => r.kind), rows.map(r => r.kind));
  for (const id of skillPack.holds_unchanged) assert.match(packMd, new RegExp(id));
  assert.match(read('docs/product-flow/PRODUCT-FLOW.md'), /HM-PF-51-skill-pack\.md/);
  assert.match(read('docs/product-flow/beat-id-bridge.md'), /HM-PF-06/);
});

test('HM-PF-51 designed-hold files stay contract-only (no scripts)', () => {
  const holds = skillPack.sequence.filter(r => r.kind !== 'shipped');
  assert.equal(holds.length, 1);
  assert.equal(holds[0].name, 'hm-voice-track');
  for (const row of holds) {
    const text = read(row.file);
    assert.match(text, new RegExp('^---\\nname: ' + row.name + '\\n', 'm'));
    assert.match(text, /DESIGNED-HOLD/);
    assert.doesNotMatch(text, /\b(require|import|function)\s*\(/);
    const dir = path.dirname(path.join(repo, row.file));
    assert.equal(fs.existsSync(path.join(dir, 'scripts')), false);
  }
});

test('HM-PF-51 shipped skills exist with frontmatter (scripts preferred over prose bulk)', () => {
  for (const row of skillPack.sequence.filter(r => r.kind === 'shipped')) {
    const text = read(row.file);
    assert.match(text, new RegExp('name: ' + row.name));
    assert.doesNotMatch(text, /HM-PF-51 contract stub/);
    const dir = path.dirname(path.join(repo, row.file));
    const scriptsDir = path.join(dir, 'scripts');
    const hasScripts = fs.existsSync(scriptsDir) && fs.readdirSync(scriptsDir).some(f => f.endsWith('.cjs'));
    const hasHelper = fs.readdirSync(dir).some(f => f.endsWith('.cjs'));
    assert.ok(hasScripts || hasHelper || Buffer.byteLength(text, 'utf8') >= 80, row.name);
  }
});

test('HM-PF-51 voice stays DESIGNED-HOLD in skill + pack rules', () => {
  const voice = skillPack.sequence.find(r => r.name === 'hm-voice-track');
  assert.equal(voice.kind, 'designed-hold');
  const text = read(voice.file);
  assert.match(text, /DESIGNED-HOLD/);
  assert.match(text, /#41|HM-PF-47|HM-PF-48/);
  assert.equal(skillPack.fight_video_rules.voice_hold, true);
  assert.doesNotMatch(text, /Status:\*\* SIGNED/);
});
