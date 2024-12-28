// The family: the showcases its owner names in family.json, and their hugs.json as the lock took them. A showcase
// knows only its own site; the lock is how it finds the sites of its neighbours. A neighbour whose showcase is not in
// the lock is not drawn.

import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CheckError, REPOSITORY, vetter, vetRead } from './showcase.mjs';
import { CONTRACT, UPGRADES, admit } from './contract.mjs';
import { ruleOf } from './types/index.mjs';
import { VIEW_OF, VIEWS, hostOf } from './shell.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const HUGS = resolve(here, '..');
// The family of this repository: what a showcase builds with when it names no other lock.
export const FAMILY = join(HUGS, 'family.json');
export const LOCK = join(HUGS, 'family.lock.json');
// What the public repositories of a family say about themselves (take.mjs): a file of the family, next to its lock.
export const FACTS = 'family.facts.json';
// The facts next to a lock or a family.json; none when the family keeps none.
export function factsNear(path) {
  const file = join(dirname(resolve(path)), FACTS);
  return existsSync(file) ? readJson(file) : {};
}

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const readJson = (path) => {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch (error) { throw new CheckError(`${path}: is not JSON: ${error.message}`); }
};

// A file of the family as this contract reads it, vetted: one of an earlier contract with a way here is read as this
// one and named in warnings.
function readAs(vet, path, definition, warnings, upgrades) {
  const read = admit(readJson(path), definition, { upgrades });
  if (read.refusal) throw new CheckError(`${path}: ${read.refusal}`);
  let lifted = Boolean(read.warning);
  if (read.warning) warnings.push(`${path}: ${read.warning}`);
  // a lock holds the hugs.json of each showcase as it took it: each is read by its own number
  if (definition === '#Lock' && Array.isArray(read.document?.showcases)) {
    read.document = { ...read.document, showcases: read.document.showcases.map((entry) => {
      const config = admit(entry?.config, '#Showcase', { upgrades });
      if (config.refusal) throw new CheckError(`${path}: the hugs.json of ${entry.repository} ${config.refusal}`);
      if (!config.warning) return entry;
      lifted = true;
      warnings.push(`${path}: the hugs.json of ${entry.repository} ${config.warning}`);
      return { ...entry, config: config.document };
    }) };
  }
  const name = path.slice(dirname(path).length + 1);
  vetRead(vet, definition, dirname(path), [name], lifted ? new Map([[name, read.document]]) : new Map());
  return read.document;
}

// The lock at a path, and the family.json next to it when there is one: the name and the site of the family. The
// lock follows family.json, showcase by showcase; a lock that does not is taken again with lock.
export async function readFamily(lockPath = LOCK, { vet, upgrades = UPGRADES } = {}) {
  vet ??= await vetter();
  lockPath = resolve(lockPath);
  if (!existsSync(lockPath)) throw new CheckError(`${lockPath}: no lock of a family there`);
  const warnings = [];
  const lock = readAs(vet, lockPath, '#Lock', warnings, upgrades);
  const familyPath = join(dirname(lockPath), 'family.json');
  let family = null;
  if (existsSync(familyPath)) {
    family = readAs(vet, familyPath, '#Family', warnings, upgrades);
    const locked = lock.showcases.map((entry) => entry.repository);
    if (locked.join(' ') !== family.showcases.join(' ')) throw new CheckError(`${lockPath}: locks ${locked.join(', ') || 'nothing'}, and family.json names ${family.showcases.join(', ') || 'nothing'}: take the lock again with lock`);
  }
  return { lock, family, file: lockPath, warnings };
}

// A showcase of the family by its repository, or null.
export const memberOf = (family, repository) => family?.lock.showcases.find((entry) => same(entry.repository, repository)) || null;

// The showcases as the bar and the foot of a page name them: the family when the showcase is in it, else itself.
export function lineOf(family, self) {
  const own = { repository: self.repository, config: self.config };
  // the showcase itself stands in the bar as its own hugs.json says, whatever the lock took of it
  const members = memberOf(family, self.repository) ? family.lock.showcases.map((entry) => (same(entry.repository, self.repository) ? own : entry)) : [own];
  return members.map((entry) => ({ view: VIEW_OF[entry.config.type], href: `${entry.config.site}/`, host: hostOf(entry.config.site), what: VIEWS[VIEW_OF[entry.config.type]].what, current: same(entry.repository, self.repository), repository: entry.repository, type: entry.config.type }));
}

