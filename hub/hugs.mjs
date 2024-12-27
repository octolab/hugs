#!/usr/bin/env node
// Hugs on the command line: check a showcase, build its site, take the lock of a family, build the site of a family,
// guard the deploy of a site.
//
//   node hub/hugs.mjs check --root <dir> --repository <owner/repo>
//   node hub/hugs.mjs build --root <dir> --repository <owner/repo> --out <dir> [--family <lock>] [--manifest <file>]
//   node hub/hugs.mjs lock [--family <family.json>] [--from <owner/repo>=<dir> ...]
//   node hub/hugs.mjs site --out <dir> --from <owner/repo>=<dir> ... [--family <lock>] [--manifest <file>] [--notes <owner/repo>=<dir>]
//   GH_TOKEN=<token> node hub/hugs.mjs guard --repository <owner/repo> --sha <commit> --started <UTC time> --attempt <n>
//
// check stops at the first error and names the file and the reason; past the six steps of the contract it also makes
// the site in memory, so a showcase it passes is one build can build. build checks first. Without --family a showcase
// is built with the lock of Hugs itself; a showcase that is not in the lock is built without its neighbours. lock
// reads the hugs.json of every showcase of family.json from the folder --from names, or from GitHub. site builds the
// landing and the front doors of a family from the folders of all its showcases, and the release notes of Hugs: those
// --notes names, or those of this repository, docs/content/changelog/, with the repository of Hugs on GitHub taken from
// GITHUB_REPOSITORY or from the remote origin of this repository. guard tells whether the build of a commit may go live
// over the site of GitHub Pages live now (deploy.mjs), with the API at GITHUB_API_URL, the commit of the event in
// GITHUB_SHA and the attempt of the run in GITHUB_RUN_ATTEMPT when they are set; a refusal exits with 1.

import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CheckError, REPOSITORY } from './showcase.mjs';
import { buildShowcase, buildFamily } from './build.mjs';
import { FAMILY, HUGS, LOCK, lock } from './family.mjs';
import { known } from './shell.mjs';
import { ATTEMPT, guard, SHA, timeOf } from './deploy.mjs';

const USAGE = {
  check: [{ '--root': 1, '--repository': 1 }, '--root <dir>, --repository <owner/repo>'],
  build: [{ '--root': 1, '--repository': 1, '--out': 1, '--family': 1, '--manifest': 1 }, '--root <dir>, --repository <owner/repo>, --out <dir>, --family <lock>, --manifest <file>'],
  lock: [{ '--family': 1, '--from': 1 }, '--family <family.json>, --from <owner/repo>=<dir>'],
  site: [{ '--out': 1, '--from': 1, '--family': 1, '--manifest': 1, '--notes': 1 }, '--out <dir>, --from <owner/repo>=<dir>, --family <lock>, --manifest <file>, --notes <owner/repo>=<dir>'],
  guard: [{ '--repository': 1, '--sha': 1, '--started': 1, '--attempt': 1 }, '--repository <owner/repo>, --sha <commit>, --started <UTC time>, --attempt <attempt of the build>'],
};

// The values of a flag, in order; a flag given once more than it may be is an error.
const values = (args, name) => args.flatMap((arg, index) => (arg === name && index % 2 === 0 ? [args[index + 1]] : []));
const one = (args, name) => {
  const all = values(args, name);
  if (all.length > 1) throw new CheckError(`${name} is given ${all.length} times`);
  return all[0];
};
const need = (args, name) => { const value = one(args, name); if (!value) throw new CheckError(`${name} is required`); return value; };
const repositoryOf = (args) => {
  const repository = need(args, '--repository');
  if (!REPOSITORY.test(repository)) throw new CheckError(`--repository ${repository}: not owner/repo`);
  return repository;
};
const pairOf = (flag, pair) => {
  const at = pair.indexOf('=');
  const [repository, folder] = at < 0 ? [pair, ''] : [pair.slice(0, at), pair.slice(at + 1)];
  if (!REPOSITORY.test(repository) || !folder) throw new CheckError(`${flag} ${pair}: not <owner/repo>=<dir>`);
  return [repository, resolve(folder)];
};
const fromOf = (args) => Object.fromEntries(values(args, '--from').map((pair) => pairOf('--from', pair)));

