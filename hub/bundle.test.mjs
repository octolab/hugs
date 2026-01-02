// Run with: node --test 'hub/*.test.mjs'
//
// The bundles of a showcase of skills: testdata/bundles is a showcase with a real plugin of the OctoLab skills
// showcase, reminders, with two skills; the tests add tools of their own and declare bundles of both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { apply, bundle, digestOf, fieldOf, filesOf, firstSentence, renamed } from './bundle.mjs';
import { vetter, CheckError } from './showcase.mjs';
import { BUILDER, VERSION } from './release.mjs';
import { main } from './hugs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(here, 'testdata', 'bundles');
const EXAMPLE = join(here, '..', 'schema', 'examples', 'example', 'skills');
const scratch = mkdtempSync(join(tmpdir(), 'hugs-bundle-'));
test.after(() => rmSync(scratch, { recursive: true, force: true }));
const vet = await vetter();

const read = (root, rel) => readFileSync(join(root, rel), 'utf8');
const json = (root, rel) => JSON.parse(read(root, rel));
const put = (root, rel, text) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); };
const format = (value) => `${JSON.stringify(value, null, 2)}\n`;
// A copy of the fixture to change, in a folder of its own.
const showcase = () => { const root = mkdtempSync(join(scratch, 'showcase-')); cpSync(FIXTURE, root, { recursive: true }); return root; };
// Declares the bundles of a showcase.
const declare = (root, bundles) => { const config = json(root, 'hugs.json'); if (bundles) config.bundles = bundles; else delete config.bundles; put(root, 'hugs.json', format(config)); };
// A tool as publish of skills-action writes it: its skills, its provenance with their digests, its entry appended.
function tool(root, name, skills) {
  const [primary] = Object.keys(skills);
  const record = { schema: 1, tool: name, version: '1.0.0', source: { repository: `acme/${name}`, tag: 'v1.0.0', commit: 'a'.repeat(40), path: `skills/${primary}` } };
  rmSync(join(root, 'plugins', name, 'skills'), { recursive: true, force: true });
  const digests = {};
  for (const [skill, files] of Object.entries(skills)) {
    for (const [rel, text] of Object.entries(files)) put(root, `plugins/${name}/skills/${skill}/${rel}`, text);
    digests[skill] = digestOf(filesOf(join(root, 'plugins', name, 'skills', skill), skill));
  }
  record.digest = { algorithm: 'octolab-skill-sha256-v1', value: digests[primary] };
  if (primary !== name || Object.keys(skills).length > 1) record.skills = Object.fromEntries(Object.entries(digests).map(([skill, digest]) => [skill, { path: `skills/${skill}`, digest }]));
  record.publisher = 'octomation/skills-action@v0.4.1';
  put(root, `plugins/${name}/provenance.json`, format(record));
  put(root, `plugins/${name}/.claude-plugin/plugin.json`, format({ name, version: '1.0.0', description: `The tool ${name}.` }));
  const market = json(root, '.claude-plugin/marketplace.json');
  const entry = { name, description: `The tool ${name}.`, source: `./plugins/${name}` };
  const at = market.plugins.findIndex((p) => p.name === name);
  if (at >= 0) market.plugins[at] = entry; else market.plugins.push(entry);
  put(root, '.claude-plugin/marketplace.json', format(market));
}
const skillMd = (name, description, body = 'Do the thing.\n') => `---\nname: ${name}\ndescription: ${description}\nmetadata:\n  version: "1.0.0"\n---\n\n# ${name}\n\n${body}`;
// The files of a folder, path → text, for comparing two trees.
const tree = (dir) => new Map([...filesOf(dir, dir)].map(([rel, bytes]) => [rel, bytes.toString('utf8')]));
const run = (root, mode = 'write', options = {}) => bundle({ root, repository: 'octolab/skills', mode, vet, ...options });

// A showcase with reminders and a tool pilot of one skill, and the bundle crew of three skills, one renamed.
async function crew() {
  const root = showcase();
  tool(root, 'pilot', { pilot: { 'SKILL.md': skillMd('pilot', 'Walks a release from tag to announcement. It knows the steps.'), 'references/steps.md': '# Steps\n' } });
  declare(root, { crew: { description: 'The skills of the crew: reminders and releases.', skills: { reminders: 'reminders:reminders', transfer: 'reminders:sync', walk: 'pilot:pilot' } } });
  return root;
}

test('the digest of a skill is the one its provenance records, of one skill and of several', () => {
  const plugin = join(FIXTURE, 'plugins', 'reminders');
  const provenance = json(plugin, 'provenance.json');
  assert.equal(provenance.digest.algorithm, 'octolab-skill-sha256-v1');
  assert.equal(digestOf(filesOf(join(plugin, 'skills', 'reminders'), 'reminders')), provenance.digest.value);
  for (const [name, { digest }] of Object.entries(provenance.skills)) assert.equal(digestOf(filesOf(join(plugin, 'skills', name), name)), digest, name);
});

test('the version of Hugs is the version of its skill and of its newest release note', () => {
  assert.match(VERSION, /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/);
  assert.equal(BUILDER, `octolab/hugs@v${VERSION}`);
  const skill = read(join(here, '..', 'skills', 'hugs-it'), 'SKILL.md');
  assert.match(skill, new RegExp(`^  version: "${VERSION.replaceAll('.', '\\.')}"$`, 'm'));
  assert.ok(existsSync(join(here, '..', 'docs', 'content', 'changelog', `v${VERSION}.md`)), `docs/content/changelog/v${VERSION}.md`);
});

