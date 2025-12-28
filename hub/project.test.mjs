import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { additions, resolveGuides, workingGuide, remoteGuide } from './project.mjs';

const template = { kind: 'template', url: 'https://example.org/rust?a#b', family: 'lab' };
const bytes = Buffer.from('{"guides":{"agent":"start/"}}');
test('optional additions are absent on an old release and independent of project kind', () => {
  assert.deepEqual(additions(template), {});
  assert.throws(() => additions({ kind: 'cli', url: null }, [], bytes), /project.url/);
  assert.deepEqual(additions({ kind: 'service', url: template.url }, [], bytes), { guides: { agent: 'start/' } });
  const extra = additions(template, ['series--starters'], bytes);
  assert.deepEqual(extra, { series: 'starters', guides: { agent: 'start/' } });
  assert.deepEqual(resolveGuides({ ...template, ...extra }), { agent: 'https://example.org/rust/start/' });
  for (const topics of [['series--'], ['series--x--y'], ['series--a', 'series--b']]) assert.throws(() => additions(template, topics));
  assert.throws(() => additions({ ...template, family: null }, ['series--x']));
  for (const invalid of ['', '{}', 'bad', 'null', '{"guides":{}}', '{"guides":{"human":"../x"}}', '{"guides":{"human":"x"},"extra":0}'])
    assert.throws(() => additions(template, [], Buffer.from(invalid)));
});

test('check reads a bounded ordinary file and refuses symlinks', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'guides-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = join(root, '.github');
  const path = join(folder, 'hugs.json');
  const read = () => workingGuide(root);
  assert.equal(read(), undefined);
  mkdirSync(folder);
  writeFileSync(path, bytes);
  assert.deepEqual(read(), bytes);
  writeFileSync(path, Buffer.alloc(4097));
  assert.throws(read);
  rmSync(path);
  symlinkSync('../other', path);
  assert.throws(read);
  rmSync(folder, { recursive: true });
  symlinkSync('.', folder);
  assert.throws(read);
});

test('publish requires complete trees, a regular blob and the resolved SHA', async () => {
  const sha = 'a'.repeat(40);
  const rest = (tree) => async (method, path) => {
    assert.equal(method, 'GET');
    assert.ok(path.startsWith('/repos/example/test/git/'));
    return tree.shift();
  };
  const read = (...steps) => remoteGuide(rest(steps), 'example/test', sha);
  const tree = (...tree) => ({ truncated: false, tree });
  const parent = tree({ path: '.github', mode: '040000', type: 'tree', sha });
  const child = (mode) => tree({ path: 'hugs.json', type: 'blob', mode, size: bytes.length, sha });
  assert.deepEqual(await read(parent, child('100644'), { sha, encoding: 'base64', content: bytes.toString('base64') }), bytes);
  assert.equal(await read(parent, tree()), undefined);
  for (const args of [[null], [{ truncated: true, tree: [] }], [parent, child('120000')], [parent, child('100644'), null]]) await assert.rejects(read(...args));
});

test('a committed guide is read from its tree and bounded before reading its blob', async (t) => {
  const { committedGuide } = await import('./project.mjs');
  const { execFileSync } = await import('node:child_process');
  const root = mkdtempSync(join(tmpdir(), 'guide-tree-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
  git('init', '-q');
  const path = join(root, '.github/hugs.json');
  mkdirSync(join(root, '.github'));
  const tree = () => { git('add', '--', '.github/hugs.json'); return git('write-tree'); };
  writeFileSync(path, bytes);
  const first = tree();
  writeFileSync(path, Buffer.alloc(4097));
  assert.throws(() => committedGuide(root, tree()), /4096 bytes/);
  rmSync(path);
  symlinkSync('../other', path);
  assert.throws(() => committedGuide(root, tree()), /regular file/);
  assert.deepEqual(committedGuide(root, first), bytes);
});

test('preview preserves diagnostics and null topics are absence', async () => {
  const { cardFields } = await import('./project.mjs');
  const diagnostics = [{ field: 'project.family' }];
  assert.deepEqual(additions(template, null), {});
  assert.deepEqual(cardFields(template, ['series--a', 'series--b'], undefined, () => bytes, diagnostics), {});
  assert.equal(diagnostics[1].field, 'project.series');
  assert.deepEqual(cardFields(template, [], undefined, () => Buffer.from('bad'), diagnostics), {});
  assert.equal(diagnostics[2].field, 'project.guides');
  assert.equal(diagnostics[0].field, 'project.family');
});
