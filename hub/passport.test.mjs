import assert from 'node:assert/strict';
import { test } from 'node:test';
import { latestJson, passportJson, passports } from './passport.mjs';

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

test('each changelog supplies one channel and delivery facts stay independent', () => {
  const first = member();
  const release = (name, tag, key = tag) => ({
    kind: tag ? 'release' : 'milestone', showcase: `example/${name}`, catalog: `${name}.example.org`,
    repository_id: 42, tag, published_at: '2026-12-20T10:00:00Z', file: `history/starter/${key}.json`,
    url: `https://${name}.example.org/catalog/starter/${key}/`, story: `https://${name}.example.org/catalog/starter/`,
  });
  const original = passports([first])[0];
  const announcements = [release('news', null, 'milestone'), release('news', 'v0.0.0'), release('news', 'v2.1.0'),
    release('news', 'v2.0.9'), release('journal', null, 'revival'), { ...release('unrelated', 'v3.0.0'), repository_id: 88 }];
  const [product] = passports([first], {}, announcements);
  const doc = passportJson(product);
  assert.deepEqual(doc.channels.slice(1).map(({ id, version, page }) => [id, version, page]), [
    ['changelog:example/news', 'v2.1.0', 'https://news.example.org/catalog/starter/v2.1.0/'],
    ['changelog:example/journal', null, 'https://journal.example.org/catalog/starter/revival/'],
  ]);
  for (const channel of doc.channels.slice(1)) {
    assert.equal(JSON.stringify(channel).includes('"plan"'), false);
    assert.equal(JSON.stringify(channel).includes('"behind"'), false);
  }
  assert.deepEqual(latestJson(product), latestJson(original));
  assert.deepEqual(product.versions, original.versions);
  assert.equal(product.drift, original.drift);
  assert.equal(doc.announced.version, 'v2.1.0');
  assert.equal(doc.announced.delivered, false);
  const [initial] = passports([first], {}, announcements.slice(0, 2));
  assert.equal(initial.channels[1].id, 'changelog');
  assert.equal(initial.channels[1].version, 'v0.0.0', 'a zero release still takes priority over a milestone');
});
