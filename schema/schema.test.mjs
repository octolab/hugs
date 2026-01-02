// Run with: node --test 'schema/*.test.mjs'
//
// The contract against its examples: every file of the synthetic family in
// examples/ passes the definition of its place, and every file of negative/
// fails the definition it is written for, for the reason it is written for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureCue, schemaFiles, vetFiles } from '@octolab/hugs/cue';
import { CONTRACT } from '@octolab/hugs/contract';

const here = dirname(fileURLToPath(import.meta.url));
const examples = join(here, 'examples');
const cue = await ensureCue();
const schemas = schemaFiles(here);
const PACKAGE = schemas.map((file) => basename(file));
const vet = (definition, files) => vetFiles(cue, definition, PACKAGE, files, { cwd: here });

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const posix = (path) => path.split(sep).join('/');

// The type of each record definition.
const TYPES = { install: 'Install', brew: 'Brew', vanity: 'Vanity', skills: 'Skills', changelog: 'Changelog' };

// The showcases of the examples: a directory owner/repo with hugs.json.
const showcases = readdirSync(examples)
  .filter((owner) => statSync(join(examples, owner)).isDirectory())
  .flatMap((owner) => readdirSync(join(examples, owner)).map((repo) => `${owner}/${repo}`))
  .filter((repository) => existsSync(join(examples, repository, 'hugs.json')));

// definitionOf names the definition of a JSON file of the examples by its
// place, or null for a file of the inventory the contract does not hold.
function definitionOf(path) {
  const rel = posix(relative(examples, path));
  if (rel === 'family.json') return '#Family';
  if (rel === 'family.lock.json') return '#Lock';
  const repository = showcases.find((r) => rel.startsWith(`${r}/`));
  if (!repository) throw new Error(`${rel}: outside every showcase`);
  const inside = rel.slice(repository.length + 1);
  const { type } = json(join(examples, repository, 'hugs.json'));
  const T = TYPES[type];
  if (inside === 'hugs.json') return '#Showcase';
  if (/^catalog\/.+\/index\.json$/.test(inside) && type !== 'changelog') return `#${T}Record`;
  if (/^history\/.+\.json$/.test(inside)) return `#${T}Version`;
  if (type === 'vanity' && /^modules\/.+\.json$/.test(inside)) return '#VanityEntry';
  if (type === 'vanity' && /^revoked\/[^/]+\.json$/.test(inside)) return '#VanityRevoked';
  if (type === 'skills' && /^(plugins\/|\.claude-plugin\/)/.test(inside)) return null;
  throw new Error(`${rel}: no definition for this place`);
}

const files = walk(examples).filter((path) => path.endsWith('.json'));
const byDefinition = {};
for (const path of files) {
  const definition = definitionOf(path);
  if (definition) (byDefinition[definition] ??= []).push(posix(relative(here, path)));
}