test('the name of a skill is replaced in every form publish accepts, and nothing else', () => {
  const forms = {
    plain: ['---\nname: sync\ndescription: Moves things.\n---\nbody name: sync\n', '---\nname: "transfer"\ndescription: Moves things.\n---\nbody name: sync\n'],
    double: ['---\ndescription: Moves things.\nname: "sync"\n---\n', '---\ndescription: Moves things.\nname: "transfer"\n---\n'],
    single: ["---\nname: 'sync'   \nlicense: MIT\n---\n", '---\nname: "transfer"   \nlicense: MIT\n---\n'],
    'plain with a space after it': ['---\nname: sync \t\n---\n', '---\nname: "transfer" \t\n---\n'],
    'a block indented by a tab': ['---\nname: >-\n\t sync\n---\n', '---\nname: "transfer"\n---\n'],
    // white space before and after the value, tabs among it, as publish trims it: it stays, only the value changes
    'plain between tabs': ['---\nname: \tsync\t \n---\n', '---\nname: \t"transfer"\t \n---\n'],
    'double between tabs': ['---\nname: \t"sync" \t\n---\n', '---\nname: \t"transfer" \t\n---\n'],
    'single between tabs': ["---\nname:  \t 'sync'\t\n---\n", '---\nname:  \t "transfer"\t\n---\n'],
    'white space of Unicode around it': ['---\nname: \u3000sync\u00a0\n---\n', '---\nname: \u3000"transfer"\u00a0\n---\n'],
    folded: ['---\nname: >-\n  sync\n\ndescription: >-\n  Moves\n  things.\n---\n', '---\nname: "transfer"\n\ndescription: >-\n  Moves\n  things.\n---\n'],
    'folded with a line end': ['---\nname: >\n  sync\nlicense: MIT\n---\n', '---\nname: "transfer"\nlicense: MIT\n---\n'],
    literal: ['---\nname: |-\n  sync\n\n\nmetadata:\n  name: sync\n---\n', '---\nname: "transfer"\n\n\nmetadata:\n  name: sync\n---\n'],
    'literal with a line end': ['---\n# the name\nname: |\n  sync\n---\n', '---\n# the name\nname: "transfer"\n---\n'],
    'line ends of Windows': ['---\r\nname: sync\r\ndescription: x\r\n---\r\n', '---\r\nname: "transfer"\r\ndescription: x\r\n---\r\n'],
  };
  for (const [form, [from, to]] of Object.entries(forms)) {
    assert.equal(fieldOf(from, 'name')?.value.replace(/\n$/, ''), 'sync', form);
    assert.equal(renamed(from, 'transfer'), to, form);
  }
  // a generated name YAML would read as no string stays a string
  assert.equal(renamed('---\nname: sync\n---\n', 'true'), '---\nname: "true"\n---\n');
  assert.equal(fieldOf('---\nname: x\ndescription: >-\n  One. Two\n  lines.\n---\n', 'description').value, 'One. Two lines.');
  assert.equal(fieldOf('---\ndescription: "A \\"quoted\\" one."\n---\n', 'description').value, 'A "quoted" one.');
  assert.equal(fieldOf("---\ndescription: 'It''s here.'\n---\n", 'description').value, "It's here.");
  // the span: from the first byte of the value to its last, in bytes
  const tabbed = Buffer.from('---\nname: \t"sync"\t\n---\n');
  assert.deepEqual(fieldOf(tabbed, 'name'), { value: 'sync', start: 11, end: 17 });
  assert.equal(tabbed.subarray(11, 17).toString(), '"sync"');
  // a header that is not exactly > >- | |- is no block: publish reads it as a plain value
  assert.equal(fieldOf('---\nname: >-\t\n---\n', 'name').value, '>-');
  assert.throws(() => renamed('---\nname: |\n   sync\n---\n', 'x'), /not indented by two characters/);
  assert.throws(() => renamed('---\nname:\n  sub: x\n---\n', 'x'), /name is not a string/);
  assert.throws(() => renamed('---\nname: a\nname: b\n---\n', 'x'), /names name twice/);
  assert.throws(() => renamed('---\nname: "a\n---\n', 'x'), /does not close/);
  assert.throws(() => renamed('---\nname: a\n', 'x'), /no closing ---/);
  assert.equal(firstSentence('Walks a release from tag\nto announcement. It knows the steps.'), 'Walks a release from tag to announcement.');
  assert.equal(firstSentence('No period here'), 'No period here');
  // bytes that are no UTF-8, before and after the name, stay as they are
  const raw = Buffer.concat([Buffer.from('---\ndescription: caf'), Buffer.from([0xe9, 0xff]), Buffer.from('\nname: sync\n---\n'), Buffer.from([0xc3, 0x28, 0x80]), Buffer.from('\n')]);
  const out = renamed(raw, 'transfer');
  assert.ok(Buffer.isBuffer(out));
  const at = raw.indexOf('sync');
  assert.ok(out.equals(Buffer.concat([raw.subarray(0, at), Buffer.from('"transfer"'), raw.subarray(at + 4)])));
  assert.equal(fieldOf(Buffer.from('---\nname: "caf\u00e9 \u00e0"\n---\n'), 'name').value, 'caf\u00e9 \u00e0');
});

