import { discover } from './discovery.mjs';
// Builds a site from the folders of showcases: the site of one showcase, of any type, or the site of a family.
//
// A showcase is read and checked first (showcase.mjs): its type and its site come from its hugs.json, its repository
// is given, and the sites of its neighbours come from the lock of a family. The site of a family is its landing and
// the front door of every product, built from the folders of all its showcases; the showcases themselves are not
// built there, the site links to them at their addresses.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { check, vetter, CheckError } from './showcase.mjs';
import { HUGS, LOCK, factsNear, readFamily } from './family.mjs';
import { itemsOf, contextOf, buildCatalog } from './catalogs.mjs';
import { announcementsOf, changelogContext, buildChangelog } from './changelog.mjs';
import { installInventory, olderOf, vanityInventory } from './inventory.mjs';
import { docsOf } from './types/vanity.mjs';
import { buildLanding } from './landing.mjs';
import { readNotes } from './notes.mjs';
import { verify } from './check.mjs';
import { VIEW_OF, VIEWS, hostOf, notFound } from './shell.mjs';

// What a showcase keeps as its input: the site of a showcase is never built into one of these folders of it.
export const INPUTS = ['hugs.json', 'catalog', 'history', 'dist', 'modules', 'revoked', 'Formula', 'Casks', 'plugins', '.claude-plugin', '.git', '.github'];

// The place among places that emptying the folder out would remove, or null. Paths are compared as they are on the
// disk, through every link: a folder named by another way is still that folder.
export function emptied(out, places) {
  // a path that is not there yet is its nearest folder that is, as on the disk, and the rest of its names
  const real = (path) => { const full = resolve(path); if (existsSync(full)) return realpathSync.native(full); const up = dirname(full); return up === full ? full : join(real(up), relative(up, full)); };
  const target = real(out);
  const within = (inner) => { const rel = relative(target, inner); return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)); };
  return places.map(real).find(within) ?? null;
}

// The input of a showcase the folder out would be written into, or null.
export function intoInput(out, root) {
  const rel = relative(resolve(root), resolve(out));
  if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return null;
  const first = rel.split(sep)[0];
  return INPUTS.includes(first) ? first : null;
}

const today = () => new Date().toISOString().slice(0, 10);

// The files of a site, gathered first and written only when the whole site is made and agrees with itself: a build
// that fails leaves the folder as it was.
function writer(out, keep) {
  const held = out ? emptied(out, keep) : null;
  if (held) throw new CheckError(`the build will not write into ${resolve(out)}: emptying it would remove ${held}`);
  const written = [];
  const texts = new Map();
  const copies = new Map();
  const paths = new Set();
  const parents = new Set();
  const claim = (path) => {
    const key = path.toLowerCase();
    const dirs = key.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'));
    if (paths.has(key) || parents.has(key) || dirs.some((dir) => paths.has(dir))) throw new CheckError(`${path}: two files of the site take this path`);
    dirs.forEach((dir) => parents.add(dir));
    paths.add(key);
    written.push(path);
  };
  const write = (path, text) => { claim(path); texts.set(path, text); };
  const copy = (from, path) => { claim(path); copies.set(path, from); };
  // the kit: styles, scripts and the art, under the folder the site keeps its own files in
  const kit = (prefix) => {
    copy(join(HUGS, 'docs/public/thumb.png'), `${prefix}kit/share.png`);
    for (const file of readdirSync(join(HUGS, 'kit'))) if (/\.(css|js)$/.test(file)) copy(join(HUGS, 'kit', file), `${prefix}kit/${file}`);
    for (const file of readdirSync(join(HUGS, 'kit', 'art'))) if (/\.(webp|png)$/.test(file)) copy(join(HUGS, 'kit', 'art', file), `${prefix}kit/art/${file}`);
  };
  const done = (site) => {
    // The page, its twin and its record must say the same: a build that lets them drift is a failed build.
    discover(texts, site, write);
    const found = verify(texts, written);
    if (found.length) throw new CheckError(`the build does not agree with itself\n  - ${found.join('\n  - ')}`);
    write('.nojekyll', '');
    write('CNAME', `${hostOf(site)}\n`);
    if (!out) return;
    rmSync(out, { recursive: true, force: true });
    for (const path of written) {
      const file = join(out, path);
      mkdirSync(dirname(file), { recursive: true });
      if (texts.has(path)) writeFileSync(file, texts.get(path)); else copyFileSync(copies.get(path), file);
    }
  };
  return { write, copy, kit, done, written, texts };
}

// "site address → SHA-256" of every file a build wrote.
export function manifestOf(out, site, written) {
  const sums = Object.fromEntries([...written].sort().map((path) => [`${site}/${path}`, createHash('sha256').update(readFileSync(join(out, path))).digest('hex')]));
  return `${JSON.stringify(sums, null, 2)}\n`;
}

