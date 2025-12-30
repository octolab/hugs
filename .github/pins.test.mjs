import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { pinsOf } from '../skills/hugs-it/scripts/survey.mjs';

const workflows = ['pages.yml', 'cd.yml', 'cd.hub.yml'];
const pins = workflows.flatMap((file) =>
  pinsOf(file, readFileSync(new URL('./workflows/' + file, import.meta.url), 'utf8'))
);

// Pages checks the skill. CD checks both publishers, then Hubs links and publishes with each.
for (const [repository, expected] of [
  ['octomation/skills-action', ['pages.yml', 'cd.yml', 'cd.hub.yml', 'cd.hub.yml']],
  ['octomation/changelog-action', ['cd.yml', 'cd.hub.yml', 'cd.hub.yml']],
]) {
  test(repository + ' uses one release across checks, links and publication', () => {
    const uses = pins.filter((pin) => pin.form === 'uses' && pin.repository === repository);
    assert.deepEqual(uses.map((pin) => pin.file), expected);
    for (const { file, line, sha, tag } of uses) {
      const where = file + ':' + line;
      assert.match(sha ?? '', /^[0-9a-f]{40}$/, where);
      assert.match(tag ?? '', /^v\d+\.\d+\.\d+$/, where);
      assert.equal(sha, uses[0].sha, where);
      assert.equal(tag, uses[0].tag, where);
    }
  });
}
