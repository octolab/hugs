// The bundles of a showcase of skills: a plugin plugins/<bundle>/ per bundle that hugs.json declares, built from the
// skills its tools published as plugins/<tool>/. A tool knows nothing of the bundles; a bundle is a copy, and the
// showcase rebuilds it when a source changes.
//
//   node hub/hugs.mjs bundle --root <dir> --repository <owner/repo> [--mode write|check|plan] [--plan <file>]
//
// One function, desired, computes what every bundle and the marketplace should hold from hugs.json, plugins/ and
// .claude-plugin/marketplace.json. write puts that into the showcase, check refuses when the showcase differs from it,
// and plan, after write, gives the difference from the commit of the checkout as one JSON for a commit.
//
// A bundle plugins/<bundle>/:
//   .antigravity-plugin/plugin.json and .claude-plugin/plugin.json share one versionless description
//   skills/<key>/               a byte copy of plugins/<plugin>/skills/<skill>/; when the key is not the name of the
//                               skill, only the value of name in the frontmatter of SKILL.md is replaced
//   skills/<bundle>/SKILL.md    the index: what the bundle holds
//   README.md                   how to install it, what it holds and why it is built so
//   bundle.json                 the builder, and for every skill its source and the digests of the source and the copy
// A bundle carries no date, no version of a source and no commit: it changes only with the bytes of a source, the
// declaration or the texts of Hugs. A difference only in the builder is no difference.

import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { CheckError, REPOSITORY, vetter, vetRead } from './showcase.mjs';
import { UPGRADES, admit } from './contract.mjs';
import { BUILDER } from './release.mjs';
import { PLUGIN_METHODS, installOf } from './types/skills.mjs';

export const MODES = ['write', 'check', 'plan'];
export const MARKETPLACE = '.claude-plugin/marketplace.json';
// The format of bundle.json.
const SCHEMA = 1;
const fail = (where, what) => { throw new CheckError(`${where}: ${what}`); };
const format = (value) => `${JSON.stringify(value, null, 2)}\n`;
// A value YAML reads as the very string: a JSON string is a YAML string in double quotes.
const quoted = (text) => JSON.stringify(text);

// --- the digest -------------------------------------------------------------------------------------------------------

// octolab-skill-sha256-v1 of a skill: the files of its folder in the byte order of their paths, each as its path, a
// zero byte, its length in decimal, a zero byte and its bytes. Folders count only by the files in them.
export function digestOf(files) {
  const h = createHash('sha256');
  for (const rel of [...files.keys()].sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))) {
    const bytes = files.get(rel);
    h.update(rel).update('\0').update(String(bytes.length)).update('\0').update(bytes);
  }
  return `sha256:${h.digest('hex')}`;
}

// The files under a folder, path → bytes, with / between names; a link or anything but a folder or a file is refused
// (where: how to name the folder).
export function filesOf(dir, where) {
  const files = new Map();
  const down = (abs, rel) => {
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      const path = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) fail(`${where}/${path}`, 'is a symbolic link: a skill of a bundle is a folder of plain files');
      if (entry.isDirectory()) down(join(abs, entry.name), path);
      else if (entry.isFile()) files.set(path, readFileSync(join(abs, entry.name)));
      else fail(`${where}/${path}`, 'is not a plain file: a skill of a bundle is a folder of plain files');
    }
  };
  down(dir, '');
  return files;
}

// What stands at a path, without following a link: 'folder', 'file', 'link', 'other' or null.
const standing = (path) => {
  let stat;
  try { stat = lstatSync(path); } catch { return null; }
  return stat.isSymbolicLink() ? 'link' : stat.isDirectory() ? 'folder' : stat.isFile() ? 'file' : 'other';
};

// --- the frontmatter --------------------------------------------------------------------------------------------------

// The lines of SKILL.md as publish of skills-action splits them (on \n, a \r right before it dropped): where each
// starts and ends in the bytes, and its text read as UTF-8, as publish reads it.
function linesOf(bytes) {
  const out = [];
  for (let at = 0; at < bytes.length;) {
    const nl = bytes.indexOf(0x0a, at);
    const stop = nl < 0 ? bytes.length : nl;
    const end = nl >= 0 && stop > at && bytes[stop - 1] === 0x0d ? stop - 1 : stop;
    out.push({ start: at, end, text: bytes.subarray(at, end).toString('utf8') });
    at = nl < 0 ? bytes.length : nl + 1;
  }
  return out;
}

