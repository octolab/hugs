#!/usr/bin/env node
// A starter showcase of one type: hugs.json, an empty ownership.yml, a CI workflow and a docs workflow that run the
// check of the action of the channel and take octolab/hugs by the commit of a release tag, check and build with it
// and guard the deploy with it, the configuration of actionlint, Dependabot, .gitignore, a README, for skills the
// header of the marketplace, and for changelog the package.json that pins the check of changelog-action. It prints
// the files, or writes them into a folder that holds none of them yet, through no symbolic link. It reads nothing but
// its templates.
//
//   node showcase.mjs --type <type> --site https://<host> --hugs <sha> --tag vX.Y.Z
//                     [--marketplace <name>] [--owner <name>] [--write <dir>]
//
// --marketplace is required for skills and refused for any other type; --owner names the owner of the marketplace,
// the marketplace by default. The deploy runs command: guard of the action, which came with Hugs v0.2.0, so an older
// --tag is refused.
//
// The templates keep their dot folders without the dot (github/, claude-plugin/, gitignore), so that no tool takes
// them for the folders of this repository or of a plugin; they are written under their real names. templates/checks/
// holds the steps of the check of each channel, pinned as the showcases of OctoLab pin them; both workflows take
// them, and the build waits for them.

import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATES = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'showcase');
const CHECKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'checks');
// The files of one type only.
const ONLY = { 'claude-plugin': 'skills', 'package.json': 'changelog', 'package-lock.json': 'changelog' };
const REAL = { github: '.github', 'claude-plugin': '.claude-plugin', gitignore: '.gitignore' };

export class ShowcaseError extends Error {}
const fail = (message) => { throw new ShowcaseError(message); };

// The types of the contract, what the docs workflow builds on, the gate of who may publish, and what writes what.
export const TYPES = {
  install: {
    paths: ['catalog/**', 'history/**', 'dist/**'],
    gate: 'PUB_INSTALL',
    layout: [
      ['`catalog/<name>/`', 'octomation/install-action: the card, its script and its icon'],
      ['`history/<name>/<tag>.json`', 'octomation/install-action: one file per version'],
      ['`dist/`', 'by hand, optional: scripts served at the same paths without a card'],
    ],
  },
  brew: {
    tags: true,
    paths: ['catalog/**', 'history/**', 'Formula/**', 'Casks/**'],
    gate: 'PUB_BREW',
    layout: [
      ['`Formula/*.rb`, `Casks/*.rb`', 'the release of each project, with the token of the GitHub App'],
      ['`catalog/<name>/`', 'octomation/brew-action: the card'],
      ['`history/<name>/<tag>.json`', 'octomation/brew-action: one file per version'],
    ],
  },
  vanity: {
    tags: true,
    paths: ['catalog/**', 'history/**', 'modules/**', 'revoked/**'],
    gate: 'PUB_VANITY',
    layout: [
      ['`modules/<module path>.json`', 'octomation/vanity-action: the entry of a module, under the host of the site'],
      ['`catalog/<name>/`', 'octomation/vanity-action: the card'],
      ['`history/<name>/<tag>.json`', 'octomation/vanity-action: one file per version'],
      ['`revoked/<name>.json`', 'the revoke script of the skill of vanity-action'],
    ],
  },
  skills: {
    tags: true,
    paths: ['catalog/**', 'history/**', 'plugins/**', '.claude-plugin/**'],
    gate: 'PUB_SKILLS',
    layout: [
      ['`plugins/<tool>/`', 'octomation/skills-action: the plugin, its provenance and the copy of every skill'],
      ['`catalog/<tool>/`', 'octomation/skills-action: the card'],
      ['`history/<tool>/<tag>.json`', 'octomation/skills-action: one file per version'],
      ['`.claude-plugin/marketplace.json`', 'the header by hand, its name the marketplace of `hugs.json`; the entries by octomation/skills-action'],
    ],
  },
  changelog: {
    paths: ['history/**', 'package.json', 'package-lock.json'],
    gate: 'PUB_CHANGELOG',
    layout: [
      ['`history/<project>/<day>-<key>.json`', 'octomation/changelog-action: one announcement, with its picture `<day>-<key>.png`'],
    ],
  },
};

const SITE = /^https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:[0-9]+)?$/;
const MARKETPLACE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SHA = /^[0-9a-f]{40}$/;
const TAG = /^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
// The first release of Hugs whose action guards the deploy (command: guard).
export const GUARD_SINCE = 'v0.2.0';
const older = (a, b) => {
  const [x, y] = [TAG.exec(a), TAG.exec(b)].map((m) => m.slice(1).map(Number));
  const at = x.findIndex((part, i) => part !== y[i]);
  return at >= 0 && x[at] < y[at];
};