test('write builds a bundle: copies, a renamed copy, the index, the plugin, the README and bundle.json', async () => {
  const root = await crew();
  const done = await run(root);
  assert.deepEqual(done.changed, ['crew']);
  assert.equal(done.marketplace, true);
  assert.deepEqual(done.warnings, []);
  const dir = join(root, 'plugins', 'crew');
  assert.deepEqual([...tree(dir).keys()].sort(), ['.antigravity-plugin/plugin.json', '.claude-plugin/plugin.json', 'README.md', 'bundle.json', 'skills/crew/SKILL.md', 'skills/reminders/SKILL.md', 'skills/transfer/SKILL.md', 'skills/walk/SKILL.md', 'skills/walk/references/steps.md'].sort());
  // a copy under its own name is the source byte for byte; a renamed one differs only in the value of name
  assert.equal(read(dir, 'skills/reminders/SKILL.md'), read(root, 'plugins/reminders/skills/reminders/SKILL.md'));
  const sync = read(root, 'plugins/reminders/skills/sync/SKILL.md');
  assert.equal(read(dir, 'skills/transfer/SKILL.md'), sync.replace(/^name: sync$/m, 'name: "transfer"'));
  assert.equal(read(dir, 'skills/walk/references/steps.md'), '# Steps\n');
  assert.equal(read(dir, 'skills/walk/SKILL.md'), read(root, 'plugins/pilot/skills/pilot/SKILL.md').replace('name: pilot', 'name: "walk"'));
  // the plugin: no version, the author of the marketplace
  assert.deepEqual(json(dir, '.claude-plugin/plugin.json'), { name: 'crew', description: 'The skills of the crew: reminders and releases.', author: { name: 'OctoLab', url: 'https://www.octolab.org/' } });
  assert.equal(read(dir, '.antigravity-plugin/plugin.json'), read(dir, '.claude-plugin/plugin.json'));
  // bundle.json: the source digest is the provenance digest, the copy digest is the copy's
  const record = json(dir, 'bundle.json');
  assert.deepEqual(Object.keys(record), ['schema', 'bundle', 'builder', 'skills']);
  assert.equal(record.builder, BUILDER);
  const provenance = json(root, 'plugins/reminders/provenance.json');
  assert.deepEqual(record.skills.reminders, { from: 'reminders:reminders', source: provenance.skills.reminders.digest, copy: provenance.skills.reminders.digest });
  assert.equal(record.skills.transfer.source, provenance.skills.sync.digest);
  assert.equal(record.skills.transfer.copy, digestOf(filesOf(join(dir, 'skills', 'transfer'), 'transfer')));
  assert.notEqual(record.skills.transfer.copy, record.skills.transfer.source);
  assert.equal(record.skills.walk.source, json(root, 'plugins/pilot/provenance.json').digest.value);
  assert.doesNotMatch(read(dir, 'bundle.json'), /20\d\d-|"version"|"(?:[0-9a-f]{40}|v\d+\.\d+\.\d+)"/);
  // the index: quoted name and description, and a row per skill with the first sentence of its source
  const index = read(dir, 'skills/crew/SKILL.md');
  assert.ok(index.startsWith('---\nname: "crew"\ndescription: "The skills of the crew: reminders and releases."\n---\n'));
  assert.equal(fieldOf(index, 'name').value, 'crew');
  assert.match(index, /^\| `crew:transfer` \| `reminders:sync` \| Import a selected Apple Reminders list into a running Tact Reminders service or export its vault to that list with remindersctl\. \|$/m);
  assert.match(index, /^\| `crew:walk` \| `pilot:pilot` \| Walks a release from tag to announcement\. \|$/m);
  // the README: how to install, the members, the rules and the reasons
  const readme = read(dir, 'README.md');
  assert.deepEqual([...readme.matchAll(/^```sh\n(\w+)/gm)].map((m) => m[1]), ['agy', 'codex', 'claude', 'npx']);
  for (const line of [
    'agy plugin install https://github.com/octolab/skills/tree/main/plugins/crew',
    'run the same command again to update',
    'claude plugin marketplace add octolab/skills && claude plugin install crew@octolab',
    'codex plugin marketplace add octolab/skills && codex plugin add crew@octolab',
    "npx skills add octolab/skills/plugins/crew --skill '*'",
    '| `crew:transfer` | `reminders:sync` |',
    'https://agentskills.io/specification',
    '`local`',
  ]) assert.ok(readme.includes(line), line);
  // the marketplace: the tools and foreign entries as they were, the bundle last
  const market = json(root, '.claude-plugin/marketplace.json');
  assert.deepEqual(market.plugins.map((p) => p.name), ['reminders', 'elsewhere', 'pilot', 'crew']);
  assert.deepEqual(market.plugins.at(-1), { name: 'crew', description: 'The skills of the crew: reminders and releases.', source: './plugins/crew' });
  assert.deepEqual(market.plugins[1].source, { source: 'github', repo: 'acme/elsewhere' });
  assert.ok(read(root, '.claude-plugin/marketplace.json').endsWith('}\n'));
  // and the showcase now passes check
  assert.deepEqual((await run(root, 'check')).changed, []);
});

test('the native manifest is required in generated bundles, with no extra files or drift', async () => {
  const root = await crew();
  await run(root);
  const file = 'plugins/crew/.antigravity-plugin/plugin.json';
  const source = read(root, 'plugins/crew/bundle.json');
  for (const change of [
    () => rmSync(join(root, file)),
    () => put(root, file, '{'),
    () => put(root, file, format({ ...json(root, file), version: '1.0.0' })),
    () => put(root, 'plugins/crew/.antigravity-plugin/other.json', '{}'),
  ]) {
    change();
    await assert.rejects(run(root, 'check'), /plugins\/crew\/ is not the bundle crew/);
    assert.deepEqual((await run(root)).changed, ['crew']);
    assert.equal(read(root, 'plugins/crew/bundle.json'), source);
  }
});

test('a copy and the generated index must fit in Antigravity before write, check or plan', async () => {
  const root = await crew();
  const publish = (body, description = 'Starts a release.') => tool(root, 'pilot', {
    pilot: { 'SKILL.md': `---\r\nname: pilot\r\ndescription: ${description}\r\n---\r\n\u0085 ${body} \r\n` },
  });
  const limit = 'я'.repeat(11998) + 'a\r\nb';
  publish(limit);
  await run(root);
  await run(root, 'check');
  const dir = join(root, 'plugins/crew');
  const before = tree(dir);
  for (const mode of ['write', 'check', 'plan']) {
    publish(limit + '!');
    await assert.rejects(run(root, mode), /walk\/SKILL.md .*24001 UTF-8 bytes/);
    publish('ok', 'x'.repeat(24000));
    await assert.rejects(run(root, mode), /crew\/SKILL.md: the body is .*above the Antigravity limit/);
    assert.deepEqual(tree(dir), before);
  }
  publish('\ufeff' + limit);
  await assert.rejects(run(root), /walk\/SKILL.md .*24003 UTF-8 bytes/);
});

test('two builds give the same bytes, and a build of a built showcase changes nothing', async () => {
  const one = await crew();
  const two = await crew();
  await run(one);
  await run(two);
  assert.deepEqual(tree(join(one, 'plugins', 'crew')), tree(join(two, 'plugins', 'crew')));
  assert.equal(read(one, '.claude-plugin/marketplace.json'), read(two, '.claude-plugin/marketplace.json'));
  const before = tree(one);
  const again = await run(one);
  assert.deepEqual([again.changed, again.removed, again.marketplace], [[], [], false]);
  assert.deepEqual(tree(one), before);
});

test('a source published again with the same bytes changes nothing; new bytes rebuild the bundle', async () => {
  const root = await crew();
  await run(root);
  const files = { 'SKILL.md': read(root, 'plugins/pilot/skills/pilot/SKILL.md'), 'references/steps.md': '# Steps\n' };
  tool(root, 'pilot', { pilot: files });
  const same = await run(root);
  assert.deepEqual([same.changed, same.marketplace], [[], false]);
  tool(root, 'pilot', { pilot: { ...files, 'references/steps.md': '# Steps\n\nOne more.\n' } });
  await assert.rejects(run(root, 'check'), /plugins\/crew\/ is not the bundle crew/);
  assert.deepEqual((await run(root)).changed, ['crew']);
  assert.equal(read(root, 'plugins/crew/skills/walk/references/steps.md'), '# Steps\n\nOne more.\n');
  assert.equal(json(root, 'plugins/crew/bundle.json').skills.walk.source, json(root, 'plugins/pilot/provenance.json').digest.value);
});

test('a new tool goes before the bundles in the marketplace', async () => {
  const root = await crew();
  await run(root);
  tool(root, 'rocket', { rocket: { 'SKILL.md': skillMd('rocket', 'Starts the services.') } });
  assert.deepEqual(json(root, '.claude-plugin/marketplace.json').plugins.map((p) => p.name).slice(-2), ['crew', 'rocket']);
  await assert.rejects(run(root, 'check'), /does not hold the entries of the bundles, after those of the tools/);
  const done = await run(root);
  assert.deepEqual([done.changed, done.marketplace], [[], true]);
  assert.deepEqual(json(root, '.claude-plugin/marketplace.json').plugins.map((p) => p.name), ['reminders', 'elsewhere', 'pilot', 'rocket', 'crew']);
});

test('a difference only in the builder is no difference', async () => {
  const root = await crew();
  await run(root, 'write', { builder: 'octolab/hugs@v0.2.2' });
  const before = read(root, 'plugins/crew/bundle.json');
  const later = await run(root, 'write', { builder: 'octolab/hugs@v9.9.9' });
  assert.deepEqual(later.changed, []);
  assert.equal(read(root, 'plugins/crew/bundle.json'), before);
  await run(root, 'check', { builder: 'octolab/hugs@v9.9.9' });
  // any other change of bundle.json is one
  put(root, 'plugins/crew/bundle.json', before.replace('"bundle": "crew"', '"bundle": "crew" '));
  await assert.rejects(run(root, 'check', { builder: 'octolab/hugs@v9.9.9' }), /plugins\/crew\/ is not the bundle crew/);
});

test('a bundle no longer declared is removed with its entry, and nothing else is', async () => {
  const root = await crew();
  await run(root);
  // a folder with bundle.json and provenance.json is a tool, never removed
  put(root, 'plugins/pilot/bundle.json', '{}\n');
  declare(root, null);
  await assert.rejects(run(root, 'check'), /plugins\/crew\/ is a bundle hugs\.json no longer declares/);
  const done = await run(root);
  assert.deepEqual([done.changed, done.removed, done.marketplace], [[], ['crew'], true]);
  assert.ok(!existsSync(join(root, 'plugins', 'crew')));
  assert.ok(existsSync(join(root, 'plugins', 'pilot', 'provenance.json')));
  assert.deepEqual(json(root, '.claude-plugin/marketplace.json').plugins.map((p) => p.name), ['reminders', 'elsewhere', 'pilot']);
  assert.deepEqual(readdirSync(join(root, 'plugins')).sort(), ['pilot', 'reminders']);
});

test('bundle refuses what it cannot build', async () => {
  const refused = async (change, reason, mode = 'write') => {
    const root = await crew();
    change(root);
    await assert.rejects(run(root, mode), (error) => error instanceof CheckError && reason.test(error.message));
    return root;
  };
  // the name of a tool, of a foreign entry, of a folder that is no bundle
  await refused((root) => declare(root, { pilot: { description: 'x', skills: { a: 'reminders:sync' } } }), /plugins\/pilot: the bundle pilot of hugs\.json takes the name of a tool/);
  await refused((root) => declare(root, { elsewhere: { description: 'x', skills: { a: 'reminders:sync' } } }), /the entry elsewhere of .* takes the name of the bundle elsewhere/);
  await refused((root) => put(root, 'plugins/crew/notes.txt', 'mine\n'), /would replace a folder that is not a bundle/);
  // a source that is not there, and was never built
  await refused((root) => declare(root, { crew: { description: 'x', skills: { a: 'reminders:nothing' } } }), /takes a from reminders:nothing, and plugins\/reminders\/provenance\.json no longer lists nothing, and there is no copy of it built before/);
  await refused((root) => declare(root, { crew: { description: 'x', skills: { a: 'nobody:nothing' } } }), /plugins\/nobody\/ is not in the showcase: drop a from the bundle first, then revoke the tool/);
  // a tool without its record, with a record that is none, or without a skill its record lists
  await refused((root) => rmSync(join(root, 'plugins/pilot/provenance.json')), /plugins\/pilot\/provenance\.json: is missing or not a plain file/);
  await refused((root) => put(root, 'plugins/pilot/provenance.json', format({ tool: 'rocket', digest: { value: 'x' } })), /plugins\/pilot\/provenance\.json: is not a record of the skills of pilot/);
  await refused((root) => rmSync(join(root, 'plugins/reminders/skills/sync'), { recursive: true }), /plugins\/reminders\/skills\/sync: is missing, and plugins\/reminders\/provenance\.json lists it/);
  // a link or what is not a plain file in a source, a source unlike its provenance
  await refused((root) => symlinkSync('SKILL.md', join(root, 'plugins/pilot/skills/pilot/LINK.md')), /plugins\/pilot\/skills\/pilot\/LINK\.md: is a symbolic link/);
  await refused((root) => { rmSync(join(root, 'plugins/pilot/skills/pilot'), { recursive: true }); symlinkSync(join(root, 'plugins/reminders/skills/sync'), join(root, 'plugins/pilot/skills/pilot')); }, /plugins\/pilot\/skills\/pilot: is a symbolic link or not a folder/);
  await refused((root) => appendFileSync(join(root, 'plugins/pilot/skills/pilot/SKILL.md'), 'more\n'), /hashes to sha256:[0-9a-f]{64}, and plugins\/pilot\/provenance\.json records/);
  // a bundle of a bundle, a showcase of another type, a contract it breaks
  await refused((root) => declare(root, { crew: { description: 'x', skills: { a: 'crew:crew' } } }), /which is a bundle, not a tool/);
  await refused((root) => put(root, 'hugs.json', format({ schema: 1, type: 'brew', site: 'https://brew.example.org' })), /a showcase of brew has no bundles/);
  await refused((root) => declare(root, { crew: { description: 'x', skills: { crew: 'reminders:sync' } } }), /hugs\.json: does not pass #Showcase/);
  await refused((root) => rmSync(join(root, '.claude-plugin'), { recursive: true }), /^\.claude-plugin: is missing/);
});

test('a source gone keeps the copy built before, while it is the one bundle.json records', async () => {
  const root = await crew();
  await run(root);
  const copy = read(root, 'plugins/crew/skills/transfer/SKILL.md');
  // reminders is published again without sync, and pilot with new bytes
  const provenance = json(root, 'plugins/reminders/provenance.json');
  delete provenance.skills.sync;
  put(root, 'plugins/reminders/provenance.json', format(provenance));
  rmSync(join(root, 'plugins/reminders/skills/sync'), { recursive: true });
  tool(root, 'pilot', { pilot: { 'SKILL.md': skillMd('pilot', 'Walks a release. Again.') } });
  const done = await run(root);
  assert.deepEqual(done.changed, ['crew']);
  assert.equal(done.warnings.length, 1);
  assert.match(done.warnings[0], /plugins\/crew: reminders no longer publishes sync; the bundle keeps the copy of transfer built before/);
  assert.equal(read(root, 'plugins/crew/skills/transfer/SKILL.md'), copy);
  assert.equal(read(root, 'plugins/crew/skills/walk/SKILL.md'), skillMd('pilot', 'Walks a release. Again.').replace('name: pilot', 'name: "walk"'));
  assert.equal(json(root, 'plugins/crew/bundle.json').skills.transfer.source, json(FIXTURE, 'plugins/reminders/provenance.json').skills.sync.digest);
  // the next build keeps it too, and says so again
  const again = await run(root);
  assert.deepEqual([again.changed, again.warnings.length], [[], 1]);
  // a kept copy changed by hand is no copy bundle.json vouches for
  appendFileSync(join(root, 'plugins/crew/skills/transfer/SKILL.md'), 'edited\n');
  await assert.rejects(run(root), /takes transfer from reminders:sync, and plugins\/reminders\/provenance\.json no longer lists sync, and there is no copy of it built before/);
});

test('a tool revoked, or a skill its record lists and the showcase lacks, is refused even with a copy built before', async () => {
  // the order is: drop the skill from the bundle, then revoke the tool
  const revoked = await crew();
  await run(revoked);
  rmSync(join(revoked, 'plugins/pilot'), { recursive: true });
  await assert.rejects(run(revoked), /takes walk from pilot:pilot, and plugins\/pilot\/ is not in the showcase: drop walk from the bundle first, then revoke the tool/);
  const unrecorded = await crew();
  await run(unrecorded);
  rmSync(join(unrecorded, 'plugins/pilot/provenance.json'));
  await assert.rejects(run(unrecorded), /plugins\/pilot\/provenance\.json: is missing or not a plain file/);
  const lacking = await crew();
  await run(lacking);
  rmSync(join(lacking, 'plugins/reminders/skills/sync'), { recursive: true });
  await assert.rejects(run(lacking), /plugins\/reminders\/skills\/sync: is missing, and plugins\/reminders\/provenance\.json lists it/);
  // nothing of the bundle changed
  assert.ok(existsSync(join(lacking, 'plugins/crew/skills/transfer/SKILL.md')));
});

test('plan gives the difference of the written bundles from the commit, as one JSON', async (t) => {
  if (spawnSync('git', ['--version']).status !== 0) return t.skip('no git');
  const root = await crew();
  const git = (...args) => { const r = spawnSync('git', ['-c', 'user.email=hugs@example.org', '-c', 'user.name=Hugs', '-c', 'commit.gpgsign=false', ...args], { cwd: root, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'the showcase');
  // plan runs after write
  await assert.rejects(run(root, 'plan'), /plan runs after write, and the bundles are not written/);
  await run(root);
  // a change outside the paths of a bundle is not the plan's
  put(root, 'README.md', 'other\n');
  const { plan } = await run(root, 'plan');
  assert.equal(plan.base, git('rev-parse', 'HEAD'));
  assert.equal(plan.builder, BUILDER);
  assert.deepEqual(plan.bundles, ['crew']);
  assert.deepEqual(plan.deletions, []);
  assert.deepEqual(plan.additions.map((a) => a.path), ['.claude-plugin/marketplace.json', ...[...tree(join(root, 'plugins', 'crew')).keys()].map((rel) => `plugins/crew/${rel}`).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))]);
  for (const { path, contents } of plan.additions) assert.equal(Buffer.from(contents, 'base64').toString('utf8'), read(root, path), path);
  // committed, the plan is empty; the bundle dropped, it deletes its files
  git('add', '-A');
  git('commit', '-q', '-m', 'the bundle');
  assert.deepEqual((await run(root, 'plan')).plan.additions, []);
  declare(root, null);
  await run(root);
  const removal = (await run(root, 'plan')).plan;
  assert.deepEqual(removal.bundles, ['crew']);
  assert.deepEqual(removal.additions.map((a) => a.path), ['.claude-plugin/marketplace.json']);
  assert.ok(removal.deletions.length > 0 && removal.deletions.every((d) => d.path.startsWith('plugins/crew/')));
  assert.ok(removal.deletions.some((d) => d.path === 'plugins/crew/bundle.json'));
});

test('the command line writes, checks and plans, and names the changed bundles in GITHUB_OUTPUT', async () => {
  const root = await crew();
  const output = join(root, '..', `${root.split('/').at(-1)}.output`);
  writeFileSync(output, '');
  const lines = [];
  await main(['bundle', '--root', root, '--repository', 'octolab/skills'], { log: (line) => lines.push(line), env: { GITHUB_OUTPUT: output } });
  assert.deepEqual(lines, ['wrote plugins/crew/', 'wrote .claude-plugin/marketplace.json']);
  assert.equal(readFileSync(output, 'utf8'), 'changed=crew\nremoved=\nmarketplace=true\n');
  lines.length = 0;
  await main(['bundle', '--root', root, '--repository', 'octolab/skills', '--mode', 'check'], { log: (line) => lines.push(line), env: {} });
  assert.deepEqual(lines, ['the bundles are built: crew']);
  await assert.rejects(main(['bundle', '--root', root, '--repository', 'octolab/skills', '--mode', 'publish'], { log: () => {}, env: {} }), /--mode: publish is not one of write, check, plan/);
  await assert.rejects(main(['bundle', '--root', root, '--repository', 'octolab/skills', '--plan', 'x.json'], { log: () => {}, env: {} }), /--mode plan only/);
});

test('a link on a path bundle reads or writes is refused before anything is computed', async () => {
  const elsewhere = mkdtempSync(join(scratch, 'elsewhere-'));
  const linked = async (change, reason) => {
    const root = await crew();
    await run(root);
    change(root);
    const before = tree(elsewhere);
    await assert.rejects(run(root), (error) => error instanceof CheckError && reason.test(error.message));
    assert.deepEqual(tree(elsewhere), before, 'nothing written or removed through the link');
  };
  const swap = (root, rel) => { cpSync(join(root, rel), join(elsewhere, rel.replaceAll('/', '_')), { recursive: true }); rmSync(join(root, rel), { recursive: true }); symlinkSync(join(elsewhere, rel.replaceAll('/', '_')), join(root, rel)); };
  await linked((root) => swap(root, 'plugins'), /^plugins: is a symbolic link/);
  await linked((root) => swap(root, '.claude-plugin'), /^\.claude-plugin: is a symbolic link/);
  await linked((root) => swap(root, '.claude-plugin/marketplace.json'), /^\.claude-plugin\/marketplace\.json: is a symbolic link/);
  await linked((root) => swap(root, 'plugins/crew'), /^plugins\/crew: is a symbolic link/);
  // a link under the bundle: its copy built before is no copy, and a write replaces the folder, not what it links to
  const root = await crew();
  await run(root);
  swap(root, 'plugins/crew/skills');
  const before = tree(elsewhere);
  assert.deepEqual((await run(root)).changed, ['crew']);
  assert.deepEqual(tree(elsewhere), before);
  assert.equal(lstatSync(join(root, 'plugins/crew/skills')).isDirectory(), true);
});

test('write works through fresh folders of its own and leaves nothing of them', async () => {
  const root = await crew();
  const target = join(scratch, `planted-${process.pid}`);
  writeFileSync(target, 'mine\n');
  // what an earlier Hugs would have written to, planted as links
  symlinkSync(target, join(root, 'plugins', '.crew.hugs-bundle'));
  symlinkSync(target, join(root, '.claude-plugin', 'marketplace.json.tmp'));
  await run(root);
  assert.equal(readFileSync(target, 'utf8'), 'mine\n');
  assert.deepEqual(readdirSync(join(root, 'plugins')).filter((name) => name.startsWith('.')), ['.crew.hugs-bundle']);
  assert.deepEqual(readdirSync(join(root, '.claude-plugin')).sort(), ['marketplace.json', 'marketplace.json.tmp']);
  assert.ok(lstatSync(join(root, 'plugins', 'crew')).isDirectory());
});

test('a bundle removed takes only its own entry, and refuses an entry that takes its name or folder', async () => {
  const foreign = async (entry) => {
    const root = await crew();
    await run(root);
    const market = json(root, '.claude-plugin/marketplace.json');
    market.plugins.splice(1, 0, entry);
    put(root, '.claude-plugin/marketplace.json', format(market));
    declare(root, null);
    await assert.rejects(run(root), CheckError);
    assert.deepEqual(json(root, '.claude-plugin/marketplace.json'), market, 'nothing removed');
    assert.ok(existsSync(join(root, 'plugins/crew/bundle.json')));
  };
  await foreign({ name: 'other', description: 'Another plugin.', source: './plugins/crew' });
  await foreign({ name: 'crew', description: 'A plugin of another repository.', source: { source: 'github', repo: 'acme/crew' } });
});

test('plan holds every file of a bundle, an ignored one too, and deletes from the tree of the commit', async (t) => {
  if (spawnSync('git', ['--version']).status !== 0) return t.skip('no git');
  const root = await crew();
  // the showcase ignores node_modules/, and a skill carries one
  put(root, '.gitignore', 'node_modules/\n');
  tool(root, 'pilot', { pilot: { 'SKILL.md': read(root, 'plugins/pilot/skills/pilot/SKILL.md'), 'node_modules/kit/index.js': 'export {};\n' } });
  const git = (...args) => { const r = spawnSync('git', ['-c', 'user.email=hugs@example.org', '-c', 'user.name=Hugs', '-c', 'commit.gpgsign=false', ...args], { cwd: root, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'the showcase');
  await run(root);
  const { plan } = await run(root, 'plan');
  assert.ok(plan.additions.some((a) => a.path === 'plugins/crew/skills/walk/node_modules/kit/index.js'));
  // committed with force, then the bundle dropped: the deletion comes from the tree of the commit
  git('add', '-A');
  git('add', '-f', 'plugins/crew/skills/walk/node_modules/kit/index.js');
  git('commit', '-q', '-m', 'the bundle');
  assert.deepEqual((await run(root, 'plan')).plan.additions, []);
  declare(root, null);
  await run(root);
  const removal = (await run(root, 'plan')).plan;
  assert.ok(removal.deletions.some((d) => d.path === 'plugins/crew/skills/walk/node_modules/kit/index.js'));
  assert.ok(removal.deletions.every((d) => d.path.startsWith('plugins/crew/')));
});

// A showcase in a repository of its own, with git run in it.
const committed = async (change = () => {}) => {
  const root = await crew();
  change(root);
  const git = (...args) => { const r = spawnSync('git', ['-c', 'user.email=hugs@example.org', '-c', 'user.name=Hugs', '-c', 'commit.gpgsign=false', ...args], { cwd: root, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'the showcase');
  return { root, git };
};

test('plan never takes a folder the commit holds as a tool, a link or another folder', async (t) => {
  if (spawnSync('git', ['--version']).status !== 0) return t.skip('no git');
  // a tool gone from the working tree and declared as a bundle: write builds it, plan refuses
  const { root } = await committed();
  rmSync(join(root, 'plugins/reminders'), { recursive: true });
  declare(root, { reminders: { description: 'x', skills: { walk: 'pilot:pilot' } } });
  await run(root);
  await assert.rejects(run(root, 'plan'), /plugins\/reminders: is a tool in the commit [0-9a-f]{12}: the plan of the bundle reminders would replace it/);
  // a folder whose bundle.json the commit holds as a link is no bundle there, though the working tree makes it one
  const odd = await committed((at) => { put(at, 'plugins/odd/README.md', 'odd\n'); symlinkSync('README.md', join(at, 'plugins/odd/bundle.json')); });
  await run(odd.root);
  assert.deepEqual((await run(odd.root, 'plan')).plan.deletions, [], 'a folder that is no bundle is not removed');
  assert.ok(existsSync(join(odd.root, 'plugins/odd/README.md')));
  rmSync(join(odd.root, 'plugins/odd/bundle.json'));
  put(odd.root, 'plugins/odd/bundle.json', '{}\n');
  declare(odd.root, { odd: { description: 'x', skills: { walk: 'pilot:pilot' } } });
  await run(odd.root);
  await assert.rejects(run(odd.root, 'plan'), /plugins\/odd: is no bundle in the commit/);
  // the commit holds the folder of a bundle as a link
  const linked = await committed((at) => symlinkSync('reminders', join(at, 'plugins/crew')));
  rmSync(join(linked.root, 'plugins/crew'));
  await run(linked.root);
  await assert.rejects(run(linked.root, 'plan'), /plugins\/crew: is a symbolic link in the commit/);
});

test('the plan is a new file outside the showcase', async (t) => {
  if (spawnSync('git', ['--version']).status !== 0) return t.skip('no git');
  const { root } = await committed();
  await run(root);
  const quiet = { log: () => {}, env: {} };
  const args = (file) => ['bundle', '--root', root, '--repository', 'octolab/skills', '--mode', 'plan', '--plan', file];
  await assert.rejects(main(args(join(root, 'bundles-plan.json')), quiet), /inside the showcase/);
  await assert.rejects(main(args(join(root, 'plugins', 'reminders', 'provenance.json')), quiet), /inside the showcase/);
  assert.equal(json(root, 'plugins/reminders/provenance.json').tool, 'reminders');
  const out = mkdtempSync(join(scratch, 'plan-'));
  // a link outside that leads into the showcase, and a file that is there already
  symlinkSync(join(root, 'plugins/reminders/provenance.json'), join(out, 'link.json'));
  await assert.rejects(main(args(join(out, 'link.json')), quiet), /something is there already/);
  assert.equal(json(root, 'plugins/reminders/provenance.json').tool, 'reminders');
  writeFileSync(join(out, 'there.json'), 'mine\n');
  await assert.rejects(main(args(join(out, 'there.json')), quiet), /something is there already/);
  assert.equal(readFileSync(join(out, 'there.json'), 'utf8'), 'mine\n');
  await assert.rejects(main(args(join(out, 'nowhere', 'plan.json')), quiet), /its folder is not there/);
  // a name inside the root that starts with two dots is inside; one beside the root is outside
  await assert.rejects(main(args(join(root, '..x.json')), quiet), /inside the showcase/);
  await main(args(join(root, '..', `..${root.split('/').at(-1)}.plan.json`)), quiet);
  await main(args(join(out, 'plan.json')), quiet);
  assert.deepEqual(JSON.parse(readFileSync(join(out, 'plan.json'), 'utf8')).bundles, ['crew']);
});

test('a folder named as a bundle but for the case of a letter is refused, and write replaces or removes only a bundle', async () => {
  const root = await crew();
  tool(root, 'Crew', { Crew: { 'SKILL.md': skillMd('crew', 'A tool in capitals.') } });
  await assert.rejects(run(root), /plugins\/Crew: differs from crew of hugs\.json only in case/);
  assert.ok(existsSync(join(root, 'plugins/Crew/provenance.json')));
  // a source named so is refused too
  const source = await crew();
  renameSync(join(source, 'plugins/pilot'), join(source, 'plugins/Pilot'));
  await assert.rejects(run(source), /plugins\/Pilot: differs from pilot of hugs\.json only in case/);
  // right before it replaces or removes a folder, write asks what stands there
  const other = await crew();
  await run(other);
  const files = new Map([['bundle.json', Buffer.from('{}\n')]]);
  assert.throws(() => apply(other, { bundles: [{ name: 'pilot', files }], removed: [], marketplace: null }, { changed: ['pilot'], removed: [], marketplace: false }), /plugins\/pilot: is a tool: nothing is replaced/);
  assert.throws(() => apply(other, { bundles: [], removed: ['pilot'], marketplace: null }, { changed: [], removed: ['pilot'], marketplace: false }), /plugins\/pilot: is no longer a bundle: nothing is removed/);
  assert.ok(existsSync(join(other, 'plugins/pilot/provenance.json')));
  assert.deepEqual(readdirSync(join(other, 'plugins')).filter((name) => name.startsWith('.')), [], 'no work folder left');
});

test('plan leaves hidden folders, keeps every character of the path, and takes the marketplace of the commit', async (t) => {
  if (spawnSync('git', ['--version']).status !== 0) return t.skip('no git');
  // a hidden folder the commit holds as a bundle is no folder of a bundle, as for write
  const hidden = await committed((at) => put(at, 'plugins/.cache/bundle.json', '{}\n'));
  await run(hidden.root);
  assert.ok(!(await run(hidden.root, 'plan')).plan.deletions.some((d) => d.path.startsWith('plugins/.cache/')));
  // a showcase in a folder whose name starts and ends with a space
  const top = mkdtempSync(join(scratch, 'spaced-'));
  const root = join(top, ' sub ');
  cpSync(await crew(), root, { recursive: true });
  const git = (...args) => { const r = spawnSync('git', ['-c', 'user.email=hugs@example.org', '-c', 'user.name=Hugs', '-c', 'commit.gpgsign=false', ...args], { cwd: top, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'the showcase');
  await run(root);
  const spaced = (await run(root, 'plan')).plan;
  assert.ok(spaced.additions.length > 0 && spaced.additions.every((a) => a.path.startsWith(' sub /')));
  assert.ok(spaced.additions.some((a) => a.path === ' sub /plugins/crew/bundle.json'));
  // an entry of the marketplace removed by hand does not ride along
  const edited = await committed();
  await run(edited.root);
  const market = json(edited.root, '.claude-plugin/marketplace.json');
  market.plugins = market.plugins.filter((p) => p.name !== 'elsewhere');
  put(edited.root, '.claude-plugin/marketplace.json', format(market));
  await assert.rejects(run(edited.root, 'plan'), /marketplace\.json: differs from the one of the commit [0-9a-f]{12} with the entries of the bundles/);
  // a bundle whose declaration and folder were removed by hand keeps its entry: refused, not committed half
  const halved = await committed();
  await run(halved.root);
  halved.git('add', '-A');
  halved.git('commit', '-q', '-m', 'the bundle');
  declare(halved.root, null);
  rmSync(join(halved.root, 'plugins/crew'), { recursive: true });
  await assert.rejects(run(halved.root, 'plan'), /marketplace\.json: differs from the one of the commit/);
  // the plan's marketplace is the one of the commit with the bundles, in the format write writes
  const fresh = await committed();
  await run(fresh.root);
  const { plan } = await run(fresh.root, 'plan');
  const entry = plan.additions.find((a) => a.path === '.claude-plugin/marketplace.json');
  assert.equal(Buffer.from(entry.contents, 'base64').toString('utf8'), read(fresh.root, '.claude-plugin/marketplace.json'));
});

test('the example showcase of skills holds its bundle as built', async () => {
  const done = await bundle({ root: EXAMPLE, repository: 'example/skills', mode: 'check', vet });
  assert.deepEqual(done.bundles, ['crew']);
  assert.deepEqual(done.warnings, []);
});

test('bundles resolve renamed primaries by plugin and verify the provenance map', async () => {
  const root = showcase();
  const cli = (name) => ({ 'SKILL.md': skillMd('cli', `Runs ${name}.`) });
  tool(root, 'pilot', { cli: cli('pilot') });
  tool(root, 'rocket', { cli: cli('rocket'), review: { 'SKILL.md': skillMd('review', 'Checks a launch.') } });
  declare(root, { crew: { description: 'Two tools.', skills: { fly: 'pilot:cli', launch: 'rocket:cli' } } });
  await run(root);
  await run(root, 'check');
  assert.match(read(root, 'plugins/crew/skills/fly/SKILL.md'), /Runs pilot/);
  assert.match(read(root, 'plugins/crew/skills/launch/SKILL.md'), /Runs rocket/);
  assert.match(read(root, 'plugins/crew/skills/crew/SKILL.md'), /Runs rocket/);
  const file = 'plugins/pilot/provenance.json';
  const original = json(root, file);
  for (const change of [
    (p) => { delete p.skills; },
    (p) => { p.skills = {}; },
    (p) => { p.skills.cli.path = 'skills/pilot'; },
    (p) => { p.skills = { review: { path: 'skills/review', digest: p.digest.value }, ...p.skills }; },
    (p) => { p.source.path = 'skills/123'; p.skills = { 123: { path: p.source.path, digest: p.digest.value } }; },
    (p) => { p.skills['bad--name'] = { path: 'skills/bad--name', digest: p.digest.value }; },
    (p) => { p.digest.algorithm = 'other'; },
    (p) => { p.digest.value = 'sha256:' + '0'.repeat(64); },
    (p) => { p.skills.cli.digest = p.digest.value = 'invalid'; },
  ]) {
    const broken = structuredClone(original);
    change(broken);
    put(root, file, format(broken));
    await assert.rejects(run(root), /is not a record of the skills of pilot/);
  }
  put(root, file, format(original));
  appendFileSync(join(root, 'plugins/pilot/skills/cli/SKILL.md'), 'changed');
  await assert.rejects(run(root), /is not what its tool published/);
});