function frontmatterOf(source, where) {
  const lines = linesOf(Buffer.isBuffer(source) ? source : Buffer.from(source, 'utf8'));
  if (lines[0]?.text !== '---') fail(where, 'has no frontmatter: it starts with a --- line');
  const close = lines.findIndex((line, index) => index > 0 && line.text === '---');
  if (close < 0) fail(where, 'has no closing --- line of its frontmatter');
  return { lines, close };
}

// agy 1.6.5 loads 24,000 UTF-8 bytes between the first and last non-whitespace characters.
// Count the original line endings. JavaScript trim() would also discard a leading or trailing U+FEFF.
function checkBody(bytes, where) {
  if (!bytes) fail(where, 'is missing');
  if (!isUtf8(bytes)) fail(where, 'is not UTF-8');
  const { lines, close } = frontmatterOf(bytes, where);
  const body = bytes.subarray(lines[close].end).toString('utf8');
  const size = Buffer.byteLength(body.match(/\P{White_Space}(?:.*\P{White_Space})?/su)?.[0] ?? '');
  if (size > 24000) fail(where, `the body is ${size} UTF-8 bytes, above the Antigravity limit of 24000`);
}

// A top-level field of the frontmatter of a SKILL.md, read as publish of skills-action reads it
// (schema/frontmatter.mjs there): a line `key:`, one or more spaces, and the rest of the line; the rest is a block
// scalar when it is exactly > >- | or |-, its lines indented by two characters of white space (white space as
// String.prototype.trim knows it); otherwise it is the value with the white space at its ends trimmed, plain, in
// double quotes (read as JSON) or in single quotes ('' for a quote). Its value, and the span of the value in the bytes:
// from its first byte to its last, the white space at its ends left out, for a block from the indicator to the end
// of its last line that is not blank. Offsets are bytes of the source, so a byte that is no UTF-8 outside the span
// stays as it is. null when the field is not there. source: a Buffer or a string.
const blank = (text) => text.trim() === '';
const indent = (text) => text.length - text.trimStart().length;
const bytesOf = (text) => Buffer.byteLength(text, 'utf8');
export function fieldOf(source, key, where = 'SKILL.md') {
  const { lines, close } = frontmatterOf(source, where);
  let found = null;
  for (let i = 1; i < close; i += 1) {
    const { text: line } = lines[i];
    // blank lines, comments, and the lines of a map or of a block of another key
    if (blank(line) || line.trimStart().startsWith('#') || indent(line) > 0) continue;
    const m = line.match(/^([A-Za-z0-9_.-]+):(?:([ ]+)(.*))?$/);
    if (!m) fail(where, `a line of the frontmatter it cannot read: ${line}`);
    if (m[1] !== key) continue;
    if (found) fail(where, `names ${key} twice in its frontmatter`);
    const rest = m[3] ?? '';
    // the key, its colon and the spaces after it are ASCII: one byte each
    const from = lines[i].start + m[1].length + 1 + (m[2]?.length ?? 0);
    if (rest === '') fail(where, `${key} is not a string`);
    if (/^[>|]-?$/.test(rest)) {
      const body = [];
      let last = i;
      for (let j = i + 1; j < close && (blank(lines[j].text) || indent(lines[j].text) > 0); j += 1) {
        const content = lines[j].text;
        if (!blank(content)) {
          if (indent(content) !== 2) fail(where, `the block of ${key} is not indented by two characters`);
          last = j;
        }
        body.push(blank(content) ? '' : content.slice(2));
      }
      if (last === i) fail(where, `the block of ${key} is empty`);
      const kept = body.slice(0, last - i);
      let value = kept.join('\n');
      if (rest.startsWith('>')) {
        value = '';
        let empty = 0;
        for (const part of kept) {
          if (part === '') { empty += 1; continue; }
          if (value) value += empty ? '\n'.repeat(empty) : ' ';
          else if (empty) value += '\n'.repeat(empty);
          value += part;
          empty = 0;
        }
      }
      if (!rest.endsWith('-')) value += '\n';
      found = { value, start: from, end: lines[last].end };
      i = last;
      continue;
    }
    const raw = rest.trim();
    const start = from + bytesOf(rest.slice(0, rest.length - rest.trimStart().length));
    const end = lines[i].end - bytesOf(rest.slice(rest.trimEnd().length));
    let value = raw;
    if (raw.startsWith('"')) {
      if (!/^"(?:[^"\\]|\\.)*"$/.test(raw)) fail(where, `${key}: a string in double quotes that does not close`);
      value = JSON.parse(raw);
    } else if (raw.startsWith("'")) {
      if (!/^'(?:[^']|'')*'$/.test(raw)) fail(where, `${key}: a string in single quotes that does not close`);
      value = raw.slice(1, -1).replaceAll("''", "'");
    }
    found = { value, start, end };
  }
  return found;
}