// The step of CI that holds every workflow to one version of an action.
const ONE_ACTION = (action) => `# every workflow checks with one version of ${action}
- name: Check that the workflows pin one version of ${action.split('/')[1]}
  run: |
    pins="$(grep -rhoE 'uses:[[:space:]]*${action}@[^[:space:]]+' .github/workflows | sed -E 's/^uses:[[:space:]]*//' | sort -u)"
    echo "\${pins}"
    if [ "$(grep -c . <<<"\${pins}")" -ne 1 ]; then
      echo '::error::.github/workflows must pin exactly one version of ${action}'
      exit 1
    fi`;

// What the first publication must be, for a type whose check refuses an empty showcase.
const BOOTSTRAP = {
  install: 'The first publication needs nothing before it: the check passes an empty showcase.',
  brew: 'The first publication needs nothing before it: the check passes an empty showcase.',
  skills: 'The first publication needs nothing before it: `vet` passes an empty showcase. Both workflows run `vet` in `mode: transition`, as the OctoLab showcase does: a card derived by `describe` and a tag of a published version not in the checkout yet are warnings there. Turn `mode: strict` on in both workflows together once `vet` reports no warning on `main`; strict then refuses a delivery that reads `main` between the commit of a publication and its tag, once the checkout holds any tag `<name>--vX.Y.Z` (with none at all, `vet` warns in either mode that it did not check the tags), and a run of `cd.docs.yml` by hand delivers it.',
  vanity: 'The first publication is the root module, `{{HOST}}` itself: vanity-action refuses a catalog without `modules/{{HOST}}.json`, a submodule published first included. Until `modules/` exists the workflows skip the check of the catalog and the site shows no module.',
  changelog: 'The first announcement starts the site: Hugs builds no changelog without one, and changelog-action refuses a showcase without `history/`. Until `history/` exists the workflows check the contract only, and `cd.docs.yml` builds and deploys nothing.',
};

// Dependabot of npm, for the check of changelog-action that package.json pins.
const NPM = `# changelog-action: the check of the announcements, pinned in package.json
- package-ecosystem: npm
  directory: /
  schedule:
    interval: weekly`;

// A line that is a placeholder alone takes a value of several lines at its indentation, or goes when the value is
// empty; a placeholder inside a line takes a value of one line. A placeholder with no value is an error.
export function render(text, values, where = 'a template') {
  const out = [];
  for (const line of text.split('\n')) {
    const alone = line.match(/^(\s*)\{\{([A-Z_]+)\}\}\s*$/);
    if (alone) {
      const value = values[alone[2]];
      if (value === undefined) fail(`${where}: no value for {{${alone[2]}}}`);
      if (value !== '') out.push(...value.split('\n').map((part) => (part ? alone[1] + part : part)));
      continue;
    }
    out.push(line.replace(/\{\{([A-Z_]+)\}\}/g, (_, name) => {
      const value = values[name];
      if (value === undefined || value.includes('\n')) fail(`${where}: no value of one line for {{${name}}}`);
      return value;
    }));
  }
  return out.join('\n');
}

function walk(dir, root = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, root, out);
    else if (entry.isFile()) out.push(relative(root, path).split(sep).join('/'));
  }
  return out;
}

