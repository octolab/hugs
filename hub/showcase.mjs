import { resolveGuides } from './project.mjs';
// A showcase as Hugs reads it, and `check`: the configuration, the layout, every record against the contract, the
// files records name, the history of every card, the places of the cards. The steps run in this order and the first
// error stops: a showcase that fails is not built, and what is deployed stays.
//
//   1. hugs.json is there and passes #Showcase.
//   2. Nothing of the earlier contract is left: cards/, changelog/, hub.json, catalog.json, a record with link or
//      publisher. Such data is published again by an action of contract 1.
//   3. Every card, file of a version and record of the inventory passes the definition of its type and lies where
//      its key says; a number of the contract above 1 is refused by name.
//   4. The files a record names (icon, script, thumb, installer) are there.
//   5. A card with a tag has the file of that version, of the same commit; a repository has one card, unless its type
//      gives a repository several (install).
//   6. No card takes a path the site of its type writes for itself.
//
// The admission of publishers, the authorship of pushes and the agreement of a record with the inventory are not
// checked here: they are the showcase's own checks.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix, resolve } from 'node:path';
import { ensureCue, schemaDirectory, schemaFiles, vetFiles } from './cue.mjs';
import { CONTRACT, UPGRADES, admit } from './contract.mjs';
import { ruleOf } from './types/index.mjs';
import { nameOf } from './types/changelog.mjs';

// The contract this Hugs reads (contract.mjs): the package schema/ next to it.
export { CONTRACT };
export const SCHEMA_DIR = schemaDirectory();
const PACKAGE = schemaFiles(SCHEMA_DIR);
export const REPOSITORY = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
// The definitions of the records of each type.
const DEFINITION = { install: 'Install', brew: 'Brew', vanity: 'Vanity', skills: 'Skills', changelog: 'Changelog' };

// What check reports: a file of the showcase and what is wrong with it.
export class CheckError extends Error {}

// The relative paths of the files under a folder, sorted, with / between names.
export function walk(root, inside) {
  const base = join(root, inside);
  if (!existsSync(base) || !statSync(base).isDirectory()) return [];
  const out = [];
  const down = (rel) => {
    for (const name of readdirSync(join(root, rel)).sort()) {
      const path = posix.join(rel, name);
      if (statSync(join(root, path)).isDirectory()) down(path); else out.push(path);
    }
  };
  down(inside);
  return out;
}

const isFile = (path) => existsSync(path) && statSync(path).isFile();
// A PNG, by its signature and its header: the size a page gives the cards of social networks is read from there.
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const isPng = (path) => {
  const head = readFileSync(path).subarray(0, 24);
  return head.length === 24 && head.subarray(0, 8).equals(PNG) && head.toString('latin1', 12, 16) === 'IHDR' && head.readUInt32BE(16) > 0 && head.readUInt32BE(20) > 0;
};
const fail = (where, what) => { throw new CheckError(`${where}: ${what}`); };
const readJson = (root, rel) => {
  try { return JSON.parse(readFileSync(join(root, rel), 'utf8')); } catch (error) { return fail(rel, `is not JSON: ${error.message}`); }
};

// A vetter runs cue vet of the package on files of one definition. When they fail, it finds the first file that
// fails, in their order, and names it with what cue says.
export async function vetter() {
  const cue = await ensureCue();
  return (definition, root, files) => {
    const vet = (list) => vetFiles(cue, definition, PACKAGE, list.map((rel) => join(root, rel)));
    if (!vet(files).length) return;
    for (const rel of files) {
      const said = vet([rel]);
      if (said.length) fail(rel, `does not pass ${definition} of contract ${CONTRACT}:\n  ${said.slice(0, 12).join('\n  ')}`);
    }
    fail(files[0], `the files of ${definition} do not pass it together`);
  };
}

// Vets files of one definition: those read as they are from root, those read from an earlier contract (lifted: path →
// the document as this contract reads it) from a copy in a scratch folder, under the same paths.
export function vetRead(vet, definition, root, files, lifted = new Map()) {
  vet(definition, root, files.filter((rel) => !lifted.has(rel)));
  const moved = files.filter((rel) => lifted.has(rel));
  if (!moved.length) return;
  const scratch = mkdtempSync(join(tmpdir(), 'hugs-read-'));
  try {
    for (const rel of moved) { mkdirSync(dirname(join(scratch, rel)), { recursive: true }); writeFileSync(join(scratch, rel), `${JSON.stringify(lifted.get(rel), null, 2)}\n`); }
    vet(definition, scratch, moved);
  } catch (error) {
    // cue names the copy: the showcase names the file, as read from its earlier contract
    if (error instanceof CheckError) throw new CheckError(`${error.message.split(scratch).join(root)}\n  (as read from an earlier contract)`);
    throw error;
  } finally { rmSync(scratch, { recursive: true, force: true }); }
}