// SKILL.md with the value of name replaced by the key, in double quotes: the bytes before and after the value are the
// bytes of the source. A string in gives a string out, a Buffer a Buffer.
export function renamed(source, key, where = 'SKILL.md') {
  const bytes = Buffer.isBuffer(source) ? source : Buffer.from(source, 'utf8');
  const name = fieldOf(bytes, 'name', where);
  if (!name) fail(where, 'has no name in its frontmatter');
  const out = Buffer.concat([bytes.subarray(0, name.start), Buffer.from(quoted(key)), bytes.subarray(name.end)]);
  if (fieldOf(out, 'name', where)?.value !== key) fail(where, `name cannot be replaced by ${key}: report it to Hugs`);
  return Buffer.isBuffer(source) ? out : out.toString('utf8');
}

// The first sentence of a description, on one line.
export function firstSentence(text) {
  const line = String(text).replace(/\s+/g, ' ').trim();
  return line.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? line;
}

// --- the files of a bundle --------------------------------------------------------------------------------------------

const cell = (text) => text.replaceAll('\\', '\\\\').replaceAll('|', '\\|');

function indexOf(name, description, members) {
  return [
    '---',
    `name: ${quoted(name)}`,
    `description: ${quoted(description)}`,
    '---',
    '',
    `# ${name}`,
    '',
    description,
    '',
    `This skill only tells what the bundle ${name} holds. Each skill below is a copy of the skill of a tool, under the name the bundle gives it.`,
    '',
    '| Skill | Copy of | What it does |',
    '| --- | --- | --- |',
    ...members.map((member) => `| \`${name}:${member.key}\` | \`${member.from}\` | ${cell(member.about)} |`),
    '',
  ].join('\n');
}

function readmeOf(name, description, members, { hub, marketplace }) {
  const methods = installOf(hub, marketplace, name, null);
  return [
    `# ${name}`,
    '',
    description,
    '',
    `Hugs builds this bundle from the skills published in ${hub}. The showcase rebuilds it when a source changes.`,
    '',
    '## Install',
    '',
    'Choose one method. For Antigravity, run the same command again to update the bundle.',
    '',
    ...methods.flatMap(({ id, command }) => [`### ${PLUGIN_METHODS[id].label}`, '', '```sh', command, '```', '']),
    '## Skills',
    '',
    '| Skill | Copy of | What it does |',
    '| --- | --- | --- |',
    `| \`${name}:${name}\` | — | The index: what the bundle holds. |`,
    ...members.map((member) => `| \`${name}:${member.key}\` | \`${member.from}\` | ${cell(member.about)} |`),
    '',
    '## Names',
    '',
    `Hugs copies each skill from \`plugins/<plugin>/skills/<skill>/\`. A renamed copy changes only \`name\` in the frontmatter of \`SKILL.md\`, so its instructions may still mention the original name. \`bundle.json\` records the source of each skill and the digests of both the source and the copy (octolab-skill-sha256-v1).`,
    '',
    '## Why an index skill',
    '',
    `The skill \`${name}:${name}\` lists the bundled skills. The [Agent Skills specification](https://agentskills.io/specification) requires only a name and description for each skill.`,
    '',
    '## Why there is no version',
    '',
    'The bundle follows its sources on `main`. Antigravity installs the plugin directory directly. Both plugin manifests and the marketplace entry omit the version. Claude Code tracks the marketplace commit, and Codex uses `local`. Run `npx skills add` again to pick up new skills with the skills CLI.',
    '',
  ].join('\n');
}

// --- the desired state ------------------------------------------------------------------------------------------------

const readJson = (root, rel) => {
  try { return JSON.parse(readFileSync(join(root, rel), 'utf8')); } catch (error) { return fail(rel, `is not JSON: ${error.message}`); }
};
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The first entry must agree with the primary path and digest.
// Only a single same-name skill may omit the map.
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const SKILL_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
function publishedOf(record, tool) {
  if (record?.schema !== 1 || record.tool !== tool || record.digest?.algorithm !== 'octolab-skill-sha256-v1') return null;
  const { value } = record.digest;
  if (typeof value !== 'string' || !DIGEST.test(value)) return null;
  const path = record.source?.path;
  if (record.skills === undefined) return path === `skills/${tool}` ? new Map([[tool, value]]) : null;
  if (!record.skills || typeof record.skills !== 'object' || Array.isArray(record.skills)) return null;
  const published = new Map();
  for (const [name, skill] of Object.entries(record.skills)) {
    if (name.length > 64 || /^[0-9]+$/.test(name) || !SKILL_NAME.test(name) || skill?.path !== `skills/${name}`) return null;
    if (typeof skill.digest !== 'string' || !DIGEST.test(skill.digest)) return null;
    if (!published.size && (path !== skill.path || value !== skill.digest)) return null;
    published.set(name, skill.digest);
  }
  return published.size ? published : null;
}

