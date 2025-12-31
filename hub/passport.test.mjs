import assert from 'node:assert/strict';
import { test } from 'node:test';
import { latestJson, passportJson, passportMarkdown, passportPage, passports } from './passport.mjs';
import { factsFor, liveRepository } from './family.mjs';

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

test('channels of the same repository_id merge across an org transfer without failing', () => {
  const older = member('example/install');
  older.type = 'install';
  older.items[0].type = 'install';
  older.items[0].view = 'install';
  older.items[0].repository = 'oldorg/starter';
  older.items[0].tag = 'v1.0.0';
  older.items[0].record.repository_id = 42;
  const newer_ = member('example/tap');
  newer_.items[0].repository = 'neworg/starter';
  newer_.items[0].tag = 'v1.1.0';
  newer_.items[0].record.repository_id = 42;
  const warnings = [];
  const facts = {
    repositories: { 'oldorg/starter': { issues: false, discussions: false } },
    by_id: { '42': { repository: 'neworg/starter', issues: true, discussions: true } },
  };
  const list = passports([older, newer_], facts, [], warnings);
  assert.equal(list.length, 1);
  assert.equal(list[0].repository, 'neworg/starter');
  assert.equal(list[0].repository_id, 42);
  assert.equal(list[0].name, 'starter');
  assert.equal(list[0].channels.length, 2);
  assert.ok(list[0].doors.some((door) => door.id === 'talk' && door.href === 'https://github.com/neworg/starter/discussions'));
  assert.match(warnings.join('\n'), /repository name differs between example\/tap\/catalog\/starter\/index\.json \(neworg\/starter\) and example\/install\/catalog\/starter\/index\.json \(oldorg\/starter\)/);
  // two distinct repository_ids sharing a basename still refuse
  const other = member('example/vanity');
  other.items[0].repository = 'thirdorg/starter';
  other.items[0].record.repository_id = 99;
  assert.throws(() => passports([newer_, other]), /two products share the name starter/);
});

test('factsFor isolates negative repository_id lookups and rejects explicit ID conflicts', () => {
  // (a) by_id present: miss for ID 1 must NEVER fall back to repositories["a/b"] owned by ID 2
  const withById = {
    repositories: { 'a/b': { issues: true, funding: true, private_reports: true } },
    by_id: { '2': { repository: 'a/b', issues: true, funding: true, private_reports: true } },
  };
  assert.deepEqual(factsFor(withById, 'a/b', 1), {});
  assert.deepEqual(factsFor(withById, 'a/b', 2), withById.by_id['2']);
  assert.deepEqual(factsFor(withById, 'old/b', 2), withById.by_id['2']);
  // no repositoryId still works via repositories[slug]
  assert.deepEqual(factsFor(withById, 'a/b'), withById.repositories['a/b']);

  // (b) legacy format without by_id: explicit entry.id mismatch is rejected
  const legacyConflict = { repositories: { 'a/b': { id: 2, funding: true, discussions: true } } };
  assert.deepEqual(factsFor(legacyConflict, 'a/b', 1), {});
  assert.deepEqual(factsFor(legacyConflict, 'a/b', 2), legacyConflict.repositories['a/b']);
  assert.deepEqual(factsFor(legacyConflict, 'a/b'), legacyConflict.repositories['a/b']);

  // legacy format without by_id and without id remains compatible
  const legacyNoId = { repositories: { 'a/b': { funding: true } } };
  assert.deepEqual(factsFor(legacyNoId, 'a/b', 1), { funding: true });

  // liveRepository resolves verified canonical slug and suppresses reused-slug hijacks
  assert.equal(liveRepository(withById, 'old/b', 2), 'a/b');
  assert.equal(liveRepository(withById, 'a/b', 1), null);
  assert.equal(liveRepository(legacyConflict, 'a/b', 1), null);
  assert.equal(liveRepository(legacyNoId, 'a/b', 1), 'a/b');
});

