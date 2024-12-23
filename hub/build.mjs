#!/usr/bin/env node
// Builds a site of the line into dist/ from release records.
//
//   node hub/build.mjs [--out dist] [--no-preview]
//   node hub/build.mjs --site changelog [--records <folder>] [--out dist]
//
// The site of Hugs is the landing, its semantic twins and the front door of every product. With the preview it also
// holds the five catalogs of the line on the kit, in folders next to the landing; deployed, each catalog lives on its
// own domain and the links leave for it. --site changelog builds the changelog alone, as the site of its own domain:
// --records names the folder that holds one folder per announcement (the copy under hub/records by default).

import { mkdirSync, writeFileSync, readFileSync, copyFileSync, rmSync, readdirSync, existsSync, realpathSync } from 'node:fs';
import { dirname, join, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHub, load } from './catalogs.mjs';
import { passports } from './passport.mjs';
import { buildLanding } from './landing.mjs';
import { loadChangelog, buildChangelog, canonicalOf, atHome, lineEdition, makerEdition } from './changelog.mjs';
import { verify } from './check.mjs';
import { HUBS, HUB_ORDER, SITE, known } from './shell.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const domainOf = (address) => address.replace(/^https:\/\/|\/$/g, '');

// The place among places that emptying the folder out would remove, or null. Paths are compared as they are on the
// disk, through every link: a folder named by another way is still that folder.
export function emptied(out, places) {
  // a path that is not there yet is its nearest folder that is, as on the disk, and the rest of its names
  const real = (path) => { const full = resolve(path); if (existsSync(full)) return realpathSync.native(full); const up = dirname(full); return up === full ? full : join(real(up), relative(up, full)); };
  const target = real(out);
  const within = (inner) => { const rel = relative(target, inner); return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)); };
  return places.map(real).find(within) ?? null;
}

// The catalogs of a copy that name no commit: read from a folder that was not a clean checkout of their repository.
export const unpinned = (snapshot) => Object.entries(snapshot?.catalogs || {}).filter(([, catalog]) => !catalog?.commit).map(([hub]) => hub);