// The paths the command reads and writes stand as plain folders and files, never as links: a link would take the
// reads, the writes and a removal elsewhere. Checked before anything is computed.
function guarded(root) {
  for (const [rel, want] of [['plugins', 'folder'], ['.claude-plugin', 'folder'], [MARKETPLACE, 'file']]) {
    const stands = standing(join(root, rel));
    if (stands === null && rel === 'plugins') continue;
    if (stands === null) fail(rel, 'is missing: a showcase of skills keeps its marketplace there');
    if (stands !== want) fail(rel, `is ${stands === 'link' ? 'a symbolic link' : `not a ${want}`}: bundle reads and writes it only as a plain ${want}`);
  }
}

// Every folder from root down to rel is a plain folder, no link among them.
const plainFolder = (root, rel) => rel.split('/').every((_, n, parts) => standing(join(root, ...parts.slice(0, n + 1))) === 'folder');

// What a folder plugins/<name> is, by what stands there, in the working tree or in the tree of a commit, each as
// 'folder', 'file', 'link', 'other' or null (standing): nothing there is free; a link is a link; a folder with
// provenance.json, whatever it is, is a tool; a folder with bundle.json as a plain file and no provenance.json is a
// bundle; anything else is other. The one rule of what a bundle owns, for write, check and plan alike.
export function ownerOf({ self, bundle, provenance }) {
  if (self === null) return 'free';
  if (self === 'link') return 'link';
  if (self !== 'folder') return 'other';
  if (provenance !== null) return 'tool';
  return bundle === 'file' ? 'bundle' : 'other';
}

// A folder of plugins/ a bundle may be: a name that starts with a dot is no plugin (the work folders of a write are
// named so). The same rule for the working tree and the tree of a commit.
const eligible = (name) => !name.startsWith('.');

// The folders of plugins/ by what they are (ownerOf), eligible ones only.
function foldersOf(root) {
  const dir = join(root, 'plugins');
  if (standing(dir) !== 'folder') return [];
  return readdirSync(dir).filter(eligible).sort().map((name) => {
    const at = join(dir, name);
    const self = standing(at);
    const inside = (file) => (self === 'folder' ? standing(join(at, file)) : null);
    return { name, kind: ownerOf({ self, bundle: inside('bundle.json'), provenance: inside('provenance.json') }) };
  });
}

// The files under plugins/<rel> as the showcase holds them; null when it holds none, or holds them under a link or
// with anything but plain files: such a folder differs from every desired one.
function heldOf(root, rel) {
  if (!plainFolder(root, `plugins/${rel}`)) return null;
  try { return filesOf(join(root, 'plugins', rel), `plugins/${rel}`); } catch (error) { if (error instanceof CheckError) return null; throw error; }
}