// The release notes of Hugs and their picture: docs/content/changelog/ and docs/public/thumb.png of a repository.
const NOTES = join('docs', 'content', 'changelog');
const thumbOf = (dir) => { const file = resolve(dir, '..', '..', 'public', 'thumb.png'); return existsSync(file) ? file : null; };
// The repository of Hugs on GitHub: the one of the workflow, or the remote origin of this repository.
function hugsRepository() {
  if (REPOSITORY.test(process.env.GITHUB_REPOSITORY || '')) return process.env.GITHUB_REPOSITORY;
  const origin = spawnSync('git', ['-C', HUGS, 'remote', 'get-url', 'origin'], { encoding: 'utf8' });
  const found = origin.status === 0 ? origin.stdout.trim().match(/github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/) : null;
  if (!found || !REPOSITORY.test(found[1])) throw new CheckError(`${NOTES}: the release notes need the repository of Hugs on GitHub: set GITHUB_REPOSITORY, or name it with --notes <owner/repo>=<dir>`);
  return found[1];
}
const notesOf = (args) => {
  const pair = one(args, '--notes');
  if (pair) {
    const [repository, dir] = pairOf('--notes', pair);
    if (!existsSync(dir) || !readdirSync(dir, { withFileTypes: true }).some((entry) => entry.isFile() && entry.name.endsWith('.md'))) throw new CheckError(`--notes ${pair}: no release note, <tag>.md, in that folder`);
    return { dir, repository, thumb: thumbOf(dir) };
  }
  const dir = join(HUGS, NOTES);
  return existsSync(dir) ? { dir, repository: hugsRepository(), thumb: thumbOf(dir) } : null;
};

// A warning does not stop a command: it names what the site leaves out, on stderr.
export async function main(argv, { log = console.log, warn = (line) => console.error(`hugs: warning: ${line}`), env = process.env, ask = fetch } = {}) {
  const [command, ...args] = argv;
  if (!Object.hasOwn(USAGE, command)) throw new CheckError(`the command ${command ?? '(none)'} is not one of ${Object.keys(USAGE).join(', ')}`);
  const [takes, usage] = USAGE[command];
  try { known(args, takes, usage); } catch (error) { throw new CheckError(error.message); }
  if (command === 'check') {
    // the six steps of the contract, then the site made in memory: what the build would refuse, check refuses too
    const { show } = await buildShowcase({ root: resolve(need(args, '--root')), repository: repositoryOf(args), dry: true });
    for (const line of show.warnings) warn(line);
    const counts = show.config.type === 'changelog' ? `${show.announcements.length} announcements` : `${show.cards.length} cards, ${show.cards.flatMap((card) => card.versions).length} versions`;
    log(`${show.repository}: a showcase of ${show.config.type} at ${show.config.site}, ${counts}: ok`);
    return show;
  }
  if (command === 'build') {
    const out = resolve(need(args, '--out'));
    const manifest = one(args, '--manifest');
    const built = await buildShowcase({ root: resolve(need(args, '--root')), repository: repositoryOf(args), out, family: resolve(one(args, '--family') || LOCK), manifest: manifest && resolve(manifest) });
    for (const line of built.show.warnings) warn(line);
    log(`built ${built.written.length} files into ${out}`);
    return built;
  }
  if (command === 'guard') {
    const repository = repositoryOf(args);
    const sha = need(args, '--sha');
    if (!SHA.test(sha)) throw new CheckError(`--sha ${sha}: not the 40 hex digits of a commit`);
    const started = need(args, '--started');
    if (Number.isNaN(timeOf(started))) throw new CheckError(`--started ${started}: not a UTC time, YYYY-MM-DDTHH:MM:SSZ`);
    const attempt = need(args, '--attempt');
    if (!ATTEMPT.test(attempt)) throw new CheckError(`--attempt ${attempt}: not the number of an attempt of the run`);
    const token = env.GH_TOKEN || env.GITHUB_TOKEN;
    if (!token) throw new CheckError('the deployments are read from the GitHub API: set GH_TOKEN');
    let verdict;
    try {
      verdict = await guard({ repository, sha, started, attempt, token, event: env.GITHUB_SHA || '', rerun: env.GITHUB_RUN_ATTEMPT || '', api: env.GITHUB_API_URL || undefined, ask });
    } catch (error) {
      // a guard that cannot read what is live refuses too, and says so in the run
      log(`::error::${error.message}`);
      throw error;
    }
    for (const line of verdict.lines) log(line);
    return verdict;
  }
  if (command === 'lock') {
    const taken = await lock({ family: resolve(one(args, '--family') || FAMILY), from: fromOf(args) });
    for (const line of taken.warnings) warn(line);
    log(`locked ${taken.showcases.length} showcases into ${taken.out}`);
    return taken;
  }
  const out = resolve(need(args, '--out'));
  const manifest = one(args, '--manifest');
  const built = await buildFamily({ out, from: fromOf(args), family: resolve(one(args, '--family') || LOCK), manifest: manifest && resolve(manifest), notes: notesOf(args) });
  for (const line of built.warnings) warn(line);
  log(`built ${built.written.length} files into ${out}`);
  return built;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const done = await main(process.argv.slice(2));
    // the guard refused the deploy: its annotation is already said
    if (done?.deploy === false) process.exitCode = 1;
  } catch (error) {
    // an error of a showcase or of a command line is said in one line; anything else is a fault of Hugs
    if (!(error instanceof CheckError) && !(error instanceof Error && /^[^\n]+: /.test(error.message))) throw error;
    console.error(`hugs: ${error.message}`);
    process.exit(1);
  }
}