// `unpinned: true` lets a test build the deployed site from a copy that is not deployable yet; no command line gives it.
export async function build({ out = join(repo, 'dist'), preview = true, site = 'hugs', records = join(here, 'records', 'changelog'), unpinned: allowUnpinned = false } = {}) {
  if (!['hugs', 'changelog'].includes(site)) throw new Error(`the site ${site} is not one this build knows: hugs, changelog`);
  // The build empties its folder first: a folder that holds the work, the build or the records is never one.
  const held = emptied(out, [process.cwd(), repo, records]);
  if (held) throw new Error(`the build will not write into ${resolve(out)}: emptying it would remove ${held}`);
  // The records are a copy with a date: the site says how old its facts are.
  const snapshotFile = join(here, 'records', 'snapshot.json');
  const snapshot = existsSync(snapshotFile) ? JSON.parse(readFileSync(snapshotFile, 'utf8')) : {};
  // A site is deployed from the catalogs as they are pushed: a copy taken from a working folder is for a preview.
  const loose = unpinned(snapshot);
  if (site === 'hugs' && !preview && !allowUnpinned && loose.length) throw new Error(`the copy of the records is not deployable: ${loose.join(', ')} ${loose.length === 1 ? 'has' : 'have'} no commit in records/snapshot.json, so the copy was taken from a folder and not from the pushed catalog; take it again with take.mjs from the repositories`);
  rmSync(out, { recursive: true, force: true });
  const written = [];
  const texts = new Map();
  const write = (path, text) => { const file = join(out, path); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); written.push(path); texts.set(path, text); };
  const copy = (from, path) => { const file = join(out, path); mkdirSync(dirname(file), { recursive: true }); copyFileSync(from, file); written.push(path); };

  for (const file of readdirSync(join(repo, 'kit'))) if (/\.(css|js)$/.test(file)) copy(join(repo, 'kit', file), `kit/${file}`);
  for (const file of readdirSync(join(repo, 'kit', 'art'))) if (/\.(webp|png)$/.test(file)) copy(join(repo, 'kit', 'art', file), `kit/art/${file}`);

  // What the repositories say about themselves, read from the GitHub API when the copy of the records was taken.
  const factsFile = join(here, 'records', 'repositories.json');
  const facts = existsSync(factsFile) ? JSON.parse(readFileSync(factsFile, 'utf8')) : {};

  // The records are read for every site: the landing and the front doors are built from them, and a catalog
  // names the front door of a product by them.
  const catalogs = Object.fromEntries(HUB_ORDER.map((hub) => [hub, load(join(here, 'records'), hub)]));
  const doors = passports(catalogs, facts.repositories || {});
  const doorOf = new Map(doors.map((product) => [product.repository, product.name]));
  const pictured = new Set(doors.filter((product) => product.icon).map((product) => product.repository));
  const passportId = (item) => (doorOf.has(item.repository) ? `${SITE}${doorOf.get(item.repository)}/` : null);

  // The changelog is one catalog with editions. The edition of the line is a site of its own; a preview also
  // builds a second one in a host's own layout, from the same records.
  const known = [lineEdition(HUB_ORDER.flatMap((hub) => catalogs[hub].map((item) => item.repository)).filter(Boolean)), makerEdition];
  const editions = known.filter((edition) => (site === 'hugs' && preview) || !edition.demo);
  // The second edition is a demonstration: the announcements it adds are test data, and only a preview reads them.
  const demo = site === 'hugs' && preview ? [join(here, 'fixtures', 'changelog')] : [];
  const announcements = atHome(loadChangelog(dirname(records), records, demo), known, editions);
  for (const entry of announcements) entry.canonical = canonicalOf(entry, editions);

  if (site === 'changelog') {
    // The changelog alone: it stands at the root of its own domain, and every other site of the line is an address.
    const built = buildChangelog({
      entries: announcements, edition: editions[0], editions, root: '', home: SITE,
      hubHref: (key) => `https://${HUBS[key].domain}/`,
      passportOf: (entry) => passportId(entry), passportId,
    });
    // a site without a page is not a site: an empty folder of records stops the build and leaves what is deployed
    if (!built.files.size) throw new Error(`the changelog has nothing to tell: ${records} holds no announcement of the line`);
    for (const [path, text] of built.files) write(path, text);
    for (const [from, path] of built.copies) copy(from, path);
  } else {
    // In a preview the catalogs live in folders next to the landing; deployed, each has its own domain.
    if (preview) for (const hub of HUB_ORDER) {
      const built = buildHub(hub, {
        items: catalogs[hub], root: '../../', home: '../../', facts: facts.repositories || {},
        hubHref: (key) => `../${key}/`, base: `https://${HUBS[hub].domain}/`, passportHref: (item) => (doorOf.has(item.repository) ? `../../${doorOf.get(item.repository)}/` : null),
        passportId: (item) => (doorOf.has(item.repository) ? `${SITE}${doorOf.get(item.repository)}/#app` : null),
        sharedIcon: (item) => (pictured.has(item.repository) ? `../../${doorOf.get(item.repository)}/icon.svg` : null),
      });
      for (const [path, text] of built.files) write(`preview/${hub}/${path}`, text);
      for (const [from, path] of built.copies) copy(from, `preview/${hub}/${path}`);
    }
    const places = { line: 'preview/changelog/', maker: 'preview/maker/' };
    if (preview) for (const edition of editions) {
      const depth = places[edition.id].split('/').length - 1; const root = '../'.repeat(depth);
      const built = buildChangelog({
        entries: announcements, edition, editions, root, home: root,
        hubHref: (key) => `${root}preview/${key}/`,
        passportOf: (entry) => (doorOf.has(entry.repository) ? `${root}${doorOf.get(entry.repository)}/` : null), passportId,
        editionHref: (id) => (places[id] ? `${root}${places[id]}` : null),
      });
      for (const [path, text] of built.files) write(`${places[edition.id]}${path}`, text);
      for (const [from, path] of built.copies) copy(from, `${places[edition.id]}${path}`);
    }
    const hubHref = (key) => (preview ? `preview/${key}/` : `https://${HUBS[key].domain}/`);
    const landing = buildLanding({ catalogs, preview, facts, snapshot, hubHref, announcements: announcements.filter((entry) => editions[0].holds(entry)) });
    for (const [path, text] of landing.files) write(path, text);
    for (const [from, path] of landing.copies) copy(from, path);
  }

  // The page, its twin and its record must say the same: a build that lets them drift is a failed build.
  const found = verify(texts, written);
  if (found.length) throw new Error(`the build does not agree with itself\n  - ${found.join('\n  - ')}`);
  write('.nojekyll', '');
  write('CNAME', `${site === 'changelog' ? HUBS.changelog.domain : domainOf(SITE)}\n`);
  return { out, written };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  known(args, { '--out': 1, '--site': 1, '--records': 1, '--no-preview': 0 }, '--out <folder>, --site <hugs|changelog>, --records <folder>, --no-preview');
  const { out, written } = await build({ out: resolve(value('--out', join(repo, 'dist'))), preview: !flag('--no-preview'), site: value('--site', 'hugs'), records: resolve(value('--records', join(here, 'records', 'changelog'))) });
  console.log(`built ${written.length} files into ${out}`);
}
