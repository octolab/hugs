import assert from 'node:assert/strict';
import { test } from 'node:test';
import { passports } from './passport.mjs';

const repository = 'other/starter';
const site = 'https://example.org/tools/start?from=home';
const sha = 'a'.repeat(40);
const guides = { human: 'https://example.org/tools/start/docs/', agent: 'https://example.org/tools/start/agents/' };
const item = () => ({
  kind: 'template', repository, site, tag: 'v1.0.0', record: { sha, repository_id: 42 },
  family: 'lab', series: 'tools', name: 'starter', file: 'catalog/starter/index.json', type: 'brew', view: 'brew', path: 'catalog/starter/',
  facts: [], commands: [], history: [], plan: { pick: 'one', ways: [], exact: [] },
});
const member = (repository = 'example/tap') => ({ repository, type: 'brew', items: [item()] });

test('one leading card supplies the entire project and a tie names both sources', () => {
  const one = member();
  const two = member('example/second');
  const warnings = [];
  const read = () => passports([one, two], {}, [], warnings)[0];
  Object.assign(two.items[0], { guides, series: 'other', family: 'other' });
  const lead = read();
  assert.equal(lead.series, 'tools');
  assert.equal(lead.channels[1].plan.primary.guide, 'https://github.com/' + repository);
  assert.match(warnings[0], /example\/tap.*example\/second/);
  two.items[0].description = 'Optional words';
  assert.equal(read().series, 'other');
  one.items[0].tag = 'v1.1.0';
  delete one.items[0].series;
  assert.equal(read().series, undefined);
  assert.ok(!Object.hasOwn(read().channels[1].plan.primary, 'agents'));
  two.items[0].record.repository_id = 43;
  assert.throws(read, /conflicting repository ids/);
});