// The neighbours of a record, as the lock resolves them: the page and the commands of each channel of the same
// release into another showcase of the family. A link to the showcase itself is not drawn; a link to a showcase
// outside the lock, or of another type than the lock holds that showcase as, is not drawn and is named to warn (where:
// the file of the record). A showcase outside a family has no lock to hold its links against, and says nothing.
export function neighborsOf(record, family, self, { where = 'a record', warn = () => {} } = {}) {
  if (!memberOf(family, self.repository)) return [];
  const out = [];
  for (const ref of record.neighbors || []) {
    if (same(ref.showcase, self.repository)) continue;
    const member = memberOf(family, ref.showcase);
    if (!member) { warn(`${where}: links to ${ref.showcase}, which is not in the lock of the family; the link is not drawn`); continue; }
    if (member.config.type !== ref.type) { warn(`${where}: links to ${ref.showcase} as ${ref.type}, and the lock of the family holds it as ${member.config.type}; the link is not drawn`); continue; }
    const resolved = ruleOf(ref.type).neighbor(ref, { repository: member.repository, site: member.config.site, config: member.config });
    if (resolved) out.push({ type: ref.type, view: VIEW_OF[ref.type], showcase: member.repository, host: hostOf(member.config.site), tag: ref.tag, ...resolved, ref });
  }
  return out;
}

// The front door of a product on the site of the family: its key is the name of the repository of the project, and
// a product has one when a showcase of the family holds a card of it.
export function passportOf(record, family, self, neighbors = neighborsOf(record, family, self)) {
  if (!family?.family || !memberOf(family, self.repository)) return null;
  const carded = (self.config.type !== 'changelog' && record.type === self.config.type) || neighbors.some((entry) => ruleOf(entry.type).cards);
  return carded ? `${family.family.site}/${record.repository.split('/')[1]}/` : null;
}

// Takes the lock of a family: the hugs.json of every showcase of family.json, in its order, from the folder --from
// names or from the repository on GitHub. The lock is written only when it passes #Lock.
export async function lock({ family = FAMILY, from = {}, out = join(dirname(resolve(family)), 'family.lock.json'), fetcher = fetch, vet, upgrades = UPGRADES } = {}) {
  vet ??= await vetter();
  family = resolve(family);
  const warnings = [];
  const { showcases } = readAs(vet, family, '#Family', warnings, upgrades);
  for (const repository of Object.keys(from)) if (!showcases.some((entry) => same(entry, repository))) throw new CheckError(`--from ${repository}: not a showcase of ${family}`);
  const taken = [];
  for (const repository of showcases) {
    const folder = Object.entries(from).find(([name]) => same(name, repository))?.[1];
    let text;
    if (folder) {
      const path = join(folder, 'hugs.json');
      if (!existsSync(path)) throw new CheckError(`${path}: no hugs.json of ${repository}`);
      text = readFileSync(path, 'utf8');
    } else {
      const answer = await fetcher(`https://raw.githubusercontent.com/${repository}/HEAD/hugs.json`, { signal: AbortSignal.timeout(30_000) });
      if (!answer.ok) throw new CheckError(`${repository}: GitHub gives no hugs.json (${answer.status})`);
      text = await answer.text();
    }
    let parsed;
    try { parsed = JSON.parse(text); } catch (error) { throw new CheckError(`${repository}: hugs.json is not JSON: ${error.message}`); }
    // the lock holds each hugs.json as this contract reads it
    const read = admit(parsed, '#Showcase', { upgrades });
    if (read.refusal) throw new CheckError(`${repository}: hugs.json ${read.refusal}`);
    if (read.warning) warnings.push(`${repository}: hugs.json ${read.warning}`);
    // the bundles of a showcase of skills are its own business: its neighbours need only its type and site; any
    // other config is taken as it is, and #Lock refuses what it should not hold
    const { bundles, ...config } = read.document;
    taken.push({ repository, config: read.document?.type === 'skills' ? config : read.document });
  }
  const body = `${JSON.stringify({ schema: CONTRACT, showcases: taken }, null, 2)}\n`;
  const work = mkdtempSync(join(tmpdir(), 'hugs-lock-'));
  try {
    writeFileSync(join(work, 'family.lock.json'), body);
    vet('#Lock', work, ['family.lock.json']);
  } catch (error) {
    rmSync(work, { recursive: true, force: true });
    throw new CheckError(`the lock of ${family} does not pass #Lock: ${error.message.replace(/^[^:]*: /, '')}`);
  }
  writeFileSync(`${out}.tmp`, body);
  renameSync(`${out}.tmp`, out);
  rmSync(work, { recursive: true, force: true });
  return { out, showcases: taken, warnings };
}

export { REPOSITORY };