// The site of one showcase. family: the path of a lock; without one, the lock of Hugs itself. dry: make the site and
// hold it against itself, and write nothing.
export async function buildShowcase({ root, repository, out, family = LOCK, manifest = null, facts, passports = null, dry = false, vet, upgrades } = {}) {
  // the facts of the repositories lie next to the lock of the family; a build works without them
  facts ??= factsNear(family);
  vet ??= await vetter();
  if (!out && !dry) throw new CheckError('--out names no folder to build into');
  if (dry) out = null;
  const show = await check(root, repository, { vet, upgrades });
  const input = out ? intoInput(out, root) : null;
  if (input) throw new CheckError(`the build will not write into ${resolve(out)}: it is inside ${input}, an input of the showcase`);
  const fam = await readFamily(family, { vet, upgrades });
  show.warnings.push(...fam.warnings);
  const site = show.config.site;
  const files = writer(out, [process.cwd(), HUGS, root]);
  if (show.config.type === 'changelog') {
    const entries = announcementsOf(show, fam, { facts, passports });
    // a changelog nothing was announced in yet is a showcase; it has no site to build
    if (dry && !entries.length) return { out, written: [], show };
    const ctx = changelogContext(show, fam, { facts });
    const built = buildChangelog(entries, ctx);
    files.kit('');
    files.write('404.html', notFound({ hub: ctx.view, host: ctx.host, line: ctx.line, home: ctx.home }));
    for (const [path, text] of built.files) files.write(path, text);
    for (const [from, path] of built.copies) files.copy(from, path);
  } else {
    const items = itemsOf(show, fam, { facts, passports });
    const ctx = contextOf(show, fam, { facts });
    let head = () => '';
    let inventory = { files: new Map(), copies: [] };
    if (show.config.type === 'vanity') {
      const pages = vanityInventory(show, ctx, new Set(['', ...items.map((item) => item.path)]));
      head = pages.head;
      // a revoked module keeps its import pages and is named nowhere on the index
      const revoked = new Set(show.revoked.map(({ mark }) => mark.module));
      const live = show.modules.map(({ entry }) => entry).filter((entry) => !revoked.has(entry.module));
      ctx.private = live.filter((entry) => entry.visibility !== 'public').map((entry) => entry.module).sort();
      // the module at the root of the host has its documentation on the index, with a card or without one
      ctx.rootDocs = live.some((entry) => entry.visibility === 'public' && entry.module === new URL(site).hostname) ? docsOf(new URL(site).hostname) : null;
      inventory = { files: pages.files, copies: [] };
    }
    if (show.config.type === 'install') {
      inventory = { files: new Map(), copies: installInventory(show) };
      ctx.older = olderOf(show).map((path) => ({ name: path, url: `${site}/${path.split('/').map(encodeURIComponent).join('/')}` }));
    }
    const built = buildCatalog(items, ctx, { head });
    files.kit(ctx.assets);
    files.write('404.html', notFound({ hub: ctx.view, assets: ctx.assets, host: ctx.host, line: ctx.line, home: ctx.home }));
    for (const [path, text] of [...built.files, ...inventory.files]) files.write(path, text);
    for (const [from, path] of [...built.copies, ...inventory.copies]) files.copy(from, path);
  }
  files.done(site);
  if (manifest && out) writeFileSync(manifest, manifestOf(out, site, files.written));
  return { out, written: files.written, show };
}

// The site of a family, from the folders of its showcases: from maps every showcase of the lock to its folder.
// notes: the release notes of Hugs, { dir, repository, thumb }, or null for a site without them.
export async function buildFamily({ out, from = {}, family = LOCK, facts, manifest = null, snapshot = today(), notes = null, vet, upgrades } = {}) {
  facts ??= factsNear(family);
  if (!out) throw new CheckError('--out names no folder to build into');
  // a note that would make a wrong page stops the build before any showcase is read
  const told = notes ? readNotes(notes) : null;
  vet ??= await vetter();
  const fam = await readFamily(family, { vet, upgrades });
  if (!fam.family) throw new CheckError(`${fam.file}: no family.json next to the lock: the site of a family takes its name and its site from there`);
  const folderOf = (repository) => Object.entries(from).find(([name]) => name.toLowerCase() === repository.toLowerCase())?.[1];
  for (const repository of Object.keys(from)) if (!fam.lock.showcases.some((entry) => entry.repository.toLowerCase() === repository.toLowerCase())) throw new CheckError(`--from ${repository}: not a showcase of ${fam.file}`);
  const members = []; const announcements = []; const roots = []; const warnings = [...fam.warnings];
  for (const entry of fam.lock.showcases) {
    const root = folderOf(entry.repository);
    if (!root) throw new CheckError(`${entry.repository}: no folder for this showcase of the family: name it with --from ${entry.repository}=<folder>`);
    const show = await check(root, entry.repository, { vet, upgrades });
    roots.push(root);
    if (show.config.type === 'changelog') announcements.push(...announcementsOf(show, fam, { facts }));
    else members.push({ repository: show.repository, type: show.config.type, view: VIEW_OF[show.config.type], site: show.config.site, host: hostOf(show.config.site), items: itemsOf(show, fam, { facts }) });
    // what the check said, and what reading the records against the lock added
    warnings.push(...show.warnings.map((line) => `${show.repository}: ${line}`));
  }
  const showcases = fam.lock.showcases.map((entry) => ({ repository: entry.repository, type: entry.config.type, view: VIEW_OF[entry.config.type], href: `${entry.config.site}/`, host: hostOf(entry.config.site), what: VIEWS[VIEW_OF[entry.config.type]].what }));
  const files = writer(out, [process.cwd(), HUGS, ...roots]);
  files.kit('');
  const landing = buildLanding({ members, showcases, family: fam.family, facts, announcements, snapshot, warnings, notes: told });
  for (const [path, text] of landing.files) files.write(path, text);
  files.write('404.html', notFound({ hub: 'hugs', host: hostOf(fam.family.site), line: showcases }));
  for (const [from_, path] of landing.copies) files.copy(from_, path);
  files.done(fam.family.site);
  if (manifest) writeFileSync(manifest, manifestOf(out, fam.family.site, files.written));
  return { out, written: files.written, products: landing.products, render: landing.render, warnings };
}