// The earlier contract, by the layout it left and the fields of its records.
const TRACES = [['cards', 'the folder of the cards of the earlier contract'], ['changelog', 'the folder of the announcements of the earlier contract'], ['hub.json', 'the configuration of the earlier contract'], ['catalog.json', 'the configuration of the earlier contract']];
const AGAIN = `data of the earlier contract; publish it again with an action of contract ${CONTRACT}`;

// Reads and checks the showcase at root, the repository named; returns it as the build reads it.
// upgrades: the steps between numbers of the contract (contract.mjs); a test gives its own.
export async function check(root, repository, { vet, upgrades = UPGRADES } = {}) {
  root = resolve(root);
  if (typeof repository !== 'string' || !REPOSITORY.test(repository)) fail('--repository', `${JSON.stringify(repository ?? null)} is not owner/repo: name the repository of the showcase`);
  vet ??= await vetter();

  // 1. the configuration
  if (!isFile(join(root, 'hugs.json'))) fail('hugs.json', 'is missing: a showcase names its type and its site in hugs.json at its root');
  // what the check says and does not refuse
  const warnings = [];
  // a document of an earlier contract with a way to this one is read as this one, and named
  const lifted = new Map();
  const take = (rel, document, definition) => {
    const read = admit(document, definition, { upgrades });
    if (read.refusal) fail(rel, read.refusal);
    if (read.warning) { warnings.push(`${rel}: ${read.warning}`); lifted.set(rel, read.document); }
    return read.document;
  };
  const config = take('hugs.json', readJson(root, 'hugs.json'), '#Showcase');
  vetRead(vet, '#Showcase', root, ['hugs.json'], lifted);
  const rule = ruleOf(config.type);
  const ctx = { repository, site: config.site, config };

  // 2. what the earlier contract left
  for (const [name, what] of TRACES) if (existsSync(join(root, name))) fail(name, `${what}: ${AGAIN}`);
  const records = [...walk(root, 'catalog'), ...walk(root, 'history')].filter((rel) => rel.endsWith('.json'));
  const read = new Map(records.map((rel) => [rel, readJson(root, rel)]));
  for (const [rel, record] of read) {
    for (const field of ['link', 'publisher']) if (record && typeof record === 'object' && Object.hasOwn(record, field)) fail(rel, `has the field ${field}: ${AGAIN}`);
  }

  // 3. every record against the contract, where its key says
  const T = DEFINITION[config.type];
  const cards = [];
  const versions = [];
  const announcements = [];
  const groups = new Map();
  const put = (definition, rel) => { if (!groups.has(definition)) groups.set(definition, []); groups.get(definition).push(rel); };
  if (!rule.cards && walk(root, 'catalog').length) fail('catalog', `a showcase of ${config.type} keeps no cards: its records are history/<project>/<day>-<key>.json`);
  for (const rel of records) {
    if (rel.startsWith('catalog/')) {
      if (posix.basename(rel) !== 'index.json') continue;
      put(`#${T}Record`, rel);
      cards.push({ key: posix.dirname(rel).slice('catalog/'.length), dir: join(root, posix.dirname(rel)), file: rel });
    } else {
      put(`#${T}Version`, rel);
      (rule.cards ? versions : announcements).push({ file: rel });
    }
  }
  const entries = config.type === 'vanity' ? walk(root, 'modules').filter((rel) => rel.endsWith('.json')) : [];
  const revoked = config.type === 'vanity' ? walk(root, 'revoked').filter((rel) => rel.endsWith('.json')) : [];
  for (const rel of entries) { read.set(rel, readJson(root, rel)); put('#VanityEntry', rel); }
  for (const rel of revoked) { read.set(rel, readJson(root, rel)); put('#VanityRevoked', rel); }
  for (const [definition, files] of groups) for (const rel of files) read.set(rel, take(rel, read.get(rel), definition));
  for (const [definition, files] of groups) vetRead(vet, definition, root, files, lifted);
  for (const card of cards) {
    card.record = read.get(card.file);
    if (card.record.project.guides) {
      try { card.guides = resolveGuides(card.record.project); }
      catch (error) { fail(card.file, error.message); }
    }
    if (card.record.project.name !== card.key) fail(card.file, `names the project ${card.record.project.name}, and lies under the key ${card.key}`);
  }
  for (const entry of versions) {
    entry.version = read.get(entry.file);
    entry.key = posix.dirname(entry.file).slice('history/'.length);
    if (rule.type === 'skills' && entry.version.ref !== null) {
      const expected = `${entry.key}--${entry.version.tag}`;
      if (entry.version.ref !== expected) fail(entry.file, `names ref ${entry.version.ref}, expected ${expected}`);
    }
    if (posix.basename(entry.file) !== `${entry.version.tag}.json`) fail(entry.file, `is the file of ${entry.version.tag}, and a file of a version is named <tag>.json`);
  }
  for (const entry of announcements) {
    entry.record = read.get(entry.file);
    entry.project = posix.dirname(entry.file).slice('history/'.length);
    entry.name = nameOf(entry.record);
    if (entry.record.project.name !== entry.project) fail(entry.file, `is about the project ${entry.record.project.name}, and lies under ${entry.project}`);
    if (posix.basename(entry.file) !== `${entry.name}.json`) fail(entry.file, `is an announcement of ${entry.name}, and an announcement is named <day>-<key>.json`);
  }
  const modules = entries.map((rel) => ({ file: rel, entry: read.get(rel) }));
  for (const { file, entry } of modules) if (file !== `modules/${entry.module}.json`) fail(file, `is the entry of ${entry.module}, and lies at modules/<module path>.json`);
  const marks = revoked.map((rel) => ({ file: rel, mark: read.get(rel) }));
  for (const { file, mark } of marks) if (file !== `revoked/${mark.name}.json`) fail(file, `is the mark of ${mark.name}, and lies at revoked/<name>.json`);

  // 4. the files a record names
  for (const card of cards) {
    for (const field of ['icon', 'script', 'thumb']) {
      const name = card.record[field];
      if (typeof name === 'string' && !isFile(join(card.dir, name))) fail(card.file, `names the ${field} ${name}, and catalog/${card.key}/${name} is not there`);
    }
    const thumb = card.record.thumb;
    if (typeof thumb === 'string' && !isPng(join(card.dir, thumb))) fail(card.file, `names the thumb ${thumb}, and catalog/${card.key}/${thumb} is not a PNG`);
  }
  for (const entry of versions) {
    const installer = entry.version.installer;
    if (typeof installer === 'string' && !isFile(join(root, installer))) fail(entry.file, `names the installer ${installer}, and it is not there`);
    // a version keeps its own installer: the script of its card, or one the history of its card keeps
    if (typeof installer === 'string' && !installer.startsWith(`catalog/${entry.key}/`) && !installer.startsWith(`history/${entry.key}/`)) fail(entry.file, `names the installer ${installer}, which is not of the card ${entry.key}`);
  }
  for (const entry of announcements) {
    const thumb = entry.record.thumb;
    if (typeof thumb === 'string' && !isFile(join(root, 'history', entry.project, thumb))) fail(entry.file, `names the picture ${thumb}, and history/${entry.project}/${thumb} is not there`);
    if (typeof thumb === 'string' && !isPng(join(root, 'history', entry.project, thumb))) fail(entry.file, `names the picture ${thumb}, and history/${entry.project}/${thumb} is not a PNG`);
  }

  // 5. the history of every card, and one card a repository where the type says so
  const byKey = new Map();
  for (const entry of versions) { if (!byKey.has(entry.key)) byKey.set(entry.key, []); byKey.get(entry.key).push(entry.version); }
  const owners = new Map();
  for (const card of cards) {
    const { tag, sha, repository_id: id } = card.record;
    card.versions = byKey.get(card.key) || [];
    if (tag !== null) {
      const own = card.versions.find((version) => version.tag === tag);
      if (!own) fail(card.file, `is at ${tag}, and history/${card.key}/${tag}.json is not there`);
      if (own.sha !== sha) fail(card.file, `is at ${tag} of ${sha}, and history/${card.key}/${tag}.json names ${own.sha}`);
    }
    if (!rule.many && owners.has(id)) fail(card.file, `is a card of the repository ${id}, which has the card ${owners.get(id)} in this showcase: a repository has one card`);
    // cards of one repository_id that disagree on owner/repo (mid-transfer across builds) warn instead of stopping the build
    const first = owners.has(id) ? cards.find((other) => other.file === owners.get(id)) : null;
    if (first && first.record.repository !== card.record.repository) warnings.push(`${card.file}: names the repository ${id} ${card.record.repository}, and its card ${first.file} names it ${first.record.repository}`);
    if (!owners.has(id)) owners.set(id, card.file);
  }
  // a history without its card is read by nobody: the site serves none of it, and the check says so without refusing
  if (rule.cards) {
    const keys = cards.map((card) => card.key);
    const within = (key, card) => card === key || card.startsWith(`${key}/`) || key.startsWith(`${card}/`);
    // a folder is named once, at the first of its names that no card is in or under
    const orphanOf = (key) => { const parts = key.split('/'); for (let n = 1; n <= parts.length; n += 1) { const prefix = parts.slice(0, n).join('/'); if (!keys.some((card) => within(prefix, card))) return prefix; } return null; };
    const orphans = new Set(walk(root, 'history').map((rel) => posix.dirname(rel).slice('history/'.length)).filter(Boolean).map(orphanOf).filter(Boolean));
    for (const key of [...orphans].sort()) warnings.push(`history/${key}/: no card catalog/${key}/index.json reads it; the site serves none of it`);
  }

  // 6. the paths the site of the type writes for itself
  for (const card of cards) {
    if (rule.path(card.key, card.record, ctx) === null) fail(card.file, `is about ${card.record.module}, which is not under the host of ${config.site}`);
    for (const name of rule.takes(card.key, card.record, ctx)) if (rule.own.some((own) => own.toLowerCase() === name.toLowerCase())) fail(card.file, `would take ${name}, a path the site of ${config.type} writes for itself`);
  }

  return { root, repository, config, rule, ctx, cards, versions, announcements, modules, revoked: marks, warnings };
}
