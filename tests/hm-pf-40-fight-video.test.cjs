const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repo = path.join(__dirname, '..');
const skillDir = path.join(repo, 'skills/html-motion-fight-video');
const skillPath = path.join(skillDir, 'SKILL.md');
const skillPack = JSON.parse(fs.readFileSync(path.join(repo, 'kit/schema/skill_pack.json'), 'utf8'));

test('HM-PF-40 fight-video skill is a sequencer shell over the skill pack', () => {
  const text = fs.readFileSync(skillPath, 'utf8');
  assert.match(text, /^---\nname: html-motion-fight-video\ndescription: .+\n---\n/);
  assert.equal(fs.existsSync(path.join(skillDir, 'agents/openai.yaml')), false);
  assert.equal(skillPack.fight_video_rules.no_openai_yaml, true);
  assert.equal(skillPack.fight_video_rules.never_manufacture_go, true);
  assert.equal(skillPack.fight_video_rules.voice_hold, true);

  // Sequence SoT is kit/schema/skill_pack.json (not duplicated prose requirements).
  const names = skillPack.sequence.map(r => r.name);
  assert.ok(names.includes('hm-character-lock'));
  assert.ok(names.includes('html-motion-composer') === false); // composer is helper, listed in composer_scripts
  assert.ok(names.includes('hm-compose-fx-impact'));
  assert.ok(names.includes('hm-voice-track'));

  for (const script of skillPack.composer_scripts) {
    assert.equal(fs.existsSync(path.join(repo, script)), true, script);
  }

  // If the skill body is more than a stub, keep a few irreducible gate phrases.
  if (Buffer.byteLength(text, 'utf8') > 900) {
    assert.match(text, /Never manufacture a GO file|never_manufacture_go/i);
    assert.match(text, /Voice stays HOLD|DESIGNED-HOLD|voice_hold/i);
    assert.match(text, /issue #41/);
  }
});