// What the showcase at root should hold: every declared bundle with its files, the bundles to remove, and the
// marketplace. config: hugs.json as checked. builder: what bundle.json names as its builder.
export function desired(root, config, { repository, builder = BUILDER } = {}) {
  root = resolve(root);
  if (config.type !== 'skills') fail('hugs.json', `a showcase of ${config.type} has no bundles: bundle runs on a showcase of skills`);
  guarded(root);
  const market = readJson(root, MARKETPLACE);
  if (!market || typeof market !== 'object' || Array.isArray(market) || !Array.isArray(market.plugins)) fail(MARKETPLACE, 'has no list plugins');
  const declared = config.bundles ?? {};
  const folders = foldersOf(root);
  const kindOf = (name) => folders.find((folder) => folder.name === name)?.kind ?? null;
  // a file system that ignores case takes plugins/Hugs for plugins/hugs: a name of hugs.json is the name of one
  // folder only, letter for letter
  for (const name of [...Object.keys(declared), ...Object.values(declared).flatMap((b) => Object.values(b.skills).map((from) => from.split(':')[0]))]) {
    const other = folders.find((folder) => folder.name !== name && folder.name.toLowerCase() === name.toLowerCase());
    if (other) fail(`plugins/${other.name}`, `differs from ${name} of hugs.json only in case: a file system that ignores case takes one for the other; rename the folder`);
  }
  const removed = folders.filter((folder) => folder.kind === 'bundle' && !Object.hasOwn(declared, folder.name)).map((folder) => folder.name);
  // a bundle, declared or to remove, owns the entry of its name and folder, and no other entry takes either
  for (const name of [...Object.keys(declared), ...removed]) {
    const own = `./plugins/${name}`;
    for (const entry of market.plugins) {
      if (entry?.name === name && entry?.source !== own) fail(MARKETPLACE, `the entry ${name} of ${JSON.stringify(entry.source)} takes the name of the bundle ${name}, whose entry is ${own}`);
      if (entry?.source === own && entry?.name !== name) fail(MARKETPLACE, `the entry ${JSON.stringify(entry?.name)} takes ${own}, the folder of the bundle ${name}`);
    }
  }
  const warnings = [];
  const hub = repository.toLowerCase();
  const bundles = [];
  for (const [name, { description, skills }] of Object.entries(declared)) {
    const at = `plugins/${name}`;
    const kind = kindOf(name);
    if (kind === 'tool') fail(at, `the bundle ${name} of hugs.json takes the name of a tool: plugins/${name}/provenance.json is there; name the bundle otherwise`);
    if (kind === 'link') fail(at, `is a symbolic link: the bundle ${name} is written only into a plain folder`);
    if (kind === 'other') fail(at, `the bundle ${name} of hugs.json would replace a folder that is not a bundle (no bundle.json): move it away`);
    if (Object.hasOwn(skills, name)) fail('hugs.json', `the bundle ${name} names a skill ${name}: that name is its index`);
    const previous = kind === 'bundle' ? (() => { try { return readJson(root, `${at}/bundle.json`); } catch { return null; } })() : null;
    const files = new Map();
    const record = {};
    const members = [];
    for (const [key, from] of Object.entries(skills)) {
      const [plugin, skill] = from.split(':');
      const tool = join(root, 'plugins', plugin);
      if (kindOf(plugin) === 'bundle' || plugin === name || Object.hasOwn(declared, plugin)) fail('hugs.json', `the bundle ${name} takes ${key} from ${from}, which is a bundle, not a tool`);
      const source = join(tool, 'skills', skill);
      for (const path of [tool, join(tool, 'skills'), source]) {
        const stands = standing(path);
        if (stands === null) break;
        if (stands !== 'folder') fail(posix.relative(root, path), 'is a symbolic link or not a folder: a source of a bundle is a folder of plain files');
      }
      // a tool revoked, or one without its record, is refused: a member leaves the bundle before its tool is revoked
      const gone = `the bundle ${name} takes ${key} from ${from}`;
      if (standing(tool) === null) fail('hugs.json', `${gone}, and plugins/${plugin}/ is not in the showcase: drop ${key} from the bundle first, then revoke the tool`);
      if (standing(join(tool, 'provenance.json')) !== 'file') fail(`plugins/${plugin}/provenance.json`, `is missing or not a plain file, and ${gone}: a source is a skill its tool published`);
      const published = publishedOf(readJson(root, `plugins/${plugin}/provenance.json`), plugin);
      if (!published) fail(`plugins/${plugin}/provenance.json`, `is not a record of the skills of ${plugin} as skills-action writes it, and ${gone}`);
      let copy;
      let entry;
      let about;
      if (published.has(skill)) {
        const where = `plugins/${plugin}/skills/${skill}`;
        if (standing(source) !== 'folder') fail(where, `is missing, and plugins/${plugin}/provenance.json lists it: the tool is not what it published`);
        const read = filesOf(source, where);
        const digest = digestOf(read);
        if (digest !== published.get(skill)) fail(where, `hashes to ${digest}, and plugins/${plugin}/provenance.json records ${published.get(skill)}: the source is not what its tool published`);
        if (!read.has('SKILL.md')) fail(where, 'has no SKILL.md');
        const text = read.get('SKILL.md');
        const own = fieldOf(text, 'name', `${where}/SKILL.md`);
        if (own?.value !== skill) fail(`${where}/SKILL.md`, `names the skill ${JSON.stringify(own?.value ?? null)}, and lies in skills/${skill}`);
        about = firstSentence(fieldOf(text, 'description', `${where}/SKILL.md`)?.value ?? '');
        copy = new Map(read);
        if (key !== skill) copy.set('SKILL.md', renamed(text, key, `${where}/SKILL.md`));
        entry = { from, source: digest, copy: digestOf(copy) };
      } else {
        // the tool was published again without that skill: the copy built before stays while it is still the one
        // bundle.json records
        const before = previous?.skills?.[key];
        const kept = heldOf(root, `${name}/skills/${key}`);
        if (!before || before.from !== from || !kept || digestOf(kept) !== before.copy) {
          fail('hugs.json', `${gone}, and plugins/${plugin}/provenance.json no longer lists ${skill}, and there is no copy of it built before: drop it from the bundle`);
        }
        warnings.push(`${at}: ${plugin} no longer publishes ${skill}; the bundle keeps the copy of ${key} built before. Drop it from the bundle`);
        copy = kept;
        entry = { from: before.from, source: before.source, copy: before.copy };
        const text = kept.get('SKILL.md') ?? Buffer.alloc(0);
        about = firstSentence((() => { try { return fieldOf(text, 'description')?.value ?? ''; } catch { return ''; } })());
      }
      checkBody(copy.get('SKILL.md'), `${at}/skills/${key}/SKILL.md (from ${from})`);
      for (const [rel, bytes] of copy) files.set(`skills/${key}/${rel}`, bytes);
      record[key] = entry;
      members.push({ key, from, about });
    }
    const index = Buffer.from(indexOf(name, description, members));
    checkBody(index, `${at}/skills/${name}/SKILL.md`);
    files.set(`skills/${name}/SKILL.md`, index);
    const manifest = Buffer.from(format({ name, description, ...(market.owner ? { author: market.owner } : {}) }));
    files.set('.antigravity-plugin/plugin.json', manifest);
    files.set('.claude-plugin/plugin.json', manifest);
    files.set('README.md', Buffer.from(readmeOf(name, description, members, { hub, marketplace: config.marketplace })));
    files.set('bundle.json', Buffer.from(format({ schema: SCHEMA, bundle: name, builder, skills: record })));
    bundles.push({ name, description, files });
  }
  const next = marketWith(market, bundles, removed);
  return { bundles, removed, marketplace: sameJson(next, market) ? null : Buffer.from(format(next)), warnings };
}