test('passport live GitHub links use verified by_id repository and suppress hijacked slugs', () => {
  const ctx = {
    palette: [], line: [], footLinks: () => '', channelHref: (channel) => channel.page,
    asOf: { doors: '2026-12-10' }, site: 'https://hugs.example.org',
  };
  const makeChannel = (showcase, repo, tag, id) => ({
    repository: showcase, type: 'brew', host: 'brew.example.org', site: 'https://brew.example.org',
    items: [{
      kind: 'cli', repository: repo, site: 'https://tool.example.org', tag,
      release: `https://github.com/${repo}/releases/tag/${tag}`,
      record: { sha, repository_id: id }, title: 'Tool', about: 'A tool.', emoji: '🔧',
      name: 'tool', file: 'catalog/tool/index.json', type: 'brew', view: 'brew', path: 'catalog/tool/',
      facts: [], commands: [], history: [{ tag, links: { release: `https://github.com/${repo}/releases/tag/${tag}` } }],
      plan: { pick: 'one', ways: [{ id: 'brew', with: 'brew', install: 'brew install example/tap/tool' }], exact: [] },
    }],
  });

  // (a) single frozen card old/tool + verified by_id[1].repository = new/tool
  const verifiedFacts = {
    repositories: { 'new/tool': { issues: true, discussions: true, private_reports: true, funding: true } },
    by_id: { '1': { repository: 'new/tool', issues: true, discussions: true, private_reports: true, funding: true } },
  };
  const [frozen] = passports([makeChannel('example/tap', 'old/tool', 'v1.0.0', 1)], verifiedFacts);
  const frozenHtml = passportPage(frozen, ctx);
  const frozenMd = passportMarkdown(frozen);
  const frozenJson = passportJson(frozen);
  for (const href of [
    'https://github.com/new/tool/releases.atom',
    'https://github.com/new/tool/discussions',
    'https://github.com/new/tool/issues/new/choose',
    'https://github.com/new/tool/security/advisories/new',
    'https://github.com/new/tool?sponsor=1',
    'https://github.com/new/tool',
  ]) {
    assert.ok(frozenHtml.includes(`href="${href}"`), `frozen html missing ${href}`);
    assert.ok(frozenMd.includes(href), `frozen md missing ${href}`);
    assert.ok(frozenJson.doors.some((door) => door.href === href), `frozen json missing ${href}`);
  }
  assert.ok(!frozenHtml.includes('https://github.com/old/tool'), 'frozen html must not link to old/tool');
  assert.equal(frozenJson.latest.notes, 'https://github.com/old/tool/releases/tag/v1.0.0', 'historical release URL stays as recorded');

  // (b) equal tags where old/tool card wins leader tie-break + verified by_id[1].repository = new/tool
  const oldLead = makeChannel('example/tap', 'old/tool', 'v1.0.0', 1);
  const newPeer = makeChannel('example/second', 'new/tool', 'v1.0.0', 1);
  const [tied] = passports([oldLead, newPeer], verifiedFacts);
  const tiedHtml = passportPage(tied, ctx);
  assert.ok(tiedHtml.includes('href="https://github.com/new/tool"'));
  assert.ok(tiedHtml.includes('href="https://github.com/new/tool/issues/new/choose"'));
  assert.ok(tiedHtml.includes('href="https://github.com/new/tool/discussions"'));
  assert.ok(tiedHtml.includes('href="https://github.com/new/tool/security/advisories/new"'));
  assert.ok(!tiedHtml.includes('href="https://github.com/old/tool'), 'equal-tag tie must not link live doors to old/tool');

  // (c) reused slug old/tool owned by foreign ID 2 in by_id & repositories, while ID 1 lookup failed (absent from by_id)
  const hijackedFacts = {
    repositories: { 'old/tool': { issues: true, discussions: true, private_reports: true, funding: true } },
    by_id: { '2': { repository: 'old/tool', issues: true, discussions: true, private_reports: true, funding: true } },
  };
  const [hijacked] = passports([makeChannel('example/tap', 'old/tool', 'v1.0.0', 1)], hijackedFacts);
  const hijackedHtml = passportPage(hijacked, ctx);
  const hijackedMd = passportMarkdown(hijacked);
  const hijackedJson = passportJson(hijacked);
  assert.deepEqual(hijackedJson.doors, [{ id: 'learn', href: 'https://tool.example.org' }]);
  assert.ok(!hijackedHtml.includes('https://github.com/old/tool'), 'hijacked html must not render any live link to old/tool');
  assert.ok(!hijackedMd.includes('https://github.com/old/tool'), 'hijacked md must not render any live link to old/tool');
  assert.equal(hijackedJson.latest.notes, 'https://github.com/old/tool/releases/tag/v1.0.0', 'historical release URL stays as recorded');
});
