// Vendored with schema/*.cue by the card publishers. No package dependencies.
import { execFileSync } from 'node:child_process';
import { constants, closeSync, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';

const file = '.github/hugs.json';
const limit = 4096;
const refuse = (reason) => { throw new Error(`${file}: ${reason}`); };
const path = /^[A-Za-z0-9_~-][A-Za-z0-9._~-]*(\/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*\/?$/;
const axis = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const plain = (value) => value && typeof value === 'object' && !Array.isArray(value);

export function directory(url) {
  if (typeof url !== 'string' || !/^https:\/\/[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]+)?([/?#][A-Za-z0-9._~:/?#@!$&()*+,;=%-]*)?$/.test(url)
    || !URL.canParse(url)) refuse('project.guides needs a valid project.url (HTTPS)');
  const base = new URL(url);
  base.search = base.hash = '';
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  return base;
}

export function resolveGuides({ url, guides }) {
  const base = directory(url);
  if (!plain(guides) || !Object.keys(guides).length) refuse('expected human and/or agent guide paths');
  return Object.fromEntries(Object.entries(guides).map(([key, value]) => {
    if (!['human', 'agent'].includes(key) || typeof value !== 'string' || !path.test(value)) refuse('expected simple relative human and/or agent guide paths');
    return [key, new URL(value, base).href];
  }));
}

// A missing file has no value. An empty file, null or unknown property is a mistake.
export function additions(project, topics = [], bytes) {
  const fields = {};
  const series = (topics ?? []).filter((t) => t.startsWith('series--')).map((t) => t.slice(8));
  if (series.length) {
    if (series.length !== 1 || !axis.test(series[0]) || !project.family || !axis.test(project.family))
      throw new Error('project.series needs one series--<slug> and one family--<slug> topic');
    fields.series = series[0];
  }
  if (bytes !== undefined) {
    if (bytes.length > limit) refuse('over 4096 bytes');
    let config;
    try { config = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
    catch { refuse('invalid UTF-8 JSON'); }
    if (!plain(config) || Object.keys(config).join() !== 'guides') refuse('expected only guides');
    resolveGuides({ ...project, guides: config.guides });
    fields.guides = config.guides;
  }
  return fields;
}

// Preview reports form errors alongside other diagnostics. Publishing fails
// closed instead. A local reader is called only after the axes are settled.
export function cardFields(project, topics, bytes, preview, diagnostics) {
  if (!preview) return additions(project, topics, bytes);
  try {
    return additions(project, topics, preview());
  } catch (error) {
    diagnostics.push({
      field: error.message.startsWith('project.series') ? 'project.series' : 'project.guides',
      class: 'form-error', code: 'invalid-declaration', detail: error.message,
    });
    return {};
  }
}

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