test('the package is the seven files of the contract with their definitions', () => {
  const declared = Object.fromEntries(PACKAGE.map((name) => [
    name,
    [...readFileSync(join(here, name), 'utf8').matchAll(/^(#[A-Za-z]+):/gm)].map((m) => m[1]),
  ]));
  const required = {
    'schema.cue': ['#Type', '#Showcase', '#Family', '#Lock'],
    'core.cue': ['#Core', '#Project', '#RefCore', '#Neighbor', '#ProjectFamily'],
    'install.cue': ['#InstallRecord', '#InstallVersion', '#InstallRef'],
    'brew.cue': ['#BrewRecord', '#BrewVersion', '#BrewRef'],
    'vanity.cue': ['#VanityRecord', '#VanityVersion', '#VanityRef', '#VanityEntry', '#VanityRevoked'],
    'skills.cue': ['#SkillsRecord', '#SkillsVersion', '#SkillsRef'],
    'changelog.cue': ['#ChangelogVersion', '#ChangelogRef'],
  };
  assert.deepEqual(PACKAGE, Object.keys(required).sort());
  for (const [name, definitions] of Object.entries(required)) {
    for (const definition of definitions) assert.ok(declared[name].includes(definition), `${name} declares ${definition}`);
  }
  for (const text of PACKAGE.map((name) => readFileSync(join(here, name), 'utf8'))) {
    assert.match(text, /^package hugs$/m);
  }
});

test('all CUE contract numbers agree with the publisher constant', () => {
  const declarations = schemas.flatMap((file) => (
    [...readFileSync(file, 'utf8').matchAll(/^\s*schema!:\s*(.+)$/gm)].map((match) => match[1].trim())
  ));
  assert.ok(declarations.length > 0);
  for (const value of declarations) assert.equal(value, String(CONTRACT));
});

test('vetFiles ignores an empty group and treats a leading hyphen in a path as positional', (t) => {
  assert.deepEqual(vetFiles('/there/is/no/cue', '#Showcase', schemas, []), []);
  const root = mkdtempSync(join(tmpdir(), 'hugs vet é-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const name = '-showcase.json';
  const input = json(join(examples, 'example/install/hugs.json'));
  writeFileSync(join(root, name), JSON.stringify(input));
  assert.deepEqual(vetFiles(cue, '#Showcase', schemas, [name], { cwd: root }), []);
  writeFileSync(join(root, name), JSON.stringify({ ...input, type: 'unknown' }));
  assert.match(vetFiles(cue, '#Showcase', schemas, [name], { cwd: root }).join('\n'), /type:/);
});

test('the channels carry exactly their own media fields', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'hugs media é-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sample = join(root, 'record.json');
  const matrix = {
    '#InstallRecord': ['icon'],
    '#BrewRecord': ['icon', 'thumb'],
    '#VanityRecord': ['thumb'],
    '#SkillsRecord': ['thumb'],
    '#ChangelogVersion': ['thumb'],
  };
  for (const [definition, carried] of Object.entries(matrix)) {
    const original = json(join(here, byDefinition[definition][0]));
    assert.deepEqual(['icon', 'thumb'].filter((field) => Object.hasOwn(original, field)), carried);
    writeFileSync(sample, JSON.stringify(original));
    assert.deepEqual(vetFiles(cue, definition, schemas, [sample], { cwd: root }), []);
    for (const field of ['icon', 'thumb']) {
      const changed = { ...original };
      if (carried.includes(field)) delete changed[field];
      else changed[field] = null;
      writeFileSync(sample, JSON.stringify(changed));
      const error = vetFiles(cue, definition, schemas, [sample], { cwd: root }).join('\n');
      assert.match(error, new RegExp(`\\b${field}:`), definition);
    }
  }
});

test('every example passes the definition of its place', () => {
  for (const [definition, paths] of Object.entries(byDefinition)) {
    assert.deepEqual(vet(definition, paths), [], `${definition}: ${paths.join(', ')}`);
  }
});

test('the examples hold every definition of a file and a link of every type', () => {
  const definitions = ['#Showcase', '#Family', '#Lock', '#VanityEntry', '#VanityRevoked', '#ChangelogVersion'];
  for (const T of ['Install', 'Brew', 'Vanity', 'Skills']) definitions.push(`#${T}Record`, `#${T}Version`);
  for (const definition of definitions) assert.ok(byDefinition[definition]?.length, `an example of ${definition}`);
  const linked = new Set(files.flatMap((path) => json(path).neighbors ?? []).map((ref) => ref.type));
  assert.deepEqual([...linked].sort(), Object.keys(TYPES).sort());
});

test('the examples cover the cases of the contract', () => {
  const records = (definition) => (byDefinition[definition] ?? []).map((path) => [path, json(join(here, path))]);
  const versions = (definition, repository) => records(definition).filter(([, r]) => r.repository_id === repository);
  const rocket = records('#InstallRecord').find(([, r]) => r.repository === 'acme/rocket')[1].repository_id;
  assert.equal(versions('#InstallVersion', rocket).length, 2, 'two versions of acme/rocket');
  assert.ok(records('#VanityRecord').some(([, r]) => r.tag === null), 'a card without a version');
  assert.ok(records('#VanityRecord').some(([, r]) => r.project.name.includes('/')), 'a nested key');
  const cards = new Set(records('#VanityRecord').map(([, r]) => r.module));
  assert.ok(records('#VanityEntry').some(([, e]) => e.visibility !== 'public' && !cards.has(e.module)), 'a private module without a card');
  assert.ok(records('#ChangelogVersion').some(([, r]) => r.written_by === 'manual' && r.tag === null), 'a manual announcement without a tag');
  const family = json(join(examples, 'family.json')).showcases;
  const refs = files.flatMap((path) => json(path).neighbors ?? []);
  assert.ok(refs.some((ref) => !family.includes(ref.showcase)), 'a link to a showcase outside the family');
});

// The lock holds a hugs.json without its bundles: the neighbours of a showcase need only its type and site.
test('the lock holds the hugs.json of every member, without its bundles, in the order of the family', () => {
  const family = json(join(examples, 'family.json'));
  const lock = json(join(examples, 'family.lock.json'));
  assert.deepEqual(lock.showcases.map((s) => s.repository), family.showcases);
  for (const { repository, config } of lock.showcases) {
    const { bundles, ...own } = json(join(examples, repository, 'hugs.json'));
    assert.deepEqual(config, own);
    assert.ok(!Object.hasOwn(config, 'bundles'), `${repository}: the lock holds no bundles`);
  }
  assert.ok(showcases.some((repository) => json(join(examples, repository, 'hugs.json')).bundles), 'a showcase with bundles');
});

test('the files a record names are there', () => {
  for (const repository of showcases) {
    const root = join(examples, repository);
    for (const path of walk(root).filter((p) => p.endsWith('.json'))) {
      const rel = posix(relative(root, path));
      if (!/^(catalog|history)\//.test(rel)) continue;
      const record = json(path);
      for (const field of ['icon', 'script', 'thumb']) {
        if (typeof record[field] === 'string') assert.ok(existsSync(join(dirname(path), record[field])), `${repository}/${rel}: ${field}`);
      }
      if (typeof record.installer === 'string') assert.ok(existsSync(join(root, record.installer)), `${repository}/${rel}: installer`);
    }
  }
  const png = readFileSync(join(examples, 'example/homebrew-tap/catalog/rocket/thumb.png'));
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
});

// The files an action writes carry its name and its formats in words its own
// check requires: the generator line of an installer, the publisher and the
// digest algorithm of a provenance record, the builder of a bundle and the
// digest its README names. Nothing else may name the family.
const FORMATS = [/Generated by octomation\/install-action from/g, /"publisher": "octomation\/skills-action@v\d+\.\d+\.\d+"/g, /"algorithm": "octolab-skill-sha256-v1"/g, /"builder": "octolab\/hugs@v\d+\.\d+\.\d+"/g, /\(octolab-skill-sha256-v1\)/g];

test('the examples are made up: no name of the real family', () => {
  for (const path of walk(examples)) {
    const text = FORMATS.reduce((t, re) => t.replace(re, ''), readFileSync(path, 'latin1'));
    assert.doesNotMatch(text, /octolab|octomation/i, posix(relative(examples, path)));
  }
});

// Each negative example has one error, the one named here.
const NEGATIVE = [
  ['record-with-link', '#InstallRecord', /^link: field not allowed/m],
  ['record-with-publisher', '#BrewRecord', /^publisher: field not allowed/m],
  ['record-with-extra-field', '#InstallRecord', /^stars: field not allowed/m],
  ['neighbor-without-showcase', '#VanityRecord', /^neighbors\.0\.showcase: field is required but not present/m],
  ['neighbor-of-unknown-type', '#SkillsRecord', /^neighbors\.1\.type: conflicting values "vanity" and "npm"/m],
  ['neighbor-with-extra-field', '#BrewRecord', /^neighbors\.0\.url: field not allowed/m],
  ['neighbors-twice-one-showcase', '#ChangelogVersion', /^_neighbors: .*equal value \("install example\/install"\)/m],
  ['showcase-marketplace-not-skills', '#Showcase', /^marketplace: field not allowed/m],
  ['showcase-skills-without-marketplace', '#Showcase', /^marketplace: field is required but not present/m],
  ['showcase-site-with-path', '#Showcase', /^site: invalid value "https:\/\/go\.example\.org\/modules"/m],
  ['showcase-of-unknown-type', '#Showcase', /^type: conflicting values "vanity" and "npm"/m],
  ['showcase-bundles-not-skills', '#Showcase', /^bundles: field not allowed/m],
  ['showcase-bundle-skill-named-as-bundle', '#Showcase', /^bundles\.crew\.skills\.crew: field not allowed/m],
  ['showcase-bundle-without-skills', '#Showcase', /^bundles\.crew\.skills: invalid value \{\} \(does not satisfy struct\.MinFields\(1\)\)/m],
  ['showcase-bundle-named-by-digits', '#Showcase', /^bundles\."2024": field not allowed/m],
  ['showcase-bundle-skill-not-of-a-plugin', '#Showcase', /^bundles\.crew\.skills\.review: invalid value "pilot-review"/m],
  ['showcase-bundle-with-version', '#Showcase', /^bundles\.crew\.version: field not allowed/m],
  ['lock-with-bundles', '#Lock', /^showcases\.0\.config\.bundles: a lock holds no bundles/m],
  ['family-featured-empty', '#Family', /^featured: invalid value \[\] \(does not satisfy list\.MinItems\(1\)\)/m],
  ['family-featured-duplicate', '#Family', /^featured: .*equal value \("rocket"\)/m],
  ['family-featured-invalid-name', '#Family', /^featured\.0: invalid value "\.\.\/escape"/m],
];

test('every negative example is listed', () => {
  const listed = NEGATIVE.map(([name]) => `${name}.json`).sort();
  assert.deepEqual(readdirSync(join(here, 'negative')).filter((name) => name.endsWith('.json')).sort(), listed);
});

for (const [name, definition, reason] of NEGATIVE) {
  test(`${definition} refuses ${name.replaceAll('-', ' ')}`, () => {
    const report = vet(definition, [`negative/${name}.json`]).join('\n');
    assert.notEqual(report, '', 'cue vet fails');
    assert.match(report, reason);
  });
}

test('a plugin owns an ordered list of unique skill names and its own version ref', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'hugs skills-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sample = join(root, 'record.json');
  const errors = (definition, record) => {
    writeFileSync(sample, JSON.stringify(record));
    return vetFiles(cue, definition, schemas, [sample], { cwd: root });
  };
  const plugin = join(examples, 'example/skills');
  const card = json(join(plugin, 'catalog/pilot/index.json'));
  const version = json(join(plugin, 'history/pilot/v0.2.0.json'));
  const neighbor = { type: 'skills', name: 'pilot', showcase: 'example/skills', tag: version.tag };
  for (const [definition, record] of [['#SkillsRecord', card], ['#SkillsVersion', version], ['#SkillsRef', neighbor]]) {
    const withNames = (names) => ({ ...record, skills: record === card ? names.map((name, i) => ({ ...card.skills[i], name })) : names });
    for (const names of [['cli'], ['cli', 'review']]) assert.deepEqual(errors(definition, withNames(names)), []);
    for (const names of [[], ['cli', 'cli'], ['CLI'], ['123'], ['a--b'], ['x'.repeat(65)]]) {
      assert.ok(errors(definition, withNames(names)).length, `${definition} accepted ${JSON.stringify(names)}`);
    }
  }
  for (const ref of ['123--v0.2.0', 'pilot--v0.2.1', 'pilot--v0x2x0', 'bad--name--v0.2.0', 'X--v0.2.0', 'x'.repeat(65) + '--v0.2.0', 'pilot']) {
    assert.ok(errors('#SkillsVersion', { ...version, ref }).length, `accepted ${ref}`);
  }
});

test('only an embedded binary can declare a nonempty set of supported agents', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'hugs agents-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sample = join(root, 'record.json');
  const card = json(join(examples, 'example/skills/catalog/rocket/index.json'));
  const errors = (surface) => {
    writeFileSync(sample, JSON.stringify({ ...card, surface }));
    return vetFiles(cue, '#SkillsRecord', schemas, [sample], { cwd: root });
  };
  for (const agents of [undefined, ['codex'], ['claude-code', 'antigravity', 'codex']]) {
    assert.deepEqual(errors({ ...card.surface, agents }), []);
  }
  for (const agents of [null, [], ['other'], ['codex', 'codex'], 'codex', ['codex', 'unknown']]) {
    assert.ok(errors({ ...card.surface, agents }).length, `accepted ${JSON.stringify(agents)}`);
  }
  assert.ok(errors({ embedded: false, binary: null, agents: ['codex'], mcp: false }).length);
});
