import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { showcase, TYPES } from '../skills/hugs-it/scripts/showcase.mjs';
import { READER, readerOf } from '../skills/hugs-it/scripts/survey.mjs';
import { readers, checkReaders } from './replay.mjs';

const revision = 'a'.repeat(40);
const config = { hugs: 'b'.repeat(40), tag: 'v0.2.8', reader: 'c'.repeat(40), readerTag: 'v0.4.6' };
const source = (type) => new Map(showcase({
  type, ...config, site: 'https://example.org', marketplace: type === 'skills' ? 'sample' : undefined,
}).map(({ path, content }) => [path, content]));
const publisher = 'octomation/skills-action';
const cd = '.github/workflows/cd.docs.yml';
const ci = '.github/workflows/ci.yml';

for (const type of Object.keys(TYPES)) {
  test('the ' + type + ' starter declares a single reader for delivery', () => {
    const files = source(type);
    const { pin, hugs, mode } = readerOf(files, 'octomation/' + type + '-action');
    assert.equal(pin.sha, config.reader);
    assert.equal(hugs.sha, config.hugs);
    assert.equal(mode, type === 'skills' ? 'transition' : undefined);
    assert.throws(() => readerOf(files, 'unknown/other'));
  });
}

test('a detached, ambiguous or unpinned reader cannot certify an update', () => {
  for (const [path, from, to] of [
    [READER, config.reader, 'main'], [READER, 'command: vet', 'command: publish'],
    [READER, 'path: .', 'path: /tmp'], [READER, 'mode: transition', 'mode: other'],
    [READER, 'mode: transition', 'mode: transition\n    - run: echo injected'],
    [cd, 'uses: ./.github/actions/reader', 'run: echo uses: ./.github/actions/reader'],
    [cd, 'uses: ./.github/actions/reader', 'if: false\n        uses: ./.github/actions/reader'],
    [cd, 'needs: [ check ]', 'needs: [ other ]'],
    [ci, 'uses: ./.github/actions/reader', 'run: echo uses: ./.github/actions/reader'],
    [ci, 'uses: ./.github/actions/reader', 'if: false\n        uses: ./.github/actions/reader'],
    [ci, config.reader, revision], [ci, config.hugs, revision],
  ]) {
    const files = source('skills');
    assert.ok(files.get(path).includes(from), from);
    files.set(path, files.get(path).replace(from, to));
    assert.throws(() => readerOf(files, publisher), undefined, to);
  }
});

test('resolve both immutable releases from one showcase revision and reject a moved tag', async () => {
  const files = source('skills');
  let moved = false;
  const net = {
    async api(path) {
      if (path.endsWith('/commits/HEAD')) return { sha: revision };
      if (path.endsWith('/git/trees/' + revision + '?recursive=1')) return { truncated: false, tree: [...files.keys()].map((path) => ({ path, mode: '100644' })) };
      const hugs = path.startsWith('/repos/octolab/hugs/');
      const tag = hugs ? config.tag : config.readerTag;
      if (path.endsWith('/releases/tags/' + tag)) return { tag_name: tag, immutable: true, draft: false, prerelease: false };
      if (path.endsWith('/git/ref/tags/' + tag)) return { object: { type: 'tag', sha: revision } };
      assert.ok(path.endsWith('/git/tags/' + revision), path);
      return { tag, verification: { verified: true }, object: { type: 'commit', sha: moved ? revision : hugs ? config.hugs : config.reader } };
    },
    async raw(repo, sha, path) {
      assert.equal(repo, 'example/showcase');
      assert.equal(sha, revision);
      return files.get(path);
    },
  };
  const resolved = await readers(net, 'example/showcase', publisher);
  assert.equal(resolved.showcase, 'example/showcase');
  assert.equal(resolved.mode, 'transition');
  moved = true;
  await assert.rejects(readers(net, 'example/showcase', publisher), /mismatched/);
});

test('the authenticated reader lookup runs separately after the unprivileged build', () => {
  const action = readFileSync(new URL('../action.yml', import.meta.url), 'utf8');
  const build = action.split('    - name: Build the updated publisher\n')[1].split('    - name: ')[0];
  const replay = action.split('    - name: Replay against the showcase readers\n')[1].split('    - name: ')[0];
  assert.doesNotMatch(build, /inputs\.token|github\.token/);
  assert.ok(replay.includes('GITHUB_TOKEN: ${{ inputs.token }}'));
  assert.ok(replay.includes('node "$GITHUB_ACTION_PATH/hub/replay.mjs"'));
});

test('run only vet and check, with no workflow credentials or command files', (t) => {
  const previous = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = 'lookup-only';
  t.after(() => {
    if (previous === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = previous;
  });
  const dir = mkdtempSync(join(tmpdir(), 'два читателя '));
  try {
    const log = join(dir, 'results');
    const extract = ({ repository }, root) => {
      const path = repository === publisher ? 'dist/scripts' : 'hub';
      mkdirSync(join(root, path), { recursive: true });
      writeFileSync(join(root, path, repository === publisher ? 'action.mjs' : 'hugs.mjs'), `
        import { appendFileSync } from 'node:fs';
        import assert from 'node:assert/strict';
        const { INPUT_COMMAND, INPUT_MODE, INPUT_PATH, GITHUB_TOKEN, GH_TOKEN, GITHUB_OUTPUT } = process.env;
        assert.ok(!GITHUB_TOKEN && !GH_TOKEN && !GITHUB_OUTPUT);
        appendFileSync(${JSON.stringify(log)}, JSON.stringify(INPUT_COMMAND ? [INPUT_COMMAND, INPUT_MODE, INPUT_PATH] : process.argv.slice(2)) + '\\n');
      `);
    };
    checkReaders({ ...readerOf(source('skills'), publisher), showcase: 'example/showcase' }, [dir, dir], extract);
    assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line)), [
      ['vet', 'transition', '.'], ['vet', 'transition', '.'], ['check', '--root', dir, '--repository', 'example/showcase'],
    ]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
