#!/usr/bin/env node
// The survey of a family, read-only: for every showcase of family.json, its hugs.json against the lock of the
// family (bundles aside: the lock does not hold them), its ownership.yml and the guard of its deploy, the pins of
// octolab/hugs and of the actions in its workflows, its cards by profile and by written_by, and the publishers whose
// records an older action wrote. It writes nothing and changes nothing on GitHub.
//
//   node survey.mjs [--family <family.json>] [--from <owner/repo>=<dir> ...] [--offline] [--json]
//
// family.json is the one --family names, else ./family.json, else the family of octolab/hugs on GitHub. A showcase
// is read from the folder --from names, else from GitHub at its default branch: the tree through the API, the files
// from raw.githubusercontent.com. The token is GITHUB_TOKEN, else GH_TOKEN, else the one of `gh auth token`; without
// one public data is read anonymously, and a rate limit stops the survey with the time it resets. --offline reads
// nothing from the network: a showcase without --from is named as not read. With the network, the tags of Hugs and
// of every action pinned or named in written_by are read too, to tell the newest release and the tag of a commit.

import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export class SurveyError extends Error {}
const fail = (message) => { throw new SurveyError(message); };

export const HUGS = 'octolab/hugs';
// the first release of Hugs with command: guard
export const GUARD_SINCE = 'v0.2.0';
const ACTIONS = new Set(['install-action', 'brew-action', 'vanity-action', 'skills-action', 'changelog-action']);
const REPOSITORY = /^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/;
const SHA = /^[0-9a-f]{40}$/;
const TAG = /^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
// The action a step uses, `owner/repo[/path]@ref`: its repository as written and in lower case, the path, the ref;
// null for anything else (a local action, a container). The pins and the certification read uses: by it alone.
export function actionOf(value) {
  const m = String(value ?? '').match(/^([A-Za-z0-9-]+\/[A-Za-z0-9_.-]+)(\/[^@\s]*)?@([^\s'"#]+)$/);
  return m ? { repository: m[1], name: m[1].toLowerCase(), path: m[2] ?? null, ref: m[3] } : null;
}
const WRITER = /^([A-Za-z0-9-]+\/[A-Za-z0-9_.-]+)@(v[0-9]+\.[0-9]+\.[0-9]+)$/;
const SKIP = new Set(['.git', 'node_modules', '_site']);

// The order of release tags vX.Y.Z; anything else is older than every tag.
export function compare(a, b) {
  const pa = TAG.exec(a || '');
  const pb = TAG.exec(b || '');
  if (!pa || !pb) return (pa ? 1 : 0) - (pb ? 1 : 0);
  for (let i = 1; i <= 3; i++) if (Number(pa[i]) !== Number(pb[i])) return Number(pa[i]) - Number(pb[i]);
  return 0;
}
const newest = (tags) => tags.filter((tag) => TAG.test(tag)).sort(compare).at(-1) ?? null;
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const json = (text, where) => {
  try { return JSON.parse(text); } catch (error) { return fail(`${where}: is not JSON: ${error.message}`); }
};

// --- where the files come from ----------------------------------------------------------------------------------

function walk(dir, root = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, root, out);
    else if (entry.isFile()) out.push(relative(root, path).split(sep).join('/'));
  }
  return out;
}

// A checkout on disk.
export function localSource(dir) {
  const root = resolve(dir);
  if (!existsSync(root)) fail(`${root}: no such folder`);
  return {
    where: root,
    paths: async () => walk(root).sort(),
    read: async (path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null),
    // what stands at a path, never followed: null only when nothing does (ENOENT); any other error of lstat is
    // something there the survey cannot read, never a free place
    stands: async (path) => {
      let stat;
      try { stat = lstatSync(join(root, path)); } catch (error) { return error?.code === 'ENOENT' ? null : `something the survey cannot read (${error?.code ?? error?.message ?? error})`; }
      return stat.isSymbolicLink() ? 'a symbolic link' : stat.isDirectory() ? 'a folder' : 'a file';
    },
  };
}

// The token of the survey and where it came from: the environment, else gh, else none.
function tokenOf(env = process.env) {
  if (env.GITHUB_TOKEN) return { token: env.GITHUB_TOKEN, from: 'GITHUB_TOKEN' };
  if (env.GH_TOKEN) return { token: env.GH_TOKEN, from: 'GH_TOKEN' };
  const gh = spawnSync('gh', ['auth', 'token'], { encoding: 'utf8', timeout: 10_000 });
  return gh.status === 0 && gh.stdout.trim() ? { token: gh.stdout.trim(), from: 'gh auth token' } : { token: null, from: null };
}

// GitHub, read-only. A rate limit is an error that says when it resets; a token GitHub refuses is named; a missing
// file is null. raw.githubusercontent.com answers 404 to a token it refuses too, so a 404 of raw with a token asks
// the API whether the repository is there for that token.
export function github({ fetcher = fetch, ...given } = {}) {
  const { token, from } = Object.hasOwn(given, 'token') ? { token: given.token, from: given.from ?? 'the token' } : tokenOf();
  const headers = { 'user-agent': 'hugs-survey', ...(token ? { authorization: `Bearer ${token}` } : {}) };
  const limited = async (res, what) => {
    if (res.status !== 403 && res.status !== 429) return;
    const body = await res.text().catch(() => '');
    if (res.status === 403 && res.headers.get('x-ratelimit-remaining') !== '0' && !/rate limit/i.test(body)) return;
    const reset = Number(res.headers.get('x-ratelimit-reset'));
    const when = reset ? `; it resets at ${new Date(reset * 1000).toISOString()}` : '';
    fail(`${what}: GitHub refuses with a rate limit (${res.status})${when}; ${token ? 'wait for the reset' : 'set GITHUB_TOKEN or sign in with gh'}, then run the survey again`);
  };
  const get = async (url, what) => {
    let res;
    try { res = await fetcher(url, { headers, signal: AbortSignal.timeout(30_000) }); } catch (error) { return fail(`${what}: GitHub does not answer (${error.message}); run it again, or survey local checkouts with --from and --offline`); }
    await limited(res, what);
    return res;
  };
  const api = async (path) => {
    const res = await get(`https://api.github.com${path}`, `GET ${path}`);
    if (res.status === 404) return null;
    if (res.status === 401) fail(`GET ${path}: GitHub refuses the token of ${from} (401): renew it, or unset it to read public data anonymously`);
    if (!res.ok) fail(`GET ${path}: GitHub answers ${res.status}`);
    return res.json();
  };
  const raw = async (repository, ref, path) => {
    const res = await get(`https://raw.githubusercontent.com/${repository}/${ref}/${path}`, `${repository}/${path}`);
    if (res.status === 404) {
      if (token && !(await api(`/repos/${repository}`))) fail(`${repository}: GitHub knows no such repository, or the token of ${from} may not read it`);
      return null;
    }
    if (!res.ok) fail(`${repository}/${path}: GitHub answers ${res.status}`);
    return res.text();
  };
  return { api, raw };
}

// A showcase on GitHub at its default branch.
export function githubSource(net, repository) {
  let branch = null;
  let entries = new Map();
  return {
    where: `github.com/${repository}`,
    async paths() {
      const repo = await net.api(`/repos/${repository}`);
      if (!repo) fail(`${repository}: GitHub knows no such repository, or it is private and the token cannot read it`);
      branch = repo.default_branch;
      const tree = await net.api(`/repos/${repository}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
      if (!tree) fail(`${repository}: no tree at ${branch}`);
      if (tree.truncated) fail(`${repository}: the tree is too large to read through the API; survey a checkout with --from`);
      entries = new Map(tree.tree.map((entry) => [entry.path, entry]));
      return tree.tree.filter((entry) => entry.type === 'blob').map((entry) => entry.path).sort();
    },
    // what the tree holds at a path: a link is a blob of mode 120000
    async stands(path) {
      const entry = entries.get(path);
      if (!entry) return null;
      return entry.type === 'tree' ? 'a folder' : entry.type === 'commit' ? 'a submodule' : entry.mode === '120000' ? 'a symbolic link' : 'a file';
    },
    async read(path) {
      return net.raw(repository, branch ?? 'HEAD', path);
    },
  };
}

// Reads many files, a few at a time.
async function readAll(source, paths, width = 8) {
  const out = new Map();
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(width, paths.length) }, async () => {
    while (next < paths.length) {
      const path = paths[next++];
      out.set(path, await source.read(path));
    }
  }));
  return out;
}

// --- what a showcase says -----------------------------------------------------------------------------------------

// --- what the survey reads of a file of workflows -----------------------------------------------------------------
//
// A file of workflows, or of a local action, is read line by line only when its lines are the lines YAML reads: a
// line break is a line feed, or a carriage return right before one; no other line break of YAML (U+0085, U+2028,
// U+2029) and no byte order mark but at the start; outside the lines that are only a comment, no white space but
// the space (no tab, no space of Unicode such as U+00A0); and no backslash outside a block scalar, so no escape of a
// scalar in double quotes. A file that breaks one of these is unreadable for the survey as a whole: one finding
// names its first such line, every deploy in it is unreadable, and nothing in it is certified or pinned.
const ODD_SPACE = /[\t\v\f   -   　﻿]/;
// The header of a block scalar, `key: |` or `- key: >-`, and the column of its key: its content is the lines below
// indented further, and the blank lines among them.
const BLOCK = /^( *)((?:- +)*)(?:([A-Za-z0-9_.-]+) *: +)?[|>][1-9]?[+-]?[1-9]?(?: +#.*)?$/;

export function readFile(text) {
  const raw = String(text);
  const lineAt = (index) => raw.slice(0, index).split('\n').length;
  const bad = (index, why) => ({ bad: { line: lineAt(index), why } });
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '\r' && raw[i + 1] !== '\n') return bad(i, 'a carriage return without a line feed');
    if (c === '\u0085' || c === ' ' || c === ' ') return bad(i, 'a line break of Unicode');
    if (c === '﻿' && i > 0) return bad(i, 'a byte order mark inside the file');
  }
  const lines = raw.replace(/^﻿/, '').replaceAll('\r\n', '\n').split('\n');
  const block = new Map(); // the index of a line of block content: the key of its header
  for (let i = 0; i < lines.length; i++) {
    if (block.has(i)) continue;
    const header = lines[i].match(BLOCK);
    if (!header) continue;
    const column = header[1].length + header[2].length;
    for (let j = i + 1; j < lines.length && (lines[j].trim() === '' || lines[j].match(/^ */)[0].length > column); j++) block.set(j, header[3] ?? null);
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^ *#/.test(line) && !block.has(i)) continue;
    if (block.has(i) && /^ *#/.test(line)) continue;
    if (ODD_SPACE.test(line)) return { bad: { line: i + 1, why: 'white space other than the space' } };
    if (!block.has(i) && line.includes('\\')) return { bad: { line: i + 1, why: 'a backslash outside a block scalar' } };
  }
  return { lines, block };
}

// The pins of a file of workflows or of package.json: uses: with its version comment, a checkout of another
// repository at ref:, npx of github:<repo>#<ref> in a run: the survey reads, and a dependency on github:<repo>#<ref>.
// Only what runs counts: a comment pins nothing, of YAML or of the shell, nor does the text of a block scalar but
// the commands of a run:. A file unreadable for the survey (readFile) gives no pin.
export function pinsOf(path, text) {
  const pins = [];
  // the version a comment names: the YAML comment of the line, as valueOf gives it, or the comment of a shell command
  const version = (comment) => comment?.match(/^# *(v[0-9][^ ]*) *$/)?.[1] ?? null;
  const NPX = /github:([A-Za-z0-9-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?#([^\s"'#]+)/g;
  if (path === 'package.json') {
    String(text).split('\n').forEach((line, index) => {
      for (const m of line.matchAll(NPX)) pins.push({ repository: m[1], ref: m[2], tag: null, form: 'package.json', file: path, line: index + 1 });
    });
    return pins.map((pin) => ({ ...pin, sha: SHA.test(pin.ref) ? pin.ref : null, tag: TAG.test(pin.ref) ? pin.ref : null }));
  }
  const read = readFile(text);
  if (read.bad) return [];
  const { lines, block } = read;
  // the npx of a command: a shell comment runs nothing, and the comment after a command names its version
  const npx = (command, tag, index) => {
    if (/^ *#/.test(command)) return;
    // a comment of the shell, after the command
    const code = command.replace(/ +#.*$/, '');
    // the command runs npx: npx is its first word, after assignments of the environment and then exec, as bash
    // reads them (exec GH_TOKEN=x npx runs a command named GH_TOKEN=x)
    if (!/^ *(?:[A-Za-z_][A-Za-z0-9_]*=[^ ]* +)*(?:exec +)?npx +/.test(code)) return;
    for (const m of code.matchAll(NPX)) pins.push({ repository: m[1], ref: m[2], tag: tag ?? version(command.match(/ (#.*)$/)?.[1]), form: 'npx', file: path, line: index + 1 });
  };
  lines.forEach((line, index) => {
    if (/^ *#/.test(line)) return;
    if (block.has(index)) {
      if (block.get(index) === 'run') npx(line.trim(), null, index);
      return;
    }
    const at = { file: path, line: index + 1 };
    const keyed = (text, key) => {
      const raw = text.match(new RegExp(`^ *(?:- +)?${key}: +(.*)$`))?.[1];
      return raw === undefined || BLOCK.test(text) ? null : { value: scalarOf(raw), comment: valueOf(raw)?.comment ?? null };
    };
    const uses = keyed(line, 'uses');
    const used = actionOf(uses?.value);
    if (used) { pins.push({ repository: used.repository, ref: used.ref, tag: version(uses.comment), form: 'uses', ...at }); return; }
    const run = keyed(line, 'run');
    if (run) {
      if (run.value !== null) npx(run.value, version(run.comment), index);
      return;
    }
    const checkout = line.match(/^ *repository: /) && keyed(line, 'repository');
    if (checkout && REPOSITORY.test(checkout.value ?? '')) {
      for (let j = index + 1; j < Math.min(lines.length, index + 6); j++) {
        if (block.has(j)) break;
        const ref = /^ *ref: /.test(lines[j]) ? keyed(lines[j], 'ref') : null;
        if (ref?.value && /^[^\s'"#]+$/.test(ref.value)) { pins.push({ repository: checkout.value, ref: ref.value, tag: version(ref.comment), form: 'checkout', file: path, line: j + 1 }); break; }
        if (ref || /^ *- /.test(lines[j])) break;
      }
    }
  });
  return pins.map((pin) => ({ ...pin, sha: SHA.test(pin.ref) ? pin.ref : null, tag: pin.tag ?? (TAG.test(pin.ref) ? pin.ref : null) }));
}

export const READER = '.github/actions/reader/action.yml';

// Only the small, declarative reader made by the starter can be replayed.
// A pin in a comment, a shell block or an unused local action is no reader.
export function readerOf(files, publisher) {
  const text = files.get(READER);
  if (!text || files.has('.github/actions/reader/action.yaml')) fail('expected one ' + READER);
  const pins = pinsOf(READER, text);
  const [pin] = pins;
  if (pins.length !== 1 || pin.repository !== publisher || pin.form !== 'uses' || !pin.sha || !TAG.test(pin.tag)) fail(READER + ': expected one pinned release of ' + publisher);
  const lines = readFile(text).lines.filter((line) => !skip(line));
  const mode = lines.at(-1)?.match(/^        mode: (transition|strict)$/)?.[1];
  if (mode) lines.pop();
  const shape = ['runs:', '  using: composite', '  steps:', '    - uses: ' + publisher + '@' + pin.sha + ' # ' + pin.tag,
    '      with:', '        command: vet', '        path: .'];
  if (lines.length !== shape.length + 2 || !/^name: [\w .-]+$/.test(lines[0]) || !/^description: [\w .-]+$/.test(lines[1])
      || shape.some((line, i) => lines[i + 2] !== line)) fail(READER + ': expected a single vet step on the showcase root');

  const builds = [];
  let deployed = false;
  for (const [file, body] of files) {
    if (!/^\.github\/workflows\/[^/]+\.ya?ml$/.test(file)) continue;
    const read = readFile(body);
    if (!body || read.bad) fail(file + ': unreadable workflow');
    const actions = pinsOf(file, body);
    if (actions.some((item) => same(item.repository, publisher) && (item.sha !== pin.sha || item.tag !== pin.tag))) fail(file + ': conflicting release of ' + publisher);
    const hugs = actions.filter((item) => same(item.repository, HUGS));
    if (hugs.some((item) => !item.sha || !TAG.test(item.tag) || item.form !== 'uses')) fail(file + ': expected a pinned Hugs release');
    builds.push(...hugs);
    const deploy = actions.some((item) => same(item.repository, 'actions/deploy-pages'));
    // A separate catalog CI is optional. A job running a single-card
    // smoke test (ci.install.yml) is not the check of the full catalog.
    if (!deploy && !/\/ci\.ya?ml$/.test(file)) continue;
    // CI pin checks mention action names in shell scripts. Keep the
    // deployment proof strict, including its check for unread mentions.
    const lines = deploy ? read.lines : read.lines.map((line, i) => read.block.has(i) ? '' : line);
    const jobs = jobsOf(lines) ?? [];
    const steps = jobs.flatMap(({ id, from, to }) => {
      const job = factsOf(lines, read.block, from, to);
      return (job.steps ?? []).map((step) => ({ id, job, step, uses: step.keys.get('uses')?.value }));
    });
    const calls = steps.filter(({ uses }) => uses === './.github/actions/reader');
    if (calls.length !== 1) fail(file + ': expected one call to the catalog reader');
    const [call] = calls;
    const condition = call.step.keys.get('if')?.value;
    if ((condition && !/^steps\.(?:history|modules)\.outputs\.present == 'true'$/.test(condition)) ||
        call.step.keys.has('continue-on-error') || call.job.keys.has('continue-on-error')) {
      fail(file + ': the catalog reader must be a required check');
    }
    if (!deploy) continue;
    const built = steps.filter(({ uses, step }) => actionOf(uses)?.name === HUGS && step.with.get('command')?.value === 'build');
    if (built.length !== 1 || !hugs.length) fail(file + ': deployment must build once with Hugs');
    const [build] = built;
    if (!(call.id === build.id ? call.step.line < build.step.line : build.job.needs.includes(call.id))) {
      fail(file + ': the build must wait for the reader');
    }
    deployed = true;
  }
  if (!deployed || new Set(builds.map((item) => item.sha + '@' + item.tag)).size !== 1) fail('expected one version of Hugs across workflows');
  return { pin, mode, hugs: builds[0] };
}

function coversReader(text) {
  const updates = text.replace(/ *#.*$/gm, '').split(/^ *- package-ecosystem: */m).slice(1);
  return updates.some((entry) => /^['"]?github-actions['"]? *$/m.test(entry.split('\n')[0]) &&
    /^ +directories: *\[ *['"]?\/['"]? *, *['"]?\/\.github\/actions\/(?:\*|reader)['"]? *\] *$/m.test(entry));
}

// Who moves a pin: Dependabot reads uses: of github-actions and the dependencies of npm; npx and a checkout at ref:
// it does not read.
function moverOf(pin, ecosystems) {
  if (pin.form === 'uses') return ecosystems.has('github-actions') ? 'Dependabot' : 'by hand';
  if (pin.form === 'package.json') return ecosystems.has('npm') ? 'Dependabot' : 'by hand';
  return 'by hand';
}

const writerOf = (value) => {
  const m = WRITER.exec(value || '');
  return m ? { action: m[1], version: m[2] } : null;
};

// The records that say who publishes: every card, and in a changelog the announcements of the newest day of each
// project, of which the one published last counts (newestAnnouncements): two releases of one day are told apart by
// published_at, as Hugs orders them, never by the names of their files.
function recordsOf(type, paths) {
  if (type === 'changelog') {
    const days = new Map();
    for (const path of paths) {
      const m = path.match(/^history\/([^/]+)\/([0-9]{4}-[0-9]{2}-[0-9]{2})-.+\.json$/);
      if (m && (!days.has(m[1]) || days.get(m[1]) < m[2])) days.set(m[1], m[2]);
    }
    return paths.filter((path) => {
      const m = path.match(/^history\/([^/]+)\/([0-9]{4}-[0-9]{2}-[0-9]{2})-.+\.json$/);
      return m && days.get(m[1]) === m[2];
    }).sort();
  }
  return paths.filter((path) => /^catalog\/.+\/index\.json$/.test(path));
}

// Of the announcements of one project, the one published last: by published_at, then by the name of its file.
export function newestAnnouncements(records) {
  const by = new Map();
  for (const record of records) {
    const key = record.project ?? record.file.split('/')[1];
    const held = by.get(key);
    const later = !held || String(record.published_at ?? '').localeCompare(String(held.published_at ?? '')) > 0
      || (String(record.published_at ?? '') === String(held.published_at ?? '') && record.file > held.file);
    if (later) by.set(key, record);
  }
  return [...by.values()].sort((a, b) => (a.file < b.file ? -1 : 1));
}

// --- the guard of a deploy, certified by its shape -----------------------------------------------------------------
//
// The survey certifies a guard only in one shape it reads in full, the shape of the starter and of the OctoLab
// showcases; anything else is a finding for a person, with the first line outside the shape. It looks for no bad
// thing: what it cannot read in full, it does not certify.
//
// What "proven" asserts of the text of one workflow file, each statement with the code that holds it:
//
//   The file
//   F1  no carriage return without a line feed, no U+0085, U+2028 or U+2029, no byte order mark past the start, no
//       white space but the space outside lines that are only a comment, no backslash outside a block scalar
//       (readFile).
//   F2  its top-level keys are name, on, permissions, concurrency and jobs, nothing else (deploysOf).
//   F3  one jobs: in block form, its job ids distinct even when case is ignored (jobsOf).
//   F4  every key the survey reads is in lower case; only the names under an env: may hold capitals (keyOf, in
//       readJob and factsOf; inputsOf).
//   F5  every value is read apart from the comment after it: a comment starts at a # at the start or after a space,
//       outside quotes; a value in quotes closes on its line with only a comment after it; a mapping on one line is
//       read from its braces alone, each name once, values plain or in single quotes (valueOf, scalarOf, inputsOf,
//       needsOf).
//   F6  a uses: is read as owner/repo[/path]@ref; octolab/hugs, actions/checkout, actions/upload-pages-artifact,
//       actions/deploy-pages, actions/setup-node and actions/configure-pages are known by their repository whatever
//       its case, and in every job the survey reads, the deploy job and the jobs it follows, taken only in lower
//       case, with no path, at a full commit (actionOf, kindOf, spelled, stepFault).
//   F7  in every job the survey reads, no input of a step of a known action is empty, and an input with no value is
//       an empty one, never dropped (factsOf, readJob, stepFault).
//   F8  in every job the survey reads, every input of a step of a known action is one VALUES lists for that action,
//       with a value it lists: a literal the showcases write, or one narrow form (VALUES, stepFault); a name from the
//       file is looked up as the table's own, never one its prototype gives.
//
//   The repository it surveys, not the text
//   R1  the places the build writes in the workspace, out and a manifest outside the temporary folder, are free in
//       the repository: no link, folder or file stands there, read without following a link (readShowcase, through
//       the stands of a source: lstat on disk, the tree on GitHub).
//
//   The deploy job, read in full (readJob)
//   D1  every line a plain `key: value` at the indent of its level; the keys of JOB_KEYS, its mappings on the lines
//       below, its steps with the keys of STEP_KEYS (no if:, no continue-on-error, no run:), a with: on one line read
//       input by input; the guard and the deploy take their inputs in a block with:
//       (readJob, outsideShape); every octolab/hugs, actions/checkout, actions/upload-pages-artifact and
//       actions/deploy-pages the text of the job names is a step it read (unread, in readDeploy).
//   D2  no if:, or one of JOB_IFS (outsideShape).
//   D3  environment: a mapping with name github-pages, and url at most (outsideShape).
//   D4  the step right before actions/deploy-pages is octolab/hugs at a full commit (readDeploy, outsideShape).
//   D5  the guard takes only the inputs of GUARD_INPUTS, command guard, repository absent or the event's own
//       (outsideShape).
//   D6  started and attempt are outputs of jobs the deploy needs (outsideShape).
//   D7  sha is absent, or the output sha of the job that built the attempt or of check, a job the deploy needs
//       (outsideShape).
//   D8  the deploy is actions/deploy-pages at a full commit, with artifact_name alone, github-pages- and the attempt
//       the guard holds (outsideShape).
//   D9  when the survey reads the tags of Hugs, the guard is pinned to the commit of a release v0.2.0 or later
//       (survey).
//   D10 its steps are actions/setup-node with node-version and check-latest at most, actions/configure-pages with no
//       input, each at most once and in that order, then the guard, then the deploy, the last step (outsideShape).
//
//   The jobs it follows: the job that built the artifact and the job whose commit the guard holds
//   B1  read in full: plain lines at the levels of the job, a block scalar only for run:, a mapping on one line only
//       for the with: of a step, and every octolab/hugs, actions/checkout, actions/upload-pages-artifact and
//       actions/deploy-pages the text names is a step it read (factsOf, unread).
//   B2  no continue-on-error, the keys of FOLLOWED_KEYS, no if: or one of FOLLOWED_IFS (unsteady).
//   B3  the steps the proof rests on, the checkout of the repository, the step that fixes the commit, the step that
//       notes the start, every step of Hugs and the upload, hold the keys of PROOF_KEYS alone; the upload may hold an
//       if: of JOB_IFS (unsteady).
//   B4  a checkout takes the inputs of OWN_INPUTS, or of AUXILIARY_INPUTS when it is of another repository (unsteady).
//   B5  one checkout of the repository itself, with no path and no repository; any other names another repository
//       literally, not the showcase, into a dot-folder of its own (ownCheckout, auxiliary).
//
//   The artifact (chainOf)
//   A1  the text actions/upload-pages-artifact stands once in the file, in the job that built the attempt, and
//       github-pages- twice, in that upload and in the deploy.
//   A2  the upload takes name and path alone: github-pages-${{ github.run_attempt }} and _site.
//   A3  the output of that job the guard reads as attempt is ${{ github.run_attempt }}.
//   A4  every step of Hugs there takes inputs of HUGS_INPUTS in a block: command check or build, root . and out
//       _site when given.
//   A5  the order: every checkout, then the steps of Hugs with a build among them (build is the default of
//       action.yml), then the upload.
//
//   The commit and the start (chainOf, fixes, notesStart)
//   C1  a job fixes its commit when its checkout has no ref and the next step writes `git rev-parse HEAD` as sha,
//       the output sha of the job.
//   C2  with a sha, the job that built the artifact fixes its commit, or checks out exactly the sha of a job it
//       needs that fixes its commit, the one the guard holds or the one it forwards to it.
//   C3  with no sha, the job that built the artifact checks out with no ref, or the sha of a job that fixed its
//       commit, both the commit of the event.
//   C4  started is the at of a step that writes the time in UTC, before the checkout, in the job that reads the
//       commit, given to the guard directly or forwarded once.
//
// It does not run the build: a step that rewrites the workspace by other means, a script or another action, is
// outside what it sees, as is an artifact named by an expression that does not spell github-pages-, and what else
// the repository holds, the links and files the build itself follows or copies.
// The actions the proof rests on, known by their repository whatever its case, and taken only as the showcases spell
// them: in lower case, with no path, at a full commit.
const KINDS = new Map([['octolab/hugs', 'hugs'], ['actions/checkout', 'checkout'], ['actions/upload-pages-artifact', 'upload'], ['actions/deploy-pages', 'deploy'], ['actions/setup-node', 'node'], ['actions/configure-pages', 'pages']]);
const kindOf = (step) => KINDS.get(actionOf(step.keys.get('uses')?.value)?.name) ?? null;
const spelled = (value) => {
  const action = actionOf(value);
  return Boolean(action && action.path === null && action.repository === action.name && SHA.test(action.ref));
};
// The values each input of a known action may take, as the five showcases and the starters write them: a list of
// literals, or one narrow form. An input not in the table, or a value outside it, leaves the proof; where an input
// goes (a guard only in the deploy job, root and out only in a build) the rules of the jobs add. The values that
// name a job (needs.<job>.outputs.<name>) are held to the very job by the chain, not here.
// a folder of its own at the root, as the tap checks out brew-action into .brew-action
const AUXILIARY = /^\.[a-z0-9][a-z0-9-]*$/;
const NEEDS_OUTPUT = (name) => ({ form: new RegExp(`^\\$\\{\\{ needs\\.[a-z_][a-z0-9_-]*\\.outputs\\.${name} \\}\\}$`), says: `\${{ needs.<job>.outputs.${name} }}` });
const VALUES = new Map([
  ['hugs', {
    command: ['check', 'build', 'guard', 'bundle'],
    // the mode of bundle, which builds the bundles of a showcase of skills
    mode: ['write', 'check', 'plan'],
    root: ['.'],
    out: ['_site'],
    // outside _site: a manifest inside it would be uploaded over the files it lists
    manifest: ['${{ runner.temp }}/manifest.json', '${{ runner.temp }}/site.manifest.json', '_site.manifest.json'],
    repository: ['${{ github.repository }}'],
    token: ['${{ github.token }}', '${{ secrets.GITHUB_TOKEN }}'],
    sha: NEEDS_OUTPUT('sha'),
    started: NEEDS_OUTPUT('started'),
    attempt: NEEDS_OUTPUT('attempt'),
  }],
  ['checkout', {
    ref: { form: /^(?:[0-9a-f]{40}|\$\{\{ needs\.[a-z_][a-z0-9_-]*\.outputs\.sha \}\})$/, says: 'a full commit, or ${{ needs.<job>.outputs.sha }}' },
    'persist-credentials': ['false'],
    'fetch-depth': ['0'],
    repository: { form: REPOSITORY, says: 'owner/name' },
    path: { form: AUXILIARY, says: 'a dot-folder at the root' },
  }],
  ['upload', { name: ['github-pages-${{ github.run_attempt }}'], path: ['_site'] }],
  ['deploy', { artifact_name: { form: /^github-pages-\$\{\{ needs\.[a-z_][a-z0-9_-]*\.outputs\.attempt \}\}$/, says: 'github-pages-${{ needs.<job>.outputs.attempt }}' } }],
  ['node', { 'node-version': { form: /^[1-9][0-9]*(?:\.(?:0|[1-9][0-9]*)){0,2}$/, says: 'a version of Node, such as 24 or 24.22.3' }, 'check-latest': ['true', 'false'] }],
  ['pages', {}],
]);
const accepts = (rule, value) => (Array.isArray(rule) ? rule.includes(value) : rule.form.test(value));
const accepted = (rule) => (Array.isArray(rule) ? rule.join(', ') : rule.says);
// The rules of a step of an action the survey knows, in every job it reads, the deploy job and the jobs it follows:
// the action spelled as the showcases spell it, no input empty (an input with no value is an empty one), and every
// input in VALUES with a value it lists.
function stepFault(step, id) {
  const kind = kindOf(step);
  if (!kind) return null;
  const uses = step.keys.get('uses');
  if (!spelled(uses.value)) return { line: uses.line, why: `${uses.value}: not as the showcases spell it, in lower case, with no path, at a full commit` };
  const action = uses.value.split('@')[0];
  for (const [name, input] of step.with ?? []) {
    if (input.value === '') return { line: input.line, why: `${name}: an empty input in the job ${id}` };
    const inputs = VALUES.get(kind);
    const rule = Object.hasOwn(inputs, name) ? inputs[name] : null;
    if (!rule) return { line: input.line, why: `${action} takes ${name}, an input the showcases do not give it` };
    if (!accepts(rule, input.value)) return { line: input.line, why: `${name}: ${JSON.stringify(input.value)} of ${action} is not ${accepted(rule)}` };
  }
  return null;
}
// The text of these actions outside comment lines, from a line to a line: each is a step the survey read, or a
// spelling no reader anticipated.
const NAMES = [['hugs', /octolab\/hugs/gi], ['checkout', /actions\/checkout/gi], ['upload', /actions\/upload-pages-artifact/gi], ['deploy', /actions\/deploy-pages/gi]];
function unread(lines, from, to, steps) {
  for (const [kind, pattern] of NAMES) {
    let named = 0;
    for (let i = from; i < to; i++) if (!/^ *#/.test(lines[i])) named += [...lines[i].matchAll(pattern)].length;
    const read = steps.filter((step) => kindOf(step) === kind).length;
    if (named !== read) return { line: from + 1, why: `${pattern.source.replace('\\', '')} named ${named} times, and ${read} such steps read` };
  }
  return null;
}
const JOB_KEYS = new Set(['name', 'needs', 'if', 'runs-on', 'environment', 'permissions', 'outputs', 'concurrency', 'steps']);
const JOB_MAPS = new Set(['environment', 'permissions', 'outputs', 'concurrency']);
// the conditions of the deploy jobs of the OctoLab showcases: none of them runs the job after a failed one
const JOB_IFS = new Set(["github.event_name != 'pull_request' && github.ref == 'refs/heads/main'", "github.event_name != 'pull_request'"]);
const STEP_KEYS = new Set(['name', 'id', 'uses', 'with']);
// the inputs the guard reads, as action.yml passes them to hub/hugs.mjs guard
export const GUARD_INPUTS = ['command', 'repository', 'sha', 'started', 'attempt', 'token'];
const OUTPUT = /^\$\{\{ needs\.([a-z_][a-z0-9_-]*)\.outputs\.([a-z_][a-z0-9_-]*) \}\}$/;
const ID = /^[A-Za-z_][A-Za-z0-9_-]*$/;

// A line `key: value` (or `key:` with nothing or a comment after it), one space after the colon: the key and the raw
// value, and whether the key has a capital. Every key the survey reads is in lower case, as the showcases write them
// (the inputs of an action are read whatever their case, so ROOT would be root); only the names of an env: mapping,
// which the shell reads as they are, may hold capitals. null when the line is no such line.
function keyOf(text) {
  const m = text.match(/^([A-Za-z_][A-Za-z0-9_-]*):(?:( +#.*)| (\S.*))?$/);
  return m ? { key: m[1], raw: m[3] ?? '', capital: /[A-Z]/.test(m[1]) } : null;
}
// What follows a value on its line: nothing, or spaces and a comment; the comment, or null for anything else.
const commentAfter = (tail) => (/^(?: +#.*)?$/.test(tail) ? tail.trim() : null);
// The end of a scalar in single quotes that opens at the start of text, '' standing for a quote; -1 when it does not
// close.
const quoteEnd = (text, at = 0) => {
  for (let i = at + 1; i < text.length; i++) {
    if (text[i] !== "'") continue;
    if (text[i + 1] === "'") { i++; continue; }
    return i;
  }
  return -1;
};
// The value after `key:` and the comment after it, apart: a comment starts at a # at the start or after a space,
// outside quotes. A value in quotes ends at its closing quote, and only a comment may follow it. Every reader of a
// value takes it from here, so no reader sees the text of a comment as content; null when the quotes do not close or
// something follows them.
export function valueOf(raw) {
  if (raw.startsWith("'") || raw.startsWith('"')) {
    const end = raw[0] === "'" ? quoteEnd(raw) : raw.indexOf('"', 1);
    const comment = end < 0 ? null : commentAfter(raw.slice(end + 1));
    return comment === null ? null : { value: raw.slice(0, end + 1), comment };
  }
  const at = raw.search(/(?:^| )#/);
  return at < 0 ? { value: raw.replace(/ +$/, ''), comment: '' } : { value: raw.slice(0, at).replace(/ +$/, ''), comment: raw.slice(at).trim() };
}
// One scalar on its line: plain, or in quotes, with a comment after it; null when it is anything else.
function scalarOf(raw) {
  const value = valueOf(raw)?.value;
  if (value === undefined) return null;
  if (value.startsWith("'")) return value.slice(1, -1).replaceAll("''", "'");
  if (value.startsWith('"')) return value.includes('\\') ? null : value.slice(1, -1);
  if (!value || /^[\s\-?:,[\]{}#&*!|>'"%@`]/.test(value) || /: |:$|\t/.test(value)) return null;
  return value;
}
// A mapping on one line, read from its { to the } that closes it, and only a comment after: of each input once its
// name, a plain word, and its value, plain or in single quotes. A plain value holds no #, {, }, [, ], comma, colon or
// quote; anything else, or a name twice, and the mapping is not read: null.
export function inputsOf(raw) {
  if (!raw.startsWith('{')) return null;
  const inputs = new Map();
  let i = 1;
  const spaces = () => { while (raw[i] === ' ') i++; };
  for (;;) {
    spaces();
    const name = raw.slice(i).match(/^[a-z][a-z0-9_-]*: /)?.[0];
    if (!name) return null;
    i += name.length;
    spaces();
    let value;
    if (raw[i] === "'") {
      const end = quoteEnd(raw, i);
      if (end < 0) return null;
      value = raw.slice(i + 1, end).replaceAll("''", "'");
      i = end + 1;
    } else {
      const plain = raw.slice(i).match(/^[^\s{}[\],:#'"][^{}[\],:#'"]*/)?.[0];
      if (!plain) return null;
      value = plain.replace(/ +$/, '');
      i += value.length;
    }
    const key = name.slice(0, -2);
    if (inputs.has(key)) return null;
    inputs.set(key, value);
    spaces();
    if (raw[i] === ',') { i++; continue; }
    if (raw[i] !== '}') return null;
    return commentAfter(raw.slice(i + 1)) === null ? null : inputs;
  }
}
// needs: one job, or a list of jobs on one line, and only a comment after it.
const needsOf = (raw) => {
  const list = raw.match(/^\[ *([^\]#'"]*?) *\]/);
  if (list && commentAfter(raw.slice(list[0].length)) === null) return null;
  const ids = list ? list[1].split(/ *, */) : [scalarOf(raw)];
  return ids.every((id) => id && ID.test(id)) ? ids : null;
};
const nothing = (raw) => valueOf(raw)?.value === '';
const indentOf = (line) => line.match(/^ */)[0].length;
const skip = (line) => /^\s*(#.*)?$/.test(line);

// A job read in full, or the first line it cannot read.
function readJob(lines, from, to) {
  const out = { keys: new Map(), steps: [] };
  const bad = (index, why) => ({ bad: { line: index + 1, why } });
  let level = null;
  let open = null; // the key whose lines follow: a mapping, or steps
  for (let i = from; i < to; i++) {
    const line = lines[i];
    if (skip(line)) continue;
    if (/\t/.test(line.match(/^\s*/)[0])) return bad(i, 'a tab in the indent');
    const indent = indentOf(line);
    level ??= indent;
    if (indent === level) {
      const k = keyOf(line.slice(indent));
      if (!k) return bad(i, 'not a plain key of the job');
      if (k.capital) return bad(i, `${k.key}: a key with a capital`);
      const { key, raw } = k;
      if (!JOB_KEYS.has(key)) return bad(i, `the job has ${key}:`);
      if (out.keys.has(key)) return bad(i, `${key}: twice`);
      if (key === 'steps' || JOB_MAPS.has(key)) {
        if (!nothing(raw)) return bad(i, `${key}: on one line`);
        out.keys.set(key, { line: i + 1, map: new Map() });
        open = key;
        continue;
      }
      const value = key === 'needs' ? needsOf(raw) : scalarOf(raw);
      if (value === null) return bad(i, `${key}: not one plain value`);
      out.keys.set(key, { line: i + 1, value });
      open = null;
      continue;
    }
    if (indent < level || open === null) return bad(i, 'a line outside the keys of the job');
    if (open !== 'steps') {
      const k = indent === level + 2 && keyOf(line.slice(indent));
      if (!k || scalarOf(k.raw) === null) return bad(i, `not a plain line of ${open}:`);
      if (k.capital) return bad(i, `${k.key}: a key with a capital`);
      if (out.keys.get(open).map.has(k.key)) return bad(i, `${k.key}: twice in ${open}:`);
      out.keys.get(open).map.set(k.key, { line: i + 1, value: scalarOf(k.raw) });
      continue;
    }
    // the steps: items at level + 2, their keys at level + 4, the inputs of with: at level + 6
    const item = indent === level + 2 && line.slice(indent).startsWith('- ') ? keyOf(line.slice(indent + 2)) : null;
    if (item) {
      out.steps.push({ line: i + 1, keys: new Map(), with: null });
    }
    const step = out.steps.at(-1);
    if (!step) return bad(i, 'not a step');
    const keyed = item ?? (indent === level + 4 ? keyOf(line.slice(indent)) : null);
    if (keyed) {
      if (keyed.capital) return bad(i, `${keyed.key}: a key with a capital`);
      const { key, raw } = keyed;
      if (!STEP_KEYS.has(key)) return bad(i, `a step has ${key}:`);
      if (step.keys.has(key)) return bad(i, `${key}: twice in a step`);
      if (key === 'with' && nothing(raw)) { step.with = new Map(); step.keys.set(key, { line: i + 1, block: true }); continue; }
      if (key === 'with') {
        const inputs = inputsOf(raw);
        if (!inputs) return bad(i, 'with: not a block of inputs');
        step.with = new Map([...inputs].map(([name, value]) => [name, { line: i + 1, value }]));
        step.keys.set(key, { line: i + 1, flow: true });
        continue;
      }
      const value = scalarOf(raw);
      if (value === null) return bad(i, `${key}: not one plain value`);
      step.keys.set(key, { line: i + 1, value });
      continue;
    }
    const input = indent === level + 6 && step.with && step.keys.get('with')?.block ? keyOf(line.slice(indent)) : null;
    if (!input) return bad(i, 'not a plain line of a step');
    if (input.capital) return bad(i, `${input.key}: a key with a capital`);
    const value = scalarOf(input.raw);
    if (value === null) return bad(i, `${input.key}: not one plain value`);
    if (step.with.has(input.key)) return bad(i, `${input.key}: twice in with:`);
    step.with.set(input.key, { line: i + 1, value });
  }
  return out;
}

// The jobs under the top-level jobs:, each with its lines; null when the file has no single jobs: of block form.
function jobsOf(lines) {
  const heads = lines.flatMap((line, index) => (/^jobs:(?: +#.*)?$/.test(line) ? [index] : []));
  if (heads.length !== 1) return null;
  const jobs = [];
  let level = null;
  for (let i = heads[0] + 1; i < lines.length; i++) {
    const line = lines[i];
    if (skip(line)) continue;
    const indent = indentOf(line);
    if (indent === 0) break;
    level ??= indent;
    if (indent < level) return null;
    if (indent === level) {
      const m = line.match(/^ *([A-Za-z_][A-Za-z0-9_-]*):(?: +#.*)?$/);
      if (!m) return null;
      // job ids are read whatever their case in an expression: two that differ in case only are one name twice
      if (jobs.some((job) => job.id.toLowerCase() === m[1].toLowerCase())) return null;
      jobs.push({ id: m[1], from: i + 1, to: lines.length });
      if (jobs.length > 1) jobs.at(-2).to = i;
    }
  }
  const end = lines.findIndex((line, index) => index > heads[0] && !skip(line) && indentOf(line) === 0);
  if (end >= 0 && jobs.length) jobs.at(-1).to = Math.min(jobs.at(-1).to, end);
  return jobs;
}

// Whether a guard and the deploy after it hold the shape; the first line outside it, else null.
// The steps of the deploy job, as in the showcases: Node set up for the guard, which runs on it, and Pages
// configured, each at most once and in that order, then the guard, then the deploy, the last step.
const DEPLOY_STEPS = /^(?:node,)?(?:pages,)?hugs,deploy$/;
const DEPLOY_INPUTS = new Map([['node', new Set(['node-version', 'check-latest'])], ['pages', new Set()], ['hugs', new Set(GUARD_INPUTS)], ['deploy', new Set(['artifact_name'])]]);
function outsideShape(job, guard, deploy, chain) {
  for (const step of job.steps) {
    const fault = stepFault(step, 'deploy');
    if (fault) return fault;
  }
  const kinds = job.steps.map((step) => kindOf(step) ?? 'other');
  if (!DEPLOY_STEPS.test(kinds.join(',')) || job.steps.at(-1) !== deploy) {
    // the first step out of that order
    const order = ['node', 'pages', 'hugs', 'deploy'];
    let at = -1;
    const odd = job.steps.find((step, index) => {
      const next = order.indexOf(kinds[index]);
      if (next <= at) return true;
      at = next;
      return false;
    }) ?? job.steps.at(-1);
    return { line: odd.line, why: 'the deploy job holds other steps than Node, Pages, the guard and the deploy, in that order' };
  }
  for (const [index, step] of job.steps.entries()) {
    for (const [name, input] of step.with ?? []) if (!DEPLOY_INPUTS.get(kinds[index]).has(name)) return { line: input.line, why: `${kinds[index] === 'hugs' ? 'the guard' : step.keys.get('uses').value.split('@')[0]} takes ${name}` };
  }
  const needs = new Set(job.keys.get('needs')?.value ?? []);
  const condition = job.keys.get('if');
  if (condition && !JOB_IFS.has(condition.value)) return { line: condition.line, why: 'an if: of the job outside the shape' };
  // the guard reads the deployments of the environment github-pages: the deploy job records its deployment there
  const environment = job.keys.get('environment');
  const extra = [...(environment?.map?.keys() ?? [])].find((key) => key !== 'name' && key !== 'url');
  if (extra) return { line: environment.map.get(extra).line, why: `the environment of the deploy job has ${extra}:` };
  if (environment?.map?.get('name')?.value !== 'github-pages') return { line: environment?.map?.get('name')?.line ?? environment?.line ?? deploy.line, why: 'the environment of the deploy job is not github-pages' };
  for (const step of [guard, deploy]) {
    if (!step.keys.get('with')?.block) return { line: step.line, why: 'a step without a block of with:' };
  }
  const uses = guard.keys.get('uses');
  if (!spelled(uses.value)) return { line: uses.line, why: 'the guard is not octolab/hugs at a full commit, as the showcases spell it' };
  for (const [name, input] of guard.with) {
    if (!GUARD_INPUTS.includes(name)) return { line: input.line, why: `the guard takes no ${name}` };
  }
  const command = guard.with.get('command');
  if (command?.value !== 'guard') return { line: command?.line ?? guard.line, why: 'the step is not command: guard' };
  const repository = guard.with.get('repository');
  if (repository && repository.value !== '${{ github.repository }}') return { line: repository.line, why: 'the guard reads another repository' };
  const started = guard.with.get('started');
  const ofStarted = started?.value.match(OUTPUT);
  if (!ofStarted || !needs.has(ofStarted[1])) return { line: started?.line ?? guard.line, why: 'started does not come from a job the deploy needs' };
  const attempt = guard.with.get('attempt');
  const ofAttempt = attempt?.value.match(OUTPUT);
  if (!ofAttempt || !needs.has(ofAttempt[1])) return { line: attempt?.line ?? guard.line, why: 'attempt does not come from a job the deploy needs' };
  // the commit the guard holds to the event: none, the event's own, or the sha of the job that built the attempt,
  // or of the job check, which fixes it for the build in the OctoLab showcases
  const sha = guard.with.get('sha');
  const ofSha = sha?.value.match(OUTPUT);
  if (sha && !(ofSha && ofSha[2] === 'sha' && needs.has(ofSha[1]) && (ofSha[1] === ofAttempt[1] || ofSha[1] === 'check'))) return { line: sha.line, why: 'sha is not the commit of the job that built the attempt' };
  const broken = chain(sha ? ofSha[1] : null, ofAttempt[1], ofAttempt[2], { job: ofStarted[1], output: ofStarted[2] });
  if (broken) return { line: broken.line ?? sha?.line ?? attempt.line, why: broken.why };
  if (!spelled(deploy.keys.get('uses').value)) return { line: deploy.keys.get('uses').line, why: 'the deploy is not actions/deploy-pages at a full commit, as the showcases spell it' };
  for (const [name, input] of deploy.with) {
    if (name !== 'artifact_name') return { line: input.line, why: `the deploy takes ${name}` };
  }
  const artifact = deploy.with.get('artifact_name');
  if (artifact?.value !== `github-pages-\${{ needs.${ofAttempt[1]}.outputs.${ofAttempt[2]} }}`) return { line: artifact?.line ?? deploy.line, why: 'the artifact is not the one of the attempt the guard holds' };
  return null;
}

// Every place a workflow names actions/deploy-pages outside a comment, and what the survey reads there:
//   proven      the guard of Hugs right before it, in the shape above;
//   unguarded   a deploy step read in full, and the step before it is no guard of Hugs;
//   unproven    a deploy step, and the survey cannot certify its guard: the first line outside the shape;
//   unreadable  no step the survey reads: a deploy it cannot read.
export function deploysOf(text, showcase = null) {
  const file = readFile(text);
  if (file.bad) {
    // nothing of it is read: every line that names deploy-pages is a deploy the survey cannot read
    const raw = String(text).split(/\r\n|\n|\r|\u0085|\u2028|\u2029/);
    return raw.flatMap((line, index) => (!/^ *#/.test(line) && /actions\/deploy-pages/i.test(line) ? [{ line: index + 1, status: 'unreadable', at: file.bad.line, why: file.bad.why }] : []));
  }
  const { lines } = file;
  const found = lines.flatMap((line, index) => (!/^ *#/.test(line) && /actions\/deploy-pages/i.test(line) ? [index + 1] : []));
  if (!found.length) return [];
  const jobs = jobsOf(lines);
  // the top-level keys of the OctoLab showcases and of the starter: any other, env and defaults among them, reaches
  // every job, the deploy too
  const top = lines.findIndex((line) => line.trim() !== '' && !/^ *#/.test(line) && !/^ /.test(line) && !/^(name|on|permissions|concurrency|jobs):(?: |$)/.test(line));
  return found.map((line) => {
    const deploy = readDeploy(lines, jobs, line, file.block, showcase);
    if (top >= 0 && deploy.status === 'proven') return { line, status: 'unproven', at: top + 1, why: 'a top-level key outside the shape' };
    return deploy;
  });
}

// --- the commit the guard holds, followed through the file ----------------------------------------------------------
//
// A mapping of inputs on one line, as the OctoLab showcases upload their artifact:
// `with: { name: 'github-pages-${{ github.run_attempt }}', path: _site }`; values plain or in single quotes.

// What the survey needs of the jobs it follows, the one whose commit the guard holds and the one that uploads the
// artifact: their needs, their outputs, and of each step its id, uses, run and the inputs of with:. Such a job is
// read in full, as the deploy job is: every line is a comment, the content of a block scalar of run:, or a line
// `key: value` (or `- key: value`) at the indent of its level, one space after the colon, a value plain or in
// quotes on that line, a list of job ids for needs, a mapping on one line for with:, or none when the lines below
// hold its mapping or list. Any other line makes the job unread, with that line: no step is left out unseen.
function factsOf(lines, block, from, to) {
  const out = { needs: [], outputs: new Map(), steps: [], keys: new Map() };
  const bad = (i, why) => ({ bad: { line: i + 1, why } });
  const frames = []; // { col, kind: 'map' | 'seq' | 'open', path }
  let level = null;
  for (let i = from; i < to; i++) {
    const line = lines[i];
    if (/^ *#/.test(line)) continue;
    if (block.has(i) || line.trim() === '') continue;
    const indent = indentOf(line);
    if (level === null) { level = indent; frames.push({ col: indent, kind: 'map', path: [] }); }
    while (frames.length && frames.at(-1).col > indent) frames.pop();
    const top = frames.at(-1);
    if (!top || top.col !== indent) return bad(i, 'a line outside the levels of the job');
    const dash = line.slice(indent).startsWith('- ');
    if (top.kind === 'open') top.kind = dash ? 'seq' : 'map';
    if (dash !== (top.kind === 'seq')) return bad(i, 'a line outside the levels of the job');
    let path = top.path;
    if (dash) {
      if (top.path.join('/') !== 'steps') return bad(i, 'a list outside steps:');
      out.steps.push({ line: i + 1, keys: new Map(), with: new Map(), flow: false });
      path = ['steps', out.steps.length - 1];
      frames.push({ col: indent + 2, kind: 'map', path });
    }
    const k = keyOf(line.slice(dash ? indent + 2 : indent));
    if (!k) return bad(i, 'not a plain line `key: value`');
    const { key, raw } = k;
    const here = [...path, key];
    const where = here.length === 1 ? 'job' : here[0] === 'steps' ? (here.length === 3 ? 'step' : here[2]) : here[0];
    if (k.capital && !(where === 'env' && here.length === (here[0] === 'steps' ? 4 : 2))) return bad(i, `${key}: a key with a capital`);
    if ((raw === '' || nothing(raw)) && where === 'with' && here.length === 4) {
      // an input with no value is an empty value, not dropped
      const step = out.steps.at(-1);
      if (step.with.has(key)) return bad(i, `${key}: twice in with:`);
      step.with.set(key, { line: i + 1, value: '' });
      continue;
    }
    if (raw === '' || nothing(raw)) {
      frames.push({ col: (dash ? indent + 2 : indent) + 2, kind: 'open', path: here });
      if (where === 'step') out.steps.at(-1).keys.set(key, { line: i + 1, value: null });
      if (where === 'job') out.keys.set(key, { line: i + 1, value: null });
      continue;
    }
    let value;
    if (BLOCK.test(line)) {
      if (key !== 'run') return bad(i, `${key}: a block scalar`);
      value = null;
    } else if (key === 'needs' && where === 'job') {
      value = needsOf(raw);
      if (value === null) return bad(i, 'needs: not a list of jobs');
      out.needs = value;
      continue;
    } else if (raw.startsWith('{')) {
      const inputs = key === 'with' && where === 'step' ? inputsOf(raw) : null;
      if (!inputs) return bad(i, `${key}: a mapping on one line`);
      out.steps.at(-1).flow = true;
      for (const [name, value] of inputs) out.steps.at(-1).with.set(name, { line: i + 1, value });
      out.steps.at(-1).keys.set(key, { line: i + 1, value: null });
      continue;
    } else {
      value = scalarOf(raw);
      if (value === null) return bad(i, `${key}: not one plain value`);
    }
    if (where === 'job' && key === 'outputs') return bad(i, 'outputs: on one line');
    if (where === 'job') out.keys.set(key, { line: i + 1, value });
    if (here[0] === 'outputs' && here.length === 2) out.outputs.set(key, { line: i + 1, value });
    if (where === 'step') {
      const step = out.steps.at(-1);
      if (step.keys.has(key)) return bad(i, `${key}: twice in a step`);
      step.keys.set(key, { line: i + 1, value });
    }
    if (where === 'with' && here.length === 4) {
      const step = out.steps.at(-1);
      if (step.with.has(key)) return bad(i, `${key}: twice in with:`);
      step.with.set(key, { line: i + 1, value });
    }
  }
  // a second net: every action the proof rests on that the text names is a step the reader read
  const missed = unread(lines, from, to, out.steps);
  return missed ? { bad: missed } : out;
}

// The checkout of the repository itself in a job: the one checkout that can write the root of the workspace, read
// in full, with no repository: and no path:. Every checkout counts, whatever repository it names, but one into a
// folder of its own at the root, as the tap checks out brew-action into .brew-action.
// A checkout of another repository, named by its owner/name and not by an expression, into a dot-folder of its own.
const auxiliary = (step, showcase) => {
  const repository = step.with.get('repository')?.value ?? '';
  return !step.flow && REPOSITORY.test(repository) && repository.toLowerCase() !== String(showcase ?? '').toLowerCase()
    && AUXILIARY.test(step.with.get('path')?.value ?? '');
};
function ownCheckout(facts, showcase) {
  const all = facts.steps.flatMap((step, index) => (kindOf(step) === 'checkout' && !auxiliary(step, showcase) ? [{ step, index }] : []));
  if (all.length !== 1 || all[0].step.flow || all[0].step.with.has('path') || all[0].step.with.has('repository')) return null;
  return all[0];
}
// What the proof rests on runs whenever its job runs: the job has no continue-on-error and no condition but those of
// the showcases, and its checkout of the repository, the step that fixes the commit, every step of Hugs and the
// upload hold no keys but these. The upload alone may share the condition of the deploy, as the changelog's does.
const PROOF_KEYS = new Set(['name', 'id', 'uses', 'with', 'run']);
const FOLLOWED_IFS = new Set([...JOB_IFS, "needs.check.outputs.announced == 'true'"]);
// the keys of the jobs the survey follows in the showcases: no defaults (a working-directory moves git rev-parse), no
// env, no strategy, no container
const FOLLOWED_KEYS = new Set(['name', 'needs', 'if', 'runs-on', 'permissions', 'outputs', 'steps']);
// the inputs of a checkout in the showcases: of the repository itself, and of another one into its own dot-folder
// (no clean: false, sparse-checkout, submodules or lfs, which change the files the build reads)
const OWN_INPUTS = new Set(['ref', 'persist-credentials', 'fetch-depth']);
const AUXILIARY_INPUTS = new Set(['repository', 'ref', 'path', 'persist-credentials']);
function unsteady(facts, id, showcase) {
  if (facts.keys.has('continue-on-error')) return { line: facts.keys.get('continue-on-error').line, why: `the job ${id} may fail and go on` };
  for (const [key, { line }] of facts.keys) if (!FOLLOWED_KEYS.has(key)) return { line, why: `the job ${id} has ${key}:` };
  const when = facts.keys.get('if');
  if (when && !FOLLOWED_IFS.has(when.value)) return { line: when.line, why: `the job ${id} runs on a condition the survey does not know` };
  for (const step of facts.steps) {
    const fault = stepFault(step, id);
    if (fault) return fault;
    if (kindOf(step) !== 'checkout') continue;
    const allowed = auxiliary(step, showcase) ? AUXILIARY_INPUTS : OWN_INPUTS;
    for (const [name, input] of step.with) if (!allowed.has(name)) return { line: input.line, why: `a checkout in the job ${id} takes ${name}` };
  }
  const own = ownCheckout(facts, showcase);
  const fixer = facts.outputs.get('sha')?.value.match(/^\$\{\{ steps\.([a-z_][a-z0-9_-]*)\.outputs\.sha \}\}$/)?.[1];
  const noter = [...facts.outputs.values()].map(({ value }) => value?.match(/^\$\{\{ steps\.([a-z_][a-z0-9_-]*)\.outputs\.at \}\}$/)?.[1]).filter(Boolean);
  for (const [index, step] of facts.steps.entries()) {
    const upload = kindOf(step) === 'upload';
    const stepId = step.keys.get('id')?.value;
    if (!(index === own?.index || (fixer && stepId === fixer) || noter.includes(stepId) || kindOf(step) === 'hugs' || upload)) continue;
    for (const [key, { line, value }] of step.keys) {
      if (PROOF_KEYS.has(key) || (upload && key === 'if' && JOB_IFS.has(value))) continue;
      return { line, why: `${key}: on a step the proof rests on in the job ${id}` };
    }
  }
  return null;
}
const REV_PARSE = /^echo "sha=\$\(git rev-parse HEAD\)" ?>> ?"(?:\$GITHUB_OUTPUT|\$\{GITHUB_OUTPUT\})"$/;
const NOTE = /^echo "at=\$\(date -u \+%Y-%m-%dT%H:%M:%SZ\)" ?>> ?"(?:\$GITHUB_OUTPUT|\$\{GITHUB_OUTPUT\})"$/;
// A job that notes the start of the run before it reads its commit: its output is the at of a step that writes the
// time in UTC, and that step comes before its checkout of the repository.
function notesStart(facts, output, showcase) {
  const m = facts.outputs.get(output)?.value.match(/^\$\{\{ steps\.([a-z_][a-z0-9_-]*)\.outputs\.at \}\}$/);
  const own = ownCheckout(facts, showcase);
  const at = m ? facts.steps.findIndex((step) => step.keys.get('id')?.value === m[1]) : -1;
  return Boolean(own && at >= 0 && at < own.index && NOTE.test(facts.steps[at].keys.get('run')?.value ?? ''));
}

// A job that fixes the commit it checked out: its checkout has no ref:, the step right after it writes
// `git rev-parse HEAD` as sha, and the output sha of the job is that step's.
function fixes(facts, showcase) {
  const own = ownCheckout(facts, showcase);
  const m = facts.outputs.get('sha')?.value.match(/^\$\{\{ steps\.([a-z_][a-z0-9_-]*)\.outputs\.sha \}\}$/);
  const next = own && facts.steps[own.index + 1];
  return Boolean(own && !own.step.with.has('ref') && m && next?.keys.get('id')?.value === m[1] && REV_PARSE.test(next.keys.get('run')?.value ?? ''));
}

// The chain from the job whose sha the guard holds to the job that built the artifact, in the forms of the OctoLab
// showcases and the starter; null when it holds, else the line and the reason.
//   the job that built it fixes the commit it checked out (the tap);
//   it forwards the sha of a job it needs that fixes its commit, and checks out that very sha (install, skills, the
//     starter);
//   the guard holds the sha of a job that fixes its commit, and the job that built it checks out that sha (vanity).
const HUGS_INPUTS = new Set(['command', 'root', 'out', 'manifest']);
function chainOf(lines, block, jobs, from, built, attempt, started, showcase, writes = []) {
  const read = (id) => {
    const job = jobs.find((item) => item.id === id);
    if (!job) return { bad: { line: null, why: `no job ${id}` } };
    const facts = factsOf(lines, block, job.from, job.to);
    const loose = facts.bad ? null : unsteady(facts, id, showcase);
    return loose ? { bad: loose } : facts;
  };
  const target = read(built);
  if (target.bad) return target.bad;
  if (!target.steps.some((step) => kindOf(step) === 'upload')) return { line: null, why: `the job ${built} uploads no artifact of Pages` };
  // one producer: the artifact the deploy takes is the one this job uploads, named by the attempt that built it
  const producers = lines.flatMap((text, index) => (/^ *#/.test(text) ? [] : [...text.matchAll(/actions\/upload-pages-artifact/gi)].map(() => index + 1)));
  if (producers.length !== 1) return { line: producers[1] ?? null, why: 'more than one job uploads a Pages artifact' };
  // and no other name of the file is github-pages-: the text stands twice, in the upload and in the deploy
  const named = lines.flatMap((text, index) => (/^ *#/.test(text) ? [] : [...text.matchAll(/github-pages-/gi)].map(() => index + 1)));
  if (named.length > 2) return { line: named.find((line) => !/(?:name: |artifact_name: |\{ name: ')github-pages-\$\{\{ (?:github\.run_attempt|needs\.[a-z0-9_-]+\.outputs\.[a-z0-9_-]+) \}\}/.test(lines[line - 1])) ?? named[2], why: 'another name in the file is github-pages-' };
  const outputOf = target.outputs.get(attempt);
  if (outputOf?.value !== '${{ github.run_attempt }}') return { line: outputOf?.line ?? null, why: `the output ${attempt} of the job ${built} is not the attempt of the run` };
  const own = ownCheckout(target, showcase);
  if (!own) return { line: null, why: `the job ${built} has no one checkout of the repository the survey reads` };
  // the job builds from the root of the workspace, into _site, and uploads _site, as every OctoLab showcase does
  for (const step of target.steps) {
    if (kindOf(step) === 'hugs' && (step.with.get('command')?.value ?? 'build') === 'build') {
      // where the build writes in the workspace: out, and a manifest that is not in the temporary folder
      const out = step.with.get('out');
      writes.push({ path: out?.value ?? '_site', line: out?.line ?? step.line, input: 'out' });
      const manifest = step.with.get('manifest');
      if (manifest && !manifest.value.startsWith('${{ runner.temp }}/')) writes.push({ path: manifest.value, line: manifest.line, input: 'manifest' });
    }
    if (kindOf(step) === 'hugs') {
      if (step.flow) return { line: step.keys.get('with').line, why: `Hugs in the job ${built} takes its inputs on one line` };
      for (const [name, input] of step.with) if (!HUGS_INPUTS.has(name)) return { line: input.line, why: `Hugs in the job ${built} takes ${name}` };
      const command = step.with.get('command');
      if (command && command.value !== 'check' && command.value !== 'build') return { line: command.line, why: `Hugs in the job ${built} runs ${command.value}` };
      for (const [name, allowed] of [['root', '.'], ['out', '_site']]) {
        const input = step.with.get(name);
        if (input && input.value !== allowed) return { line: input?.line ?? step.line, why: `Hugs in the job ${built} has ${name} other than ${allowed}` };
      }
    }
    if (kindOf(step) === 'upload' && step.with.get('path')?.value !== '_site') return { line: step.with.get('path')?.line ?? step.line, why: `the job ${built} uploads another folder than _site` };
    if (kindOf(step) === 'upload') {
      for (const [name, input] of step.with) if (name !== 'name' && name !== 'path') return { line: input.line, why: `the upload in the job ${built} takes ${name}` };
    }
    if (kindOf(step) === 'upload' && step.with.get('name')?.value !== 'github-pages-${{ github.run_attempt }}') return { line: step.with.get('name')?.line ?? step.line, why: `the job ${built} names its artifact other than github-pages-\${{ github.run_attempt }}` };
  }
  // the order: every checkout, then the steps of Hugs, a build among them (build is the command action.yml runs by
  // default), then the upload
  const kinds = target.steps.map((step) => {
    const kind = kindOf(step);
    if (kind === 'checkout' || kind === 'upload') return kind;
    if (kind === 'hugs') return (step.with.get('command')?.value ?? 'build') === 'build' ? 'build' : 'hugs';
    return null;
  });
  const first = kinds.findIndex((kind) => kind === 'build' || kind === 'hugs');
  const upload = kinds.indexOf('upload');
  if (!kinds.includes('build')) return { line: target.steps[upload].line, why: `the job ${built} builds no site with Hugs before its upload` };
  const late = kinds.findIndex((kind, index) => (kind === 'checkout' && index > first) || ((kind === 'build' || kind === 'hugs') && index > upload));
  if (late >= 0) return { line: target.steps[late].line, why: kinds[late] === 'checkout' ? `a checkout in the job ${built} after a step of Hugs` : `a step of Hugs in the job ${built} after its upload` };
  const ref = own.step.with.get('ref');
  // the job that reads the commit the guard holds, and notes the start of the run before it
  const noted = (reader) => {
    let id = started.job;
    let facts = read(id);
    if (facts.bad) return facts.bad;
    let output = started.output;
    const forwarded = facts.outputs.get(output)?.value.match(OUTPUT);
    if (forwarded && facts.needs.includes(forwarded[1])) {
      id = forwarded[1];
      output = forwarded[2];
      facts = read(id);
      if (facts.bad) return facts.bad;
    }
    if (id !== reader || !notesStart(facts, output, showcase)) return { line: null, why: `started is not the time the job ${reader} notes before it checks out the commit` };
    return null;
  };
  // with no sha the guard holds the commit of the event: the build checks out that one, with no ref, or the sha of a
  // job that fixed the commit it checked out with no ref, the same commit
  if (from === null) {
    if (!ref) return noted(built);
    const m = ref.value.match(/^\$\{\{ needs\.([a-z_][a-z0-9_-]*)\.outputs\.sha \}\}$/);
    if (!m || !target.needs.includes(m[1])) return { line: ref.line, why: `the guard holds the commit of the event, and the job ${built} checks out ${ref.value}` };
    const source = read(m[1]);
    if (source.bad || !fixes(source, showcase)) return source.bad ?? { line: ref.line, why: `the job ${m[1]} does not fix the commit it checked out` };
    return noted(m[1]);
  }
  if (from === built) {
    if (fixes(target, showcase)) return noted(built);
    const forwarded = target.outputs.get('sha');
    const m = forwarded?.value.match(/^\$\{\{ needs\.([a-z_][a-z0-9_-]*)\.outputs\.sha \}\}$/);
    if (!m || !target.needs.includes(m[1]) || ref?.value !== forwarded.value) return { line: ref?.line ?? forwarded?.line ?? own.step.line, why: `the job ${built} does not check out the sha it gives the guard` };
    const source = read(m[1]);
    if (source.bad || !fixes(source, showcase)) return source.bad ?? { line: null, why: `the job ${m[1]} does not fix the commit it checked out` };
    return noted(m[1]);
  }
  const source = read(from);
  if (source.bad || !fixes(source, showcase)) return source.bad ?? { line: null, why: `the job ${from} does not fix the commit it checked out` };
  if (!target.needs.includes(from) || ref?.value !== `\${{ needs.${from}.outputs.sha }}`) return { line: ref?.line ?? own.step.line, why: `the job ${built} does not check out the sha of ${from}` };
  return noted(from);
}

// One place that names deploy-pages, in a file readFile reads: what the survey reads there.
function readDeploy(lines, jobs, line, block, showcase) {
  const job = jobs?.find((item) => item.from < line && line <= item.to);
  if (!job) return { line, status: 'unreadable', at: line, why: 'not in a job under jobs: the survey reads' };
  const read = readJob(lines, job.from, job.to);
  if (read.bad) return { line, status: 'unproven', at: read.bad.line, why: read.bad.why };
  const k = read.steps.findIndex((step) => step.keys.get('uses')?.line === line);
  const deploy = read.steps[k];
  if (!deploy || kindOf(deploy) !== 'deploy') return { line, status: 'unreadable', at: line, why: 'not the uses: of a step' };
  const guard = read.steps[k - 1];
  if (!guard || kindOf(guard) !== 'hugs') return { line, status: 'unguarded', at: line, why: 'no guard of Hugs right before it' };
  const missed = unread(lines, job.from, job.to, read.steps);
  if (missed) return { line, status: 'unproven', at: missed.line, why: missed.why };
  const writes = [];
  const outside = outsideShape(read, guard, deploy, (from, built, attempt, started) => chainOf(lines, block, jobs, from, built, attempt, started, showcase, writes));
  return outside ? { line, status: 'unproven', at: outside.line, why: outside.why } : { line, status: 'proven', at: null, why: null, guard: guard.keys.get('uses').value.split('@')[1], writes };
}

async function readShowcase(repository, source) {
  const paths = await source.paths();
  const config = await source.read('hugs.json');
  const shown = { repository, where: source.where, read: true, config: config === null ? null : json(config, `${repository}/hugs.json`) };
  const type = shown.config?.type ?? null;
  const workflow = paths.filter((path) => /^\.github\/(workflows\/[^/]+|actions\/.+\/action)\.ya?ml$/.test(path) || path === 'package.json');
  const records = type ? recordsOf(type, paths) : [];
  const files = await readAll(source, [...workflow, ...(paths.includes('.github/dependabot.yml') ? ['.github/dependabot.yml'] : []), ...records]);
  const dependabot = files.get('.github/dependabot.yml') ?? '';
  const ecosystems = new Set([...dependabot.matchAll(/package-ecosystem:\s*['"]?([a-z-]+)/g)].map((m) => m[1]));
  // a file the tree lists and the read does not give is named, never counted as empty
  shown.unread = [...workflow, ...records].filter((path) => files.get(path) === null);
  shown.ownership = paths.includes('ownership.yml');
  // every step that deploys to Pages comes right after the guard of Hugs, the step that came with Hugs v0.2.0
  // a file of workflows the survey cannot read line by line is one finding, and none of it counts
  shown.unreadable = workflow.filter((path) => files.get(path) !== null && path !== 'package.json').flatMap((path) => {
    const read = readFile(files.get(path));
    return read.bad ? [{ path, ...read.bad }] : [];
  });
  const deploys = workflow.filter((path) => files.get(path) !== null && path !== 'package.json').flatMap((path) => deploysOf(files.get(path), repository).map((deploy) => ({ ...deploy, file: path })));
  // the places the build writes are free in the repository it checks out: no link, folder or file stands there that
  // the build would write into or through (read without following a link)
  for (const deploy of deploys) {
    for (const write of (deploy.status === 'proven' && source.stands ? deploy.writes : [])) {
      const what = await source.stands(write.path);
      if (!what) continue;
      Object.assign(deploy, { status: 'unproven', at: write.line, why: `${write.input}: ${what} stands at ${write.path} in the repository, and the build would write into it` });
      break;
    }
  }
  shown.deploys = deploys.map(({ file, writes, ...deploy }) => ({ ...deploy, outside: deploy.at, at: `${file}:${deploy.line}` }));
  const covered = coversReader(dependabot);
  if (!files.has(READER)) {
    shown.readerProblem = 'missing ' + READER + ': pin the catalog action once for CI and delivery';
  } else {
    try { readerOf(files, `octomation/${type}-action`); }
    catch (error) {
      if (!(error instanceof SurveyError)) throw error;
      shown.readerProblem = error.message;
    }
    if (!covered) shown.coverageProblem = 'check Dependabot coverage of / and /.github/actions/* for github-actions';
  }
  shown.pins = workflow.filter((path) => files.get(path) !== null).flatMap((path) => pinsOf(path, files.get(path))).map((pin) => ({ ...pin, moved_by: pin.file === READER && !covered ? 'by hand' : moverOf(pin, ecosystems) }));
  shown.records = records.filter((path) => files.get(path) !== null).map((path) => {
    const record = json(files.get(path), `${repository}/${path}`) ?? {};
    return { file: path, repository: record.repository ?? null, name: record.project?.name ?? null, tag: record.tag ?? null, profile: record.profile ?? null, written_by: record.written_by ?? null, ...(type === 'changelog' ? { project: path.split('/')[1], published_at: record.published_at ?? null } : {}) };
  });
  if (type === 'changelog') shown.records = newestAnnouncements(shown.records).map(({ project, published_at, ...record }) => record);
  return shown;
}

// --- the survey ---------------------------------------------------------------------------------------------------

async function familyOf({ family, net, offline, cwd }) {
  if (family) {
    const path = resolve(cwd, family);
    if (!existsSync(path)) fail(`${path}: no family.json there`);
    const lock = join(dirname(path), 'family.lock.json');
    return { where: path, family: json(readFileSync(path, 'utf8'), path), lock: existsSync(lock) ? json(readFileSync(lock, 'utf8'), lock) : null };
  }
  if (existsSync(join(cwd, 'family.json'))) return familyOf({ family: join(cwd, 'family.json'), net, offline, cwd });
  if (offline) fail('no family.json in this folder: name one with --family, or run without --offline to read the family of octolab/hugs');
  const text = await net.raw(HUGS, 'HEAD', 'family.json');
  if (text === null) fail(`${HUGS}: no family.json on its default branch; name a family with --family`);
  const lock = await net.raw(HUGS, 'HEAD', 'family.lock.json');
  return { where: `github.com/${HUGS}/family.json`, family: json(text, `${HUGS}/family.json`), lock: lock === null ? null : json(lock, `${HUGS}/family.lock.json`) };
}

// a lock holds the hugs.json of a showcase of skills without its bundles: a change of a bundle needs no new lock
const unbundled = (config) => { if (!config || typeof config !== 'object' || Array.isArray(config) || config.type !== 'skills') return config; const { bundles, ...rest } = config; return rest; };
const canonical = (value) => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

export async function survey({ family, from = {}, offline = false, net = null, cwd = process.cwd() } = {}) {
  net ??= offline ? null : github();
  const fam = await familyOf({ family, net, offline, cwd });
  const members = fam.family?.showcases;
  if (!Array.isArray(members) || !members.every((entry) => typeof entry === 'string' && REPOSITORY.test(entry))) fail(`${fam.where}: showcases is not a list of owner/repo`);
  for (const repository of Object.keys(from)) if (!members.some((entry) => same(entry, repository))) fail(`--from ${repository}: not a showcase of ${fam.where}`);
  const findings = [];
  const say = (showcase, text) => findings.push({ showcase, text });

  if (fam.lock) {
    const locked = (fam.lock.showcases ?? []).map((entry) => entry.repository);
    if (locked.join(' ') !== members.join(' ')) say(null, `the lock holds ${locked.join(', ') || 'nothing'}, and family.json names ${members.join(', ')}: take the lock again with node hub/hugs.mjs lock`);
  } else say(null, 'no family.lock.json next to family.json: take it with node hub/hugs.mjs lock');

  const showcases = [];
  for (const repository of members) {
    const dir = Object.entries(from).find(([name]) => same(name, repository))?.[1];
    if (!dir && offline) { showcases.push({ repository, read: false }); say(repository, 'not read: --offline, and no --from names a checkout of it'); continue; }
    showcases.push(await readShowcase(repository, dir ? localSource(dir) : githubSource(net, repository)));
  }

  // the tags of Hugs and of every action in sight, when the network is there
  const repositories = new Set([HUGS]);
  for (const shown of showcases.filter((entry) => entry.read)) {
    for (const pin of shown.pins) if (same(pin.repository, HUGS) || ACTIONS.has(pin.repository.split('/')[1])) repositories.add(pin.repository);
    for (const record of shown.records) { const writer = writerOf(record.written_by); if (writer) repositories.add(writer.action); }
  }
  // the release tags of each repository, when GitHub gave the whole list: an empty list, or one of prereleases only,
  // is an answer too, a repository with no release. A list GitHub did not give, or gave in part, is unread.
  const tags = {};
  const unreadTags = new Set();
  if (net) {
    for (const repository of repositories) {
      const list = [];
      let whole = false;
      for (let page = 1; page <= 50; page++) {
        const part = await net.api(`/repos/${repository}/tags?per_page=100&page=${page}`);
        if (!Array.isArray(part)) break;
        list.push(...part);
        if (part.length < 100) { whole = true; break; }
      }
      if (whole) tags[repository] = Object.fromEntries(list.filter((tag) => TAG.test(tag.name ?? '')).map((tag) => [tag.name, tag.commit?.sha]));
      else unreadTags.add(repository);
    }
  } else for (const repository of repositories) unreadTags.add(repository);
  const tagOfSha = (repository, sha) => Object.entries(tags[repository] ?? {}).filter(([, commit]) => commit === sha).map(([name]) => name).sort(compare).at(-1) ?? null;

  // a guard is proven only in a release of Hugs that has it: when the tags of Hugs are read, its commit must be the
  // commit of a release tag, v0.2.0 or later; when they are unread, the finding about the tags says so
  for (const shown of showcases.filter((entry) => entry.read)) {
    for (const deploy of shown.deploys ?? []) {
      if (deploy.status !== 'proven' || !tags[HUGS]) continue;
      const release = tagOfSha(HUGS, deploy.guard);
      if (!release) Object.assign(deploy, { status: 'unproven', outside: deploy.line, why: `the guard pins octolab/hugs at ${deploy.guard.slice(0, 7)}, the commit of no release tag, so the survey cannot tell it has the guard` });
      else if (compare(release, GUARD_SINCE) < 0) Object.assign(deploy, { status: 'unproven', outside: deploy.line, why: `octolab/hugs ${release} has no command guard, which came with ${GUARD_SINCE}` });
    }
  }

  // the pins that count: Hugs and the actions
  for (const shown of showcases.filter((entry) => entry.read)) {
    shown.pins = shown.pins.filter((pin) => same(pin.repository, HUGS) || ACTIONS.has(pin.repository.split('/')[1]) || [...repositories].some((name) => same(name, pin.repository)));
    for (const pin of shown.pins) {
      const known = pin.sha ? tagOfSha(pin.repository, pin.sha) : null;
      if (tags[pin.repository] && pin.sha && !known) say(shown.repository, `${pin.file}:${pin.line} pins ${pin.repository} at ${pin.sha.slice(0, 7)}, the commit of no release tag`);
      if (known && pin.tag && pin.tag !== known) say(shown.repository, `${pin.file}:${pin.line} says ${pin.tag} of ${pin.repository}, and the commit is of ${known}`);
      pin.tag = known ?? pin.tag;
      if (!pin.sha) say(shown.repository, `${pin.file}:${pin.line} pins ${pin.repository} by ${pin.ref}, not by the commit of a release tag`);
    }
  }

  // the newest release of each: its release tags when GitHub gave them, none when it gave no release tag; only when
  // the tags are unread, the newest version in sight, which a comment or a record names and nobody proved
  const latest = {};
  for (const repository of repositories) {
    if (tags[repository]) { latest[repository] = Object.keys(tags[repository]).length ? newest(Object.keys(tags[repository])) : null; continue; }
    if (unreadTags.has(repository)) say(repository, `the tags of ${repository} are unread (${net ? 'GitHub gave no whole list' : '--offline'}): its newest release here is the newest version the showcases name, which no tag proved`);
    const seen = [];
    for (const shown of showcases.filter((entry) => entry.read)) {
      for (const pin of shown.pins) if (same(pin.repository, repository) && pin.tag) seen.push(pin.tag);
      for (const record of shown.records) { const writer = writerOf(record.written_by); if (writer && same(writer.action, repository)) seen.push(writer.version); }
    }
    latest[repository] = newest(seen);
  }

  const hugsVersions = new Set();
  for (const shown of showcases.filter((entry) => entry.read)) {
    const { repository } = shown;
    for (const path of shown.unread) say(repository, `${path}: listed in the tree, and the read gives no file; run the survey again`);
    if (!shown.config) { say(repository, 'has no hugs.json: it is not a showcase of Hugs'); continue; }
    if (shown.readerProblem) say(repository, shown.readerProblem);
    if (shown.coverageProblem) say(repository, shown.coverageProblem);
    if (!shown.ownership) say(repository, 'has no ownership.yml: the actions refuse to publish into it until it holds one, empty for no names');
    for (const { path, line, why } of shown.unreadable) say(repository, `${path}:${line} is unreadable for the survey (${why}): it reads nothing of ${path}, pins and deploys included; a person reads it`);
    for (const deploy of shown.deploys) {
      if (deploy.status === 'unreadable' && shown.unreadable.some((file) => deploy.at.startsWith(`${file.path}:`))) continue;
      const file = deploy.at.split(':')[0];
      if (deploy.status === 'unguarded') say(repository, `${deploy.at} deploys to Pages without the guard of Hugs right before it: add command: guard of octolab/hugs v0.2.0 or later as the step before actions/deploy-pages, in the same job`);
      if (deploy.status === 'unproven') say(repository, `${deploy.at} deploys to Pages, and the guard is not proven: ${file}:${deploy.outside} is outside the shape the survey certifies (${deploy.why}). A person reads whether a refusal of the guard stops this deploy; the deploy job of the starter is the shape`);
      if (deploy.status === 'unreadable') say(repository, `${deploy.at} names actions/deploy-pages where the survey reads no step: a deploy it cannot read (${deploy.why}); a person reads it`);
    }
    if (fam.lock) {
      const entry = (fam.lock.showcases ?? []).find((item) => same(item.repository, repository));
      if (entry && canonical(unbundled(entry.config)) !== canonical(unbundled(shown.config))) say(repository, 'its hugs.json differs from the lock of the family: take the lock again and release Hugs, so its neighbours see it');
    }
    const hugs = shown.pins.filter((pin) => same(pin.repository, HUGS));
    const versions = [...new Set(hugs.map((pin) => pin.tag ?? pin.ref))];
    versions.forEach((version) => hugsVersions.add(version));
    // absence is told only from files the survey read: an unread or unreadable file of workflows may pin it
    const unknown = [...shown.unread.filter((path) => path.startsWith('.github/')), ...shown.unreadable.map((file) => file.path)];
    if (!hugs.length && unknown.length) say(repository, `the survey cannot tell whether a workflow pins octolab/hugs: it could not read ${unknown.join(', ')}`);
    else if (!hugs.length) say(repository, 'no workflow pins octolab/hugs: Hugs neither checks nor builds it');
    if (versions.length > 1) say(repository, `its workflows pin ${versions.length} versions of Hugs: ${versions.join(', ')}`);
    const behind = versions.filter((version) => latest[HUGS] && compare(version, latest[HUGS]) < 0);
    if (behind.length) say(repository, `takes Hugs ${behind.join(', ')}, and the newest is ${latest[HUGS]}: ${hugs.every((pin) => pin.moved_by === 'Dependabot') ? 'merge the pull request of Dependabot, or move the pin by hand' : 'move the pin by hand'}`);
    const actions = new Map();
    for (const pin of shown.pins.filter((item) => !same(item.repository, HUGS))) {
      if (pin.tag && latest[pin.repository] && compare(pin.tag, latest[pin.repository]) < 0) say(repository, `${pin.file}:${pin.line} pins ${pin.repository} ${pin.tag}, and the newest is ${latest[pin.repository]}: ${pin.moved_by === 'Dependabot' ? 'Dependabot moves it' : 'move it by hand'}`);
      if (pin.tag) actions.set(pin.repository, [...(actions.get(pin.repository) ?? []), pin.tag]);
    }
    // readers before writers: a record of a newer action than the showcase checks with
    const newer = new Map();
    const old = new Map();
    for (const record of shown.records) {
      const writer = writerOf(record.written_by);
      if (!writer) continue;
      const reader = [...actions.entries()].find(([name]) => same(name, writer.action))?.[1];
      if (reader && reader.some((tag) => compare(tag, writer.version) < 0)) newer.set(writer.action + '@' + writer.version, (newer.get(writer.action + '@' + writer.version) ?? 0) + 1);
      if (Object.hasOwn(latest, writer.action) && latest[writer.action] && compare(writer.version, latest[writer.action]) < 0) {
        const key = `${writer.action}@${writer.version}`;
        old.set(key, [...(old.get(key) ?? []), record]);
      }
    }
    for (const [writer, count] of newer) say(repository, `${count} ${count === 1 ? 'record' : 'records'} written by ${writer}, newer than the version its workflows check with: move the pin of the showcase first`);
    for (const [writer, records] of old) {
      const derived = records.filter((record) => record.profile === 'derived').length;
      const names = [...new Set(records.map((record) => record.repository ?? record.name))].sort();
      const what = shown.config.type === 'changelog' ? `${records.length === 1 ? 'project' : 'projects'} announced last with` : `${records.length === 1 ? 'card' : 'cards'} written by`;
      say(repository, `${records.length} ${what} ${writer}, older than ${latest[writer.split('@')[0]]}${derived ? ` (${derived} derived, never published by their project)` : ''}: ${names.join(', ')}`);
    }
  }
  if (hugsVersions.size > 1) say(null, `the showcases take ${hugsVersions.size} versions of Hugs: ${[...hugsVersions].sort(compare).join(', ')}`);

  return {
    family: { name: fam.family.name ?? null, site: fam.family.site ?? null, where: fam.where, locked: Boolean(fam.lock) },
    latest,
    showcases: showcases.map((shown) => (shown.read ? {
      repository: shown.repository,
      where: shown.where,
      read: true,
      type: shown.config?.type ?? null,
      site: shown.config?.site ?? null,
      pins: shown.pins.map(({ repository, ref, sha, tag, form, moved_by, file, line }) => ({ repository, ref, sha, tag, form, moved_by, file, line })),
      records: shown.records.length,
      profiles: count(shown.records.map((record) => record.profile)),
      written_by: count(shown.records.map((record) => record.written_by)),
      publishers: shown.records,
      unread: shown.unread,
      deploys: (shown.deploys ?? []).map(({ at, status }) => ({ at, status })),
    } : shown)),
    findings,
  };
}

function count(values) {
  const out = {};
  for (const value of values) if (value !== null) out[value] = (Object.hasOwn(out, value) ? out[value] : 0) + 1;
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}

// --- the report ---------------------------------------------------------------------------------------------------

export function report(result) {
  const lines = [`family ${result.family.name} (${result.family.site}), from ${result.family.where}`];
  const known = Object.entries(result.latest).filter(([, tag]) => tag).map(([repository, tag]) => `${repository} ${tag}`);
  if (known.length) lines.push(`newest: ${known.join(', ')}`);
  const pairs = (object) => Object.entries(object).map(([key, value]) => `${key} ${value}`).join(', ') || 'none';
  for (const shown of result.showcases) {
    lines.push('', `${shown.repository}${shown.read ? `  ${shown.type ?? '(no hugs.json)'}  ${shown.site ?? ''}  [${shown.where}]` : '  not read'}`);
    if (!shown.read) continue;
    for (const pin of shown.pins) lines.push(`  pin      ${pin.repository} ${pin.sha ? pin.sha.slice(0, 7) : pin.ref} ${pin.tag ?? '(no tag)'}  ${pin.form}, ${pin.moved_by}  ${pin.file}:${pin.line}`);
    const what = shown.type === 'changelog' ? 'projects' : 'cards';
    lines.push(`  ${what.padEnd(8)} ${shown.records}${Object.keys(shown.profiles).length ? `: ${pairs(shown.profiles)}` : ''}`);
    if (shown.records) lines.push(`  writers  ${pairs(shown.written_by)}`);
  }
  lines.push('', result.findings.length ? 'findings' : 'findings: none');
  for (const finding of result.findings) lines.push(`  - ${finding.showcase ? `${finding.showcase}: ` : ''}${finding.text}`);
  return lines.join('\n');
}

const FLAGS = new Set(['--family', '--from', '--offline', '--json']);

export function parse(argv) {
  const options = { from: {}, offline: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (!FLAGS.has(flag)) fail(`${flag}: not an option; the options are ${[...FLAGS].join(', ')}`);
    if (flag === '--offline' || flag === '--json') { options[flag.slice(2)] = true; continue; }
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) fail(`${flag} needs a value`);
    if (flag === '--family') {
      if (options.family) fail('--family is given twice');
      options.family = value;
      continue;
    }
    const at = value.indexOf('=');
    const [repository, dir] = at < 0 ? [value, ''] : [value.slice(0, at), value.slice(at + 1)];
    if (!REPOSITORY.test(repository) || !dir) fail(`--from ${value}: not <owner/repo>=<dir>`);
    options.from[repository] = resolve(dir);
  }
  return options;
}

export async function main(argv, { log = console.log } = {}) {
  const options = parse(argv);
  const result = await survey(options);
  log(options.json ? JSON.stringify(result, null, 2) : report(result));
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof SurveyError)) throw error;
    console.error(`survey: ${error.message}`);
    process.exit(1);
  }
}