// The marketplace with the entries of the bundles after every other entry, in the order of hugs.json; an entry goes
// only as the very name and folder of a bundle, declared or removed.
function marketWith(market, bundles, removed) {
  const ours = new Set([...bundles.map((b) => b.name), ...removed]);
  const plugins = [...market.plugins.filter((entry) => !(ours.has(entry?.name) && entry?.source === `./plugins/${entry.name}`)), ...bundles.map((b) => ({ name: b.name, description: b.description, source: `./plugins/${b.name}` }))];
  return { ...market, plugins };
}

// --- the difference ---------------------------------------------------------------------------------------------------

// bundle.json with its builder left out: a bundle that differs only there is the same bundle.
const BUILDER_LINE = /^ {2}"builder": "[^"\n]*",$/m;
const unbuilt = (bytes) => bytes.toString('utf8').replace(BUILDER_LINE, '  "builder": "",');

function sameFiles(held, files) {
  if (!held || held.size !== files.size) return false;
  for (const [rel, bytes] of files) {
    const other = held.get(rel);
    if (!other) return false;
    if (rel === 'bundle.json' ? unbuilt(other) !== unbuilt(bytes) : !other.equals(bytes)) return false;
  }
  return true;
}

// What write would change: the bundles to write, the bundles to remove, and whether the marketplace changes.
export function differenceOf(root, state) {
  root = resolve(root);
  const changed = state.bundles.filter((b) => !sameFiles(heldOf(root, b.name), b.files)).map((b) => b.name);
  return { changed, removed: state.removed, marketplace: state.marketplace !== null };
}

// What the folder at a path of the working tree is, right before it is replaced or removed: what the file system
// resolves the path to, whatever the case of its letters.
const ownerAt = (dir) => {
  const self = standing(dir);
  return ownerOf({ self, bundle: self === 'folder' ? standing(join(dir, 'bundle.json')) : null, provenance: self === 'folder' ? standing(join(dir, 'provenance.json')) : null });
};

// Puts the desired state into the showcase. A bundle is written whole into a fresh folder of this run beside it, each
// file created anew, then put in its place; the marketplace likewise through a fresh folder. A run removes only what
// it created, and the folders it replaces or removes are plain folders (guarded, foldersOf).
export function apply(root, state, difference) {
  root = resolve(root);
  guarded(root);
  const plugins = join(root, 'plugins');
  if (difference.changed.length && standing(plugins) === null) mkdirSync(plugins);
  for (const name of difference.changed) {
    const { files } = state.bundles.find((b) => b.name === name);
    const dir = join(plugins, name);
    const work = mkdtempSync(join(plugins, `.${name}.hugs-`));
    try {
      for (const [rel, bytes] of files) {
        mkdirSync(dirname(join(work, rel)), { recursive: true });
        writeFileSync(join(work, rel), bytes, { flag: 'wx' });
      }
      const owner = ownerAt(dir);
      if (owner !== 'free' && owner !== 'bundle') fail(`plugins/${name}`, `is ${owner === 'tool' ? 'a tool' : owner === 'link' ? 'a symbolic link' : 'no bundle'}: nothing is replaced`);
      rmSync(dir, { recursive: true, force: true });
      renameSync(work, dir);
    } catch (error) {
      rmSync(work, { recursive: true, force: true });
      throw error;
    }
  }
  for (const name of difference.removed) {
    if (ownerAt(join(plugins, name)) !== 'bundle') fail(`plugins/${name}`, 'is no longer a bundle: nothing is removed');
    rmSync(join(plugins, name), { recursive: true, force: true });
  }
  if (state.marketplace) {
    const work = mkdtempSync(join(root, '.claude-plugin', '.marketplace.hugs-'));
    try {
      writeFileSync(join(work, 'marketplace.json'), state.marketplace, { flag: 'wx' });
      renameSync(join(work, 'marketplace.json'), join(root, MARKETPLACE));
    } finally { rmSync(work, { recursive: true, force: true }); }
  }
}

