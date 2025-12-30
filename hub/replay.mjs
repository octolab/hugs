// Resolve the two readers from a single revision of the showcase. Never
// execute a workflow, composite or script supplied by the showcase.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { github, readerOf, READER } from '../skills/hugs-it/scripts/survey.mjs';
import { verifyRelease } from './sync.mjs';

export async function readers(net, showcase, publisher) {
  assert.match(showcase, /^[\w-]+\/[\w.-]+$/);
  assert.match(publisher, /^[\w-]+\/[\w.-]+$/);
  const repo = '/repos/' + showcase;
  const { sha } = await net.api(repo + '/commits/HEAD');
  assert.match(sha, /^[a-f0-9]{40}$/);
  const tree = await net.api(repo + '/git/trees/' + sha + '?recursive=1');
  assert.equal(tree.truncated, false, 'incomplete showcase tree');
  const files = new Map();
  for (const { path, mode } of tree.tree) {
    if (!(path === READER || path === READER.slice(0, -3) + 'yaml' || /^\.github\/workflows\/[^/]+\.ya?ml$/.test(path))) continue;
    assert.match(path, /^[\w./-]+$/, 'unsupported workflow path: ' + path);
    assert.equal(mode, '100644', 'expected a regular file: ' + path);
    const text = await net.raw(showcase, sha, path);
    assert.ok(text, 'missing ' + path);
    files.set(path, text);
  }
  const { pin, hugs, mode } = readerOf(files, publisher);
  await Promise.all([verifyRelease(net.api, pin, publisher), verifyRelease(net.api, hugs)]);
  console.log('Read ' + showcase + '@' + sha + ' with ' + publisher + '@' + pin.sha + ' and Hugs@' + hugs.sha);
  return { showcase, pin, hugs, mode };
}

// Download only the two verified public releases. Neither reader receives
// the workflow token, command files or the publisher's node_modules.
function unpack({ repository, sha }, dir, env) {
  mkdirSync(dir);
  const input = execFileSync('curl', ['--disable', '--fail', '--silent', '--show-error', '--max-time', '120',
    'https://codeload.github.com/' + repository + '/tar.gz/' + sha], { env, maxBuffer: 64 * 1024 * 1024 });
  execFileSync('tar', ['-xz', '--strip-components=1', '-C', dir], { input, env });
}

export function checkReaders({ showcase, pin, hugs, mode }, roots, extract = unpack) {
  assert.ok(roots.length && roots.every(Boolean), 'expected a full showcase example');
  const work = mkdtempSync(join(tmpdir(), 'hugs-readers-'));
  const env = { PATH: process.env.PATH, HOME: work, RUNNER_TEMP: work, ...(process.env.CUE_BIN && { CUE_BIN: process.env.CUE_BIN }) };
  try {
    const action = join(work, 'publisher');
    const hub = join(work, 'hugs');
    extract(pin, action, env);
    extract(hugs, hub, env);
    for (const root of roots) {
      const cwd = resolve(root);
      execFileSync(process.execPath, [join(action, 'dist/scripts/action.mjs')], {
        cwd, stdio: 'inherit', env: { ...env, INPUT_COMMAND: 'vet', INPUT_PATH: '.', ...(mode && { INPUT_MODE: mode }) },
      });
    }
    // Additional roots exercise channel-specific cases, e.g. historical
    // records that do not constitute an entire site.
    execFileSync(process.execPath, [join(hub, 'hub/hugs.mjs'), 'check', '--root', resolve(roots[0]), '--repository', showcase],
      { cwd: work, env, stdio: 'inherit' });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [showcase, ...roots] = process.argv.slice(2);
  // This trusted step follows npm in the read-only job. Only its GitHub
  // requests need the token. Neither extracted release receives it.
  assert.ok(process.env.GITHUB_TOKEN, 'replay needs a read-only GitHub token');
  const pins = await readers(github({ token: process.env.GITHUB_TOKEN }), showcase, process.env.GITHUB_REPOSITORY);
  checkReaders(pins, roots);
}