// The files of a starter showcase, [{ path, content }], from the options; refuses what the contract would refuse.
export function showcase({ type, site, hugs, tag, marketplace, owner } = {}) {
  if (!Object.hasOwn(TYPES, type ?? '')) fail(`--type ${type ?? '(none)'}: one of ${Object.keys(TYPES).join(', ')}`);
  if (!SITE.test(site ?? '')) fail(`--site ${site ?? '(none)'}: https and a host in lower case, no path and no final slash`);
  if (!SHA.test(hugs ?? '')) fail(`--hugs ${hugs ?? '(none)'}: the commit of a release tag of octolab/hugs, 40 hex digits`);
  if (!TAG.test(tag ?? '')) fail(`--tag ${tag ?? '(none)'}: the release tag of that commit, vX.Y.Z`);
  if (type === 'skills' && !MARKETPLACE.test(marketplace ?? '')) fail(`--marketplace ${marketplace ?? '(none)'}: a showcase of skills names its marketplace in kebab case`);
  if (type !== 'skills' && marketplace !== undefined) fail(`--marketplace: only a showcase of skills has a marketplace, not one of ${type}`);
  if (type !== 'skills' && owner !== undefined) fail(`--owner: only a showcase of skills has a marketplace, not one of ${type}`);
  if (owner !== undefined && (!owner.trim() || /[\n\r]/.test(owner))) fail('--owner: one line, not empty');
  if (older(tag, GUARD_SINCE)) fail(`--tag ${tag}: the guard of the deploy comes with Hugs ${GUARD_SINCE}; pin ${GUARD_SINCE} or later`);

  const spec = TYPES[type];
  const values = {
    TYPE: type,
    SITE: site,
    HOST: new URL(site).host,
    HUGS_SHA: hugs,
    HUGS_TAG: tag,
    PATHS: spec.paths.map((path) => `- '${path}'`).join('\n'),
    CHECKS: type === 'skills' ? ONE_ACTION('octomation/skills-action') : '',
    FETCH: type === 'skills' ? 'fetch-depth: 0' : '',
    CHECK_OUTPUTS: type === 'changelog' ? 'announced: ${{ steps.history.outputs.present }}' : '',
    BUILD_IF: type === 'changelog' ? "if: needs.check.outputs.announced == 'true'" : '',
    CI_EXTRA: type === 'skills' ? readFileSync(join(CHECKS, 'skills.ci.yml'), 'utf8').replace(/\n$/, '') : '',
    IGNORE: { changelog: '/node_modules/', brew: '/.brew-action/' }[type] ?? '',
    NPM: type === 'changelog' ? NPM : '',
    BOOTSTRAP: BOOTSTRAP[type].replaceAll('{{HOST}}', new URL(site).host),
    GATE: spec.gate,
    TAGS: spec.tags ? '- A tag ruleset for `refs/tags/*--v*`: restrict updates and deletions, so a publication creates the tag `<name>--vX.Y.Z` of its version and nobody moves it.' : '',
    LAYOUT: spec.layout.map(([path, who]) => `| ${path} | ${who} |`).join('\n'),
  };
  values.CHANNEL = render(readFileSync(join(CHECKS, `${type}.yml`), 'utf8').replace(/\n$/, ''), values, `templates/checks/${type}.yml`);
  const files = [];
  for (const rel of walk(TEMPLATES)) {
    const [top, ...rest] = rel.split('/');
    if (ONLY[top] && ONLY[top] !== type) continue;
    const path = [REAL[top] ?? top, ...rest].join('/');
    let content = render(readFileSync(join(TEMPLATES, rel), 'utf8'), values, `templates/showcase/${rel}`);
    if (path === 'hugs.json') {
      const config = JSON.parse(content);
      if (type === 'skills') config.marketplace = marketplace;
      content = `${JSON.stringify(config, null, 2)}\n`;
    }
    if (path === '.claude-plugin/marketplace.json') {
      const header = JSON.parse(content);
      header.name = marketplace;
      header.owner.name = owner ?? marketplace;
      content = `${JSON.stringify(header, null, 2)}\n`;
    }
    files.push({ path, content });
  }
  return files;
}

const kind = (path) => {
  try { return lstatSync(path); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
};

// Writes the files into dir. Before anything is written, every folder on the way to a file is a real folder or not
// there yet, and no file is there, not even a symbolic link that leads nowhere: a symbolic link inside dir would
// carry a file out of it. Each file is created exclusively, so one that appears meanwhile stops the write.
export function write(files, dir) {
  const root = resolve(dir);
  const top = kind(root);
  if (top && !top.isDirectory()) fail(`${root}: not a folder; nothing is written`);
  const there = [];
  const links = new Set();
  for (const file of files) {
    const parts = file.path.split('/');
    let open = true;
    for (let i = 1; i < parts.length && open; i++) {
      const at = kind(join(root, ...parts.slice(0, i)));
      if (at?.isSymbolicLink()) links.add(parts.slice(0, i).join('/'));
      else if (at && !at.isDirectory()) there.push(parts.slice(0, i).join('/'));
      open = Boolean(at?.isDirectory());
      if (!at) break;
    }
    // under a folder that is not there yet, or under what is no folder, there is nothing more to look at
    if (!open && parts.length > 1) continue;
    const at = kind(join(root, file.path));
    if (at?.isSymbolicLink()) links.add(file.path);
    else if (at) there.push(file.path);
  }
  if (links.size) fail(`${root}: ${[...links].sort().join(', ')} ${links.size === 1 ? 'is a symbolic link' : 'are symbolic links'}; nothing is written`);
  if (there.length) fail(`${root}: already holds ${[...new Set(there)].join(', ')}; nothing is written`);
  for (const file of files) {
    mkdirSync(dirname(join(root, file.path)), { recursive: true });
    writeFileSync(join(root, file.path), file.content, { flag: 'wx' });
  }
  return root;
}

const FLAGS = { '--type': 'type', '--site': 'site', '--hugs': 'hugs', '--tag': 'tag', '--marketplace': 'marketplace', '--owner': 'owner', '--write': 'write' };

export function parse(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = FLAGS[argv[i]];
    if (!key) fail(`${argv[i]}: not an option; the options are ${Object.keys(FLAGS).join(', ')}`);
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) fail(`${argv[i]} needs a value`);
    if (Object.hasOwn(options, key)) fail(`${argv[i]} is given twice`);
    options[key] = argv[i + 1];
  }
  return options;
}

export function main(argv, { log = console.log } = {}) {
  const { write: dir, ...options } = parse(argv);
  const files = showcase(options);
  if (dir) {
    const root = write(files, dir);
    log(`wrote a showcase of ${options.type} at ${options.site} into ${root}: ${files.map((file) => file.path).join(', ')}`);
  } else {
    for (const file of files) log(`--- ${file.path}\n${file.content.replace(/\n$/, '')}`);
  }
  return files;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof ShowcaseError)) throw error;
    console.error(`showcase: ${error.message}`);
    process.exit(1);
  }
}