// --- the plan of a commit ---------------------------------------------------------------------------------------------

const git = (cwd, args) => {
  const run = spawnSync('git', args, { cwd, encoding: 'buffer', maxBuffer: 1 << 30 });
  if (run.status !== 0) fail('git', `${args.join(' ')}: ${run.stderr.toString('utf8').trim() || `exit ${run.status}`}`);
  return run.stdout;
};
// What git says on one line, without its line end: every other character stays, a space too.
const line = (bytes) => bytes.toString('utf8').replace(/\n$/, '');
const list = (bytes) => bytes.toString('utf8').split('\0').filter(Boolean);
const byBytes = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));

// The difference of the written bundles from the commit of the checkout: the files are those of the bundles as write
// left them, verified against the desired state, and the marketplace; the commit is read from its tree, whatever the
// ignore rules of the repository say. The paths are those a bundle may touch: the folders of the bundles it declares
// and of the bundles that commit holds (bundle.json and no provenance.json), and the marketplace.
// { base, builder, bundles, additions: [{ path, contents }], deletions: [{ path }] }, the paths from the top of the
// repository, the contents in base64.
export function planOf(root, state, { builder = BUILDER } = {}) {
  root = resolve(root);
  const top = line(git(root, ['rev-parse', '--show-toplevel']));
  const prefix = line(git(root, ['rev-parse', '--show-prefix']));
  const base = line(git(top, ['rev-parse', 'HEAD']));
  const algorithm = line(git(top, ['rev-parse', '--show-object-format']));
  const blob = (bytes) => createHash(algorithm).update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  // the commit: path (from root) → its mode and object, and what stands at a path there, as standing says it
  const committed = new Map(list(git(top, ['ls-tree', '-r', '-z', '--full-tree', 'HEAD', '--', `${prefix}plugins/`, `${prefix}${MARKETPLACE}`]))
    .map((line) => { const tab = line.indexOf('\t'); const [mode, , object] = line.slice(0, tab).split(' '); return [line.slice(tab + 1).slice(prefix.length), { mode, object }]; }));
  const folders = new Set([...committed.keys()].flatMap((path) => path.split('/').slice(0, -1).map((_, n, parts) => parts.slice(0, n + 1).join('/'))));
  const REGULAR = new Set(['100644', '100755']);
  const stands = (path) => {
    const entry = committed.get(path);
    if (entry) return entry.mode === '120000' ? 'link' : REGULAR.has(entry.mode) ? 'file' : 'other';
    return folders.has(path) ? 'folder' : null;
  };
  const ownerIn = (name) => {
    const at = `plugins/${name}`;
    const self = stands(at);
    return ownerOf({ self, bundle: self === 'folder' ? stands(`${at}/bundle.json`) : null, provenance: self === 'folder' ? stands(`${at}/provenance.json`) : null });
  };
  // a declared bundle takes only a folder the commit leaves free or holds as a bundle
  for (const { name } of state.bundles) {
    const owner = ownerIn(name);
    if (owner !== 'free' && owner !== 'bundle') fail(`plugins/${name}`, `is ${owner === 'tool' ? 'a tool' : owner === 'link' ? 'a symbolic link' : 'no bundle'} in the commit ${base.slice(0, 12)}: the plan of the bundle ${name} would replace it`);
  }
  const was = [...new Set([...committed.keys()].map((path) => path.match(/^plugins\/([^/]+)\//)?.[1]).filter(Boolean))].filter((name) => eligible(name) && ownerIn(name) === 'bundle');
  const names = [...new Set([...state.bundles.map((b) => b.name), ...was])].sort();
  // the marketplace: the one of the commit with the entries of the bundles, declared and removed, and nothing else;
  // the working file is that one, or the plan is refused
  const held = committed.get(MARKETPLACE);
  if (!held || !REGULAR.has(held.mode)) fail(MARKETPLACE, `is not a plain file in the commit ${base.slice(0, 12)}`);
  let before;
  try { before = JSON.parse(git(top, ['cat-file', 'blob', held.object]).toString('utf8')); } catch (error) { fail(MARKETPLACE, `is not JSON in the commit ${base.slice(0, 12)}: ${error.message}`); }
  if (!before || typeof before !== 'object' || Array.isArray(before) || !Array.isArray(before.plugins)) fail(MARKETPLACE, `has no list plugins in the commit ${base.slice(0, 12)}`);
  const expected = marketWith(before, state.bundles, was.filter((name) => !state.bundles.some((b) => b.name === name)));
  if (!sameJson(readJson(root, MARKETPLACE), expected)) fail(MARKETPLACE, `differs from the one of the commit ${base.slice(0, 12)} with the entries of the bundles: a change of the marketplace other than the bundles is not the plan's to commit`);
  // the showcase after write: the files of every declared bundle, as verified, and the marketplace
  const now = new Map(sameJson(expected, before) ? [] : [[MARKETPLACE, Buffer.from(format(expected))]]);
  for (const { name, files } of state.bundles) {
    const held = heldOf(root, name);
    if (!sameFiles(held, files)) fail(`plugins/${name}`, 'is not the bundle write builds: report it to Hugs');
    for (const [rel, bytes] of held) now.set(`plugins/${name}/${rel}`, bytes);
  }
  const additions = [];
  const deletions = [];
  const touched = new Set();
  const bundleOf = (path) => path.match(/^plugins\/([^/]+)\//)?.[1];
  for (const path of [...now.keys()].sort(byBytes)) {
    const entry = committed.get(path);
    if (entry && REGULAR.has(entry.mode) && entry.object === blob(now.get(path))) continue;
    additions.push({ path: `${prefix}${path}`, contents: now.get(path).toString('base64') });
    if (bundleOf(path)) touched.add(bundleOf(path));
  }
  for (const path of [...committed.keys()].sort(byBytes)) {
    if (!names.includes(bundleOf(path)) || now.has(path)) continue;
    deletions.push({ path: `${prefix}${path}` });
    touched.add(bundleOf(path));
  }
  return { base, builder, bundles: [...touched].sort(), additions, deletions };
}

// --- the command ------------------------------------------------------------------------------------------------------

// Reads hugs.json as check does, and runs a mode: { mode, changed, removed, marketplace, warnings, plan }.
export async function bundle({ root, repository, mode = 'write', vet, upgrades = UPGRADES, builder = BUILDER } = {}) {
  root = resolve(root);
  if (typeof repository !== 'string' || !REPOSITORY.test(repository)) fail('--repository', `${JSON.stringify(repository ?? null)} is not owner/repo: name the repository of the showcase`);
  if (!MODES.includes(mode)) fail('--mode', `${mode} is not one of ${MODES.join(', ')}`);
  if (standing(join(root, 'hugs.json')) !== 'file') fail('hugs.json', 'is missing: a showcase names its type and its site in hugs.json at its root');
  vet ??= await vetter();
  const read = admit(readJson(root, 'hugs.json'), '#Showcase', { upgrades });
  if (read.refusal) fail('hugs.json', read.refusal);
  vetRead(vet, '#Showcase', root, ['hugs.json'], read.warning ? new Map([['hugs.json', read.document]]) : new Map());
  const warnings = read.warning ? [`hugs.json: ${read.warning}`] : [];
  const state = desired(root, read.document, { repository, builder });
  warnings.push(...state.warnings);
  const difference = differenceOf(root, state);
  const stale = difference.changed.length || difference.removed.length || difference.marketplace;
  const said = [
    ...difference.changed.map((name) => `plugins/${name}/ is not the bundle ${name} hugs.json and its sources give`),
    ...difference.removed.map((name) => `plugins/${name}/ is a bundle hugs.json no longer declares`),
    ...(difference.marketplace ? [`${MARKETPLACE} does not hold the entries of the bundles, after those of the tools`] : []),
  ];
  if (mode === 'check' && stale) fail(root, `the bundles are not built:\n  ${said.join('\n  ')}\n  run hugs bundle --mode write and commit what it writes`);
  if (mode === 'plan' && stale) fail(root, `plan runs after write, and the bundles are not written:\n  ${said.join('\n  ')}`);
  if (mode === 'write') apply(root, state, difference);
  const plan = mode === 'plan' ? planOf(root, state, { builder }) : null;
  return { mode, ...difference, warnings, plan, bundles: state.bundles.map((b) => b.name) };
}
