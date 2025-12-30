import { execFileSync } from 'node:child_process';
import { constants, closeSync, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';

import { file, limit, refuse } from './guides.mjs';

export { additions, DeclarationError, directory, resolveGuides } from './guides.mjs';
export function workingGuide(root) {
  const parent = join(root, '.github');
  const stat = lstatSync(parent, { throwIfNoEntry: false });
  if (!stat) return;
  if (!stat.isDirectory()) refuse('expected a regular .github directory');
  const entry = lstatSync(join(root, file), { throwIfNoEntry: false });
  if (!entry) return;
  if (!entry.isFile() || entry.size > limit) refuse('expected a regular file up to 4096 bytes');
  const fd = openSync(join(root, file), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const actual = fstatSync(fd);
    if (!actual.isFile() || actual.ino !== entry.ino || actual.dev !== entry.dev) refuse('file changed');
    const buf = Buffer.alloc(limit + 1);
    let n = 0;
    while (n < buf.length) {
      const read = readSync(fd, buf, n, buf.length - n);
      if (!read) break;
      n += read;
    }
    return buf.subarray(0, n);
  } finally { closeSync(fd); }
}

const oid = /^[a-f0-9]{40}$/;
export function committedGuide(root, commit) {
  if (!oid.test(commit)) refuse('expected a commit SHA');
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { maxBuffer: limit });
  const parent = git('ls-tree', commit, '--', '.github').toString();
  if (!parent) return;
  if (!parent.startsWith('040000 tree ')) refuse('expected a .github tree');
  const entry = git('ls-tree', commit, '--', file).toString();
  if (!entry) return;
  if (!/^100(644|755) blob /.test(entry)) refuse('expected a regular file');
  const spec = `${commit}:${file}`;
  if (Number(git('cat-file', '-s', spec)) > limit) refuse('over 4096 bytes');
  return git('cat-file', 'blob', spec);
}

// A 404 of the Contents API is ambiguous and a symlink can return its target.
// Only absence from a complete tree is evidence that a declaration is absent.
export async function remoteGuide(rest, repository, commit) {
  if (!oid.test(commit)) refuse('expected a commit SHA');
  const get = (suffix) => rest('GET', `/repos/${repository}/git/${suffix}`);
  let ref = commit;
  for (const name of file.split('/')) {
    const tree = await get(`trees/${ref}`);
    if (tree?.truncated !== false || !Array.isArray(tree.tree)) refuse('cannot verify tree');
    const entry = tree.tree.find((e) => e.path === name);
    if (!entry) return;
    if (!oid.test(entry.sha)) refuse('missing object ID');
    ref = entry.sha;
    if (name === '.github') {
      if (entry.mode !== '040000' || entry.type !== 'tree') refuse('expected a .github tree');
    } else if (!/^100(644|755)$/.test(entry.mode) || entry.type !== 'blob' || !Number.isInteger(entry.size) || entry.size < 0 || entry.size > limit) {
      refuse('expected a regular file up to 4096 bytes');
    } else {
      const blob = await get(`blobs/${ref}`);
      if (blob?.sha !== ref || blob.encoding !== 'base64' || typeof blob.content !== 'string') refuse('cannot verify blob');
      const bytes = Buffer.from(blob.content, 'base64');
      if (bytes.length !== entry.size) refuse('wrong blob size');
      return bytes;
    }
  }
}
