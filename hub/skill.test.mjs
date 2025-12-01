// Run with: node --test 'hub/*.test.mjs'
// The skill of Hugs, skills/hugs-it/: its frontmatter by the rule a skills showcase holds it to, the starter of every
// type against the check of Hugs, empty and with the records of the example family, and the survey of the example
// family offline. The folder of the skill is published whole, so its tests live here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs, { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from './hugs.mjs';
import { NOTES_PATH } from './notes.mjs';
import { cueVet, ensureCue } from './cue.mjs';
import { ShowcaseError, TYPES, parse as parseShowcase, render, showcase, write } from '../skills/hugs-it/scripts/showcase.mjs';
import { GUARD_INPUTS, SurveyError, compare, deploysOf, github, githubSource, inputsOf, readFile, newestAnnouncements, parse as parseSurvey, pinsOf, report, survey, valueOf } from '../skills/hugs-it/scripts/survey.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const SKILL = join(repo, 'skills', 'hugs-it');
const EXAMPLES = join(repo, 'schema', 'examples');
const FOLDER = { install: 'install', brew: 'homebrew-tap', vanity: 'vanity', skills: 'skills', changelog: 'changelog' };
const SHA = '8b2f49e5819c21d09d7facca72006fb3dbee5464';
const scratch = mkdtempSync(join(tmpdir(), 'hugs-skill-'));
test.after(() => rmSync(scratch, { recursive: true, force: true }));
let made = 0;
const fresh = () => { const dir = join(scratch, String(made++)); mkdirSync(dir, { recursive: true }); return dir; };

const walk = (dir, root = dir, out = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, root, out);
    else out.push(relative(root, path).split(sep).join('/'));
  }
  return out.sort();
};
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const quiet = { log: () => {}, warn: () => {} };

// --- the skill ------------------------------------------------------------------------------------------------------

// The frontmatter the skill uses: plain and quoted scalars, folded blocks, one map one level deep.
function frontmatter(text) {
  const lines = text.split('\n');
  assert.equal(lines[0], '---', 'SKILL.md starts with ---');
  const end = lines.indexOf('---', 1);
  assert.ok(end > 0, 'SKILL.md closes its frontmatter');
  const data = {};
  let map = null;
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    const sub = line.match(/^ {2}([a-z-]+): (.+)$/);
    if (sub && map) { data[map][sub[1]] = sub[2].startsWith('"') ? JSON.parse(sub[2]) : sub[2]; continue; }
    const top = line.match(/^([a-z-]+):(?: (.*))?$/);
    assert.ok(top, `a line of the frontmatter the skill may not use: ${line}`);
    map = null;
    if (top[2] === '>-') {
      const block = [];
      while (i + 1 < end && lines[i + 1].startsWith('  ')) block.push(lines[++i].slice(2));
      data[top[1]] = block.join(' ');
    } else if (top[2] === undefined) {
      data[top[1]] = {};
      map = top[1];
    } else data[top[1]] = top[2].startsWith('"') ? JSON.parse(top[2]) : top[2];
  }
  return data;
}

const version = (text) => text.match(/^([0-9]+)\.([0-9]+)\.([0-9]+)$/)?.slice(1).map(Number) ?? null;
const order = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

// The rule a skills showcase holds tool-version-range of a stable release to: ">=X.Y.Z <A.B.C", from the release
// itself to the next breaking release at most, the next minor before 1.0, the next major from 1.0 on.
function rangeProblem(at, range) {
  const own = version(at);
  if (!own || !/^[\x21-\x7e]+(?: [\x21-\x7e]+)*$/.test(range ?? '')) return 'not a range of comparators separated by one space';
  const parts = range.split(' ').map((comparator) => comparator.match(/^(>=|<)([0-9]+\.[0-9]+\.[0-9]+)$/));
  if (parts.length !== 2 || parts.some((part) => !part) || parts[0][1] !== '>=' || parts[1][1] !== '<') return 'not ">=X.Y.Z <A.B.C"';
  if (parts[0][2] !== at) return `does not start at the release: >=${at}`;
  const upper = version(parts[1][2]);
  const limit = own[0] === 0 ? [0, own[1] + 1, 0] : [own[0] + 1, 0, 0];
  if (order(upper, own) <= 0 || order(upper, limit) > 0) return `does not end after ${at} and no later than <${limit.join('.')}`;
  return null;
}

test('the skill: the rule of the range, as the skills showcase holds it', () => {
  assert.equal(rangeProblem('0.2.1', '>=0.2.1 <0.3.0'), null);
  assert.equal(rangeProblem('0.2.1', '>=0.2.1 <0.2.5'), null);
  assert.equal(rangeProblem('1.2.3', '>=1.2.3 <2.0.0'), null);
  assert.match(rangeProblem('0.2.1', '>=0.2.1 <1.0.0'), /no later than <0\.3\.0/);
  assert.match(rangeProblem('0.2.1', '>=0.2.0 <0.3.0'), /start at the release/);
  assert.match(rangeProblem('0.2.1', '>=0.2.1 <0.2.1'), /end after/);
  assert.match(rangeProblem('0.2.1', '>=0.2.1'), /not ">=X/);
  assert.match(rangeProblem('0.2.1', '>=0.2.1  <0.3.0'), /one space/);
});

test('the skill: its frontmatter passes the rule of a skills showcase', () => {
  const text = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');
  assert.match(text, /^name: hugs-it$/m, 'the name is the plain line name: hugs-it, the name of its folder');
  const fm = frontmatter(text);
  assert.equal(fm.name, 'hugs-it');
  assert.ok(fm.description.length > 0 && fm.description.length <= 1024, 'description: 1 to 1024 characters');
  assert.match(fm.description, /Use when /, 'description: says when to use it');
  assert.equal(fm.license, 'MIT');
  assert.ok(fm.compatibility.length <= 500, 'compatibility: at most 500 characters');
  for (const [key, value] of Object.entries(fm.metadata)) assert.equal(typeof value, 'string', `metadata.${key}: a string`);
  assert.equal(fm.metadata.author, 'octolab');
  assert.equal(fm.metadata.tool, 'hugs-it');
  const own = version(fm.metadata.version);
  assert.ok(own, 'metadata.version: X.Y.Z');
  assert.equal(rangeProblem(fm.metadata.version, fm.metadata['tool-version-range']), null, 'tool-version-range');
  assert.ok([...fm.metadata.summary].length <= 160 && !fm.metadata.summary.includes('\n'), 'metadata.summary: one line of at most 160 characters');
  for (const platform of fm.metadata.platforms.split(' ')) assert.ok(['macos', 'linux', 'windows'].includes(platform), `metadata.platforms: ${platform}`);
  assert.ok(text.split('\n').length <= 250, 'SKILL.md stays short: the references carry the depth');
  // the skill is published with the release of Hugs: its version is the tag of the newest note
  const notes = readdirSync(join(repo, 'docs', 'content', 'changelog')).map((name) => name.match(/^v([0-9]+\.[0-9]+\.[0-9]+)\.md$/)?.[1]).filter(Boolean);
  const newest = notes.map(version).sort(order).at(-1).join('.');
  assert.equal(fm.metadata.version, newest, `metadata.version: the tag of the newest note, docs/content/changelog/v${newest}.md`);
});

test('the skill: every link stays inside it and leads to a file', () => {
  const files = walk(SKILL);
  for (const rel of files.filter((file) => file.endsWith('.md'))) {
    for (const [, target] of readFileSync(join(SKILL, rel), 'utf8').matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) continue;
      const path = posix.normalize(posix.join(posix.dirname(rel), target.split('#')[0]));
      assert.ok(!path.startsWith('..') && !path.startsWith('/'), `${rel}: ${target} leaves the skill`);
      assert.ok(files.includes(path), `${rel}: ${target} leads to no file`);
    }
  }
});

test('the skill: nothing in it that a showcase or an agent would take for its own', () => {
  for (const rel of walk(SKILL)) {
    assert.ok(!lstatSync(join(SKILL, rel)).isSymbolicLink(), `${rel}: a link`);
    // the skills CLI finds every SKILL.md, and a nested .github or .claude-plugin looks like a repository or a plugin
    assert.ok(rel === 'SKILL.md' || !rel.endsWith('SKILL.md'), `${rel}: a second SKILL.md`);
    assert.ok(!rel.split('/').some((part) => part === '.github' || part === '.claude-plugin'), `${rel}: a dot folder of GitHub or of a plugin`);
  }
});

// --- the starter of a showcase ------------------------------------------------------------------------------------

const options = (type, extra = {}) => {
  const config = readJson(join(EXAMPLES, 'example', FOLDER[type], 'hugs.json'));
  return { type, site: config.site, hugs: SHA, tag: 'v0.2.0', ...(type === 'skills' ? { marketplace: config.marketplace } : {}), ...extra };
};

// The check of each channel as the starter writes it: the step of today's showcase of that type, at its release.
const CHANNEL = {
  install: /npx -y github:octomation\/install-action#c6dd7d69429b2f4bfb6d6397e24e17f6bab6e5d8 check --root \. # v0\.4\.0/,
  brew: /repository: octomation\/brew-action\n {10}ref: 0a5df22ca9608a76a20a15f7a73294629a96e519 # v0\.3\.0\n[^]*node \.brew-action\/scripts\/catalog-check\.mjs \./,
  vanity: /if: steps\.modules\.outputs\.present == 'true'\n {8}run: npx --yes github:octomation\/vanity-action#45cf5bd1e76b59b7d067b9b1f4ff9b735d84bb0d vet \. # v0\.3\.0/,
  skills: /uses: octomation\/skills-action@59518b4be55050f7b8e7e92fcb1a104b022c54d8 # v0\.4\.0\n {8}with:\n {10}command: vet\n {10}mode: transition/,
  changelog: /if: steps\.history\.outputs\.present == 'true'\n {8}run: npm ci\n[^]*if: steps\.history\.outputs\.present == 'true'\n {8}run: npm run check/,
};

for (const type of Object.keys(TYPES)) {
  test(`the starter of ${type}: hugs.json of the example, pinned workflows, and the check passes it empty`, async () => {
    const files = showcase(options(type));
    const byPath = Object.fromEntries(files.map((file) => [file.path, file.content]));
    // the starter declares no bundles: a showcase builds them once it has tools
    const { bundles, ...example } = readJson(join(EXAMPLES, 'example', FOLDER[type], 'hugs.json'));
    assert.deepEqual(JSON.parse(byPath['hugs.json']), example);
    assert.deepEqual(Object.keys(byPath).sort(), ['.github/actionlint.yaml', '.github/dependabot.yml', '.github/workflows/cd.docs.yml', '.github/workflows/ci.yml', '.gitignore', 'README.md', 'hugs.json', 'ownership.yml', ...(type === 'skills' ? ['.claude-plugin/marketplace.json'] : []), ...(type === 'changelog' ? ['package-lock.json', 'package.json'] : [])].sort());
    assert.equal(byPath['ownership.yml'], '', 'ownership.yml: empty, no name claimed yet');
    assert.ok(!Object.keys(byPath).includes('.github/settings.yml'));
    for (const { path, content } of files) {
      assert.doesNotMatch(content, /\{\{[A-Z_]+\}\}/, `${path}: a placeholder left`);
      assert.doesNotMatch(content, /\t| +$/m, `${path}: a tab or a trailing space`);
    }
    // every action by its commit with the tag in a comment, and one version of Hugs
    for (const path of ['.github/workflows/ci.yml', '.github/workflows/cd.docs.yml']) {
      const uses = [...byPath[path].matchAll(/^\s*(?:- )?uses: (\S+)(.*)$/gm)];
      assert.ok(uses.length > 0);
      for (const [, ref, rest] of uses) assert.match(`${ref}${rest}`, /@[0-9a-f]{40} # v[0-9]+\.[0-9]+\.[0-9]+$/, `${path}: ${ref}`);
      assert.ok(uses.filter(([, ref]) => ref.startsWith('octolab/hugs@')).every(([, ref, rest]) => ref === `octolab/hugs@${SHA}` && rest === ' # v0.2.0'));
    }
    // the deploy: one queue that cancels nothing, and the guard of Hugs as the last step before deploy-pages, which
    // takes the artifact of the attempt that built it
    const docs = byPath['.github/workflows/cd.docs.yml'];
    assert.match(docs, /^concurrency:\n {2}group: pages\n {2}cancel-in-progress: false\n {2}queue: max$/m);
    const steps = [...docs.matchAll(/^ {6}- name: (.+)$/gm)].map((m) => m[1]);
    assert.deepEqual(steps.slice(-2), ['Guard the live site', 'Deploy it to GitHub Pages']);
    assert.match(docs, /uses: octolab\/hugs@[0-9a-f]{40} # v0\.2\.0\n {8}with:\n {10}command: guard\n/);
    assert.match(docs, /artifact_name: github-pages-\$\{\{ needs\.build\.outputs\.attempt \}\}/);
    assert.match(docs, /^ {6}deployments: read$/m);
    assert.match(byPath['.github/actionlint.yaml'], /unexpected key "queue" for "concurrency" section/);
    // the commit the check fixed is the one the build reads and the guard holds to the live site
    assert.match(docs, /^ {4}needs: \[ check \]$/m);
    assert.match(docs, /^ {4}needs: \[ build \]$/m);
    assert.match(docs, /ref: \$\{\{ needs\.check\.outputs\.sha \}\}/);
    assert.match(docs, /command: guard\n {10}sha: \$\{\{ needs\.build\.outputs\.sha \}\}/);
    // a lock of the family of its own reaches the site
    assert.match(docs, /^ {6}- 'family\.lock\.json'$/m);
    // the check of the channel, pinned, in both workflows and in the job the build waits for
    const check = docs.slice(docs.indexOf('\n  check:\n'), docs.indexOf('\n  build:\n'));
    for (const text of [check, byPath['.github/workflows/ci.yml']]) assert.match(text, CHANNEL[type], `${type}: the check of its channel`);
    for (const path of ['.github/workflows/ci.yml', '.github/workflows/cd.docs.yml']) {
      // npx of an action and a checkout of one at ref: by the commit, with the tag in a comment
      for (const [line] of byPath[path].matchAll(/^.*(?:github:octomation\/[a-z-]+#|^\s*ref: (?!\$)).*$/gm)) {
        assert.match(line, /(?:github:octomation\/[a-z-]+#|ref: )[0-9a-f]{40}\b.* # v[0-9]+\.[0-9]+\.[0-9]+$/, `${path}: ${line}`);
      }
    }
    if (type === 'skills') {
      assert.match(byPath['.github/workflows/ci.yml'], /command: discovery/);
      assert.match(byPath['.github/workflows/ci.yml'], /must pin exactly one version of octomation\/skills-action/);
      assert.match(byPath['.github/workflows/ci.yml'], /fetch-depth: 0/);
    }
    if (type === 'changelog') {
      const pin = JSON.parse(byPath['package.json']).devDependencies['changelog-action'];
      const lock = JSON.parse(byPath['package-lock.json']);
      assert.equal(lock.packages[''].devDependencies['changelog-action'], pin, 'package-lock.json: the pin of package.json');
      assert.ok(lock.packages['node_modules/changelog-action'].resolved.endsWith(pin.split('#')[1]));
      assert.match(byPath['.github/dependabot.yml'], /- package-ecosystem: npm/);
    }
    assert.match(byPath['.github/dependabot.yml'], /exclude-patterns: \[ 'octolab\/hugs' \]/);
    if (type === 'skills') assert.equal(readJson(join(write(files, fresh()), '.claude-plugin', 'marketplace.json')).name, example.marketplace);
    const dir = write(files, fresh());
    const show = await main(['check', '--root', dir, '--repository', `example/${FOLDER[type]}`], quiet);
    assert.equal(show.config.type, type);
  });

  test(`the starter of ${type}: with the records of the example, the check passes it`, async () => {
    const dir = write(showcase(options(type)), fresh());
    const source = join(EXAMPLES, 'example', FOLDER[type]);
    for (const rel of walk(source)) {
      if (existsSync(join(dir, rel))) continue;
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      cpSync(join(source, rel), join(dir, rel));
    }
    const show = await main(['check', '--root', dir, '--repository', `example/${FOLDER[type]}`], quiet);
    const { bundles, ...expected } = readJson(join(source, 'hugs.json'));
    assert.deepEqual(show.config, expected);
    if (type !== 'changelog') assert.ok(show.cards.length > 0, 'the cards of the example are read');
  });
}

// The script of a step of a generated workflow, by the id of the step, run in dir as GitHub runs it: what it writes
// to GITHUB_OUTPUT.
function runStep(workflow, id, dir, { by = 'id', status = 0 } = {}) {
  const lines = workflow.split('\n');
  const at = lines.findIndex((line) => (by === 'id' ? line === `        id: ${id}` : line === `      - name: ${id}`));
  assert.ok(at > 0 && lines[at + 1] === '        run: |', `the step ${id}`);
  const script = [];
  for (const line of lines.slice(at + 2)) { if (!line.startsWith('          ')) break; script.push(line.slice(10)); }
  const output = join(dir, '..', `${basename(dir)}.output`);
  writeFileSync(output, '');
  const run = spawnSync('bash', ['-e', '-c', script.join('\n')], { cwd: dir, env: { ...process.env, GITHUB_OUTPUT: output }, encoding: 'utf8' });
  assert.equal(run.status, status, run.stderr || run.stdout);
  return status === 0 ? readFileSync(output, 'utf8') : run.stdout;
}

test('the starter of skills: both workflows hold the marketplace of hugs.json to marketplace.json before vet', (t) => {
  if (spawnSync('jq', ['--version']).status !== 0) return t.skip('no jq');
  const files = showcase(options('skills'));
  for (const path of ['.github/workflows/ci.yml', '.github/workflows/cd.docs.yml']) {
    const workflow = files.find((file) => file.path === path).content;
    const job = path.endsWith('cd.docs.yml') ? workflow.slice(workflow.indexOf('\n  check:\n'), workflow.indexOf('\n  build:\n')) : workflow;
    assert.ok(job.indexOf('- name: Check the name of the marketplace') < job.indexOf('command: vet'), `${path}: the name before vet`);
    const same = write(files, fresh());
    runStep(workflow, 'Check the name of the marketplace', same, { by: 'name' });
    const other = write(files, fresh());
    const header = readJson(join(other, '.claude-plugin', 'marketplace.json'));
    writeFileSync(join(other, '.claude-plugin', 'marketplace.json'), JSON.stringify({ ...header, name: 'other' }));
    assert.match(runStep(workflow, 'Check the name of the marketplace', other, { by: 'name', status: 1 }), /hugs\.json names the marketplace example, and \.claude-plugin\/marketplace\.json names other/);
  }
});

test('the starter of changelog: no build and no deploy until the first announcement, then both', async () => {
  const files = showcase(options('changelog'));
  const docs = files.find((file) => file.path === '.github/workflows/cd.docs.yml').content;
  assert.match(docs, /^ {4}needs: \[ check \]\n {4}if: needs\.check\.outputs\.announced == 'true'$/m);
  assert.match(docs, /^ {6}announced: \$\{\{ steps\.history\.outputs\.present \}\}$/m);
  // empty: the build of Hugs would refuse, and the workflow does not get there
  const empty = write(files, fresh());
  assert.equal(runStep(docs, 'history', empty), '');
  await assert.rejects(main(['build', '--root', empty, '--repository', 'example/changelog', '--out', join(fresh(), 'site')], quiet), /history\/ holds no announcement/);
  // with the announcements of the example: checked, built and deployed
  const told = write(files, fresh());
  cpSync(join(EXAMPLES, 'example', 'changelog', 'history'), join(told, 'history'), { recursive: true });
  assert.equal(runStep(docs, 'history', told), 'present=true\n');
  await main(['build', '--root', told, '--repository', 'example/changelog', '--out', join(fresh(), 'site')], quiet);
});

test('the starter of vanity: the check of the catalog waits for the root module', () => {
  const files = showcase(options('vanity'));
  for (const path of ['.github/workflows/ci.yml', '.github/workflows/cd.docs.yml']) {
    const workflow = files.find((file) => file.path === path).content;
    const empty = write(files, fresh());
    assert.equal(runStep(workflow, 'modules', empty), '');
    const published = write(files, fresh());
    cpSync(join(EXAMPLES, 'example', 'vanity', 'modules'), join(published, 'modules'), { recursive: true });
    assert.equal(runStep(workflow, 'modules', published), 'present=true\n');
  }
  assert.match(files.find((file) => file.path === 'README.md').content, /root module/);
});

test('the starter: the owner of a marketplace is written as JSON', () => {
  const files = showcase(options('skills', { owner: 'Ex\tample "Co" \\ Ltd' }));
  const header = JSON.parse(files.find((file) => file.path === '.claude-plugin/marketplace.json').content);
  assert.deepEqual(header, { name: 'example', owner: { name: 'Ex\tample "Co" \\ Ltd' }, plugins: [] });
  assert.throws(() => showcase(options('skills', { owner: 'two\nlines' })), ShowcaseError);
  assert.throws(() => showcase(options('skills', { owner: ' ' })), ShowcaseError);
});

test('the starter: writes through no symbolic link and over nothing', () => {
  const files = showcase(options('brew'));
  // a folder of the starter that is a link out of the showcase
  const outside = fresh();
  const linked = fresh();
  symlinkSync(outside, join(linked, '.github'));
  assert.throws(() => write(files, linked), /\.github is a symbolic link; nothing is written/);
  assert.deepEqual(readdirSync(outside), []);
  assert.deepEqual(readdirSync(linked), ['.github']);
  // a link that leads nowhere, where a file goes
  const dangling = fresh();
  symlinkSync(join(outside, 'elsewhere.json'), join(dangling, 'hugs.json'));
  assert.throws(() => write(files, dangling), /hugs\.json is a symbolic link; nothing is written/);
  assert.ok(!existsSync(join(outside, 'elsewhere.json')));
  // a file where a folder goes
  const blocked = fresh();
  writeFileSync(join(blocked, '.github'), '');
  assert.throws(() => write(files, blocked), /already holds \.github; nothing is written/);
  assert.deepEqual(readdirSync(blocked), ['.github']);
  // a file as the folder of the showcase
  assert.throws(() => write(files, join(blocked, '.github')), /not a folder; nothing is written/);
});

test('the starter: the guard of the deploy needs Hugs v0.2.0 or later', () => {
  assert.throws(() => showcase(options('brew', { tag: 'v0.1.0' })), /the guard of the deploy comes with Hugs v0\.2\.0; pin v0\.2\.0 or later/);
  assert.ok(showcase(options('brew', { tag: 'v0.10.0' })).length > 0);
  // the tag ruleset of the showcase tags, only where a publication sets them
  for (const type of Object.keys(TYPES)) {
    const readme = showcase(options(type)).find((file) => file.path === 'README.md').content;
    assert.equal(readme.includes('refs/tags/*--v*'), ['brew', 'vanity', 'skills'].includes(type), type);
  }
});

test('the starter: refuses what the contract would refuse, and writes nothing over a file', () => {
  const refused = [
    { type: 'pages' },
    { site: 'https://brew.example.org/' },
    { site: 'http://brew.example.org' },
    { hugs: 'f0940a3' },
    { tag: 'v0.1' },
    { marketplace: 'example' },
    { owner: 'Example' },
    { tag: 'v0.1.2' },
  ];
  for (const extra of refused) assert.throws(() => showcase(options('brew', extra)), ShowcaseError, JSON.stringify(extra));
  assert.throws(() => showcase(options('skills', { marketplace: undefined })), ShowcaseError);
  assert.throws(() => showcase(options('skills', { marketplace: 'Not Kebab' })), ShowcaseError);
  assert.throws(() => parseShowcase(['--type', 'brew', '--type', 'skills']), ShowcaseError);
  assert.throws(() => parseShowcase(['--kind', 'brew']), ShowcaseError);
  assert.throws(() => parseShowcase(['--family', 'family.lock.json']), ShowcaseError);
  assert.throws(() => render('{{MISSING}}', {}), ShowcaseError);
  const dir = fresh();
  writeFileSync(join(dir, 'hugs.json'), '{}\n');
  assert.throws(() => write(showcase(options('brew')), dir), /already holds hugs\.json; nothing is written/);
  assert.deepEqual(readdirSync(dir), ['hugs.json']);
  assert.equal(readFileSync(join(dir, 'hugs.json'), 'utf8'), '{}\n');
});

// --- the survey ---------------------------------------------------------------------------------------------------

const SHA_A = 'a'.repeat(40);
const SHA_B = 'b'.repeat(40);
const SHA_C = 'c'.repeat(40);

// The example family, copied, with workflows of every form of a pin and a few things out of place.
function surveyed() {
  const root = fresh();
  cpSync(EXAMPLES, root, { recursive: true });
  const at = (repository, rel, content) => { const path = join(root, repository, rel); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, content); };
  at('example/homebrew-tap', '.github/workflows/cd.docs.yml', [
    'jobs:', '  build:', '    steps:',
    '      - uses: actions/checkout@' + SHA_C + ' # v7.0.1',
    '      - name: Checkout brew-action', '        uses: actions/checkout@' + SHA_C + ' # v7.0.1', '        with:',
    '          repository: example/brew-action', `          ref: ${SHA_C} # v1.0.0`, '          path: .brew-action',
    `      - uses: octolab/hugs@${SHA_A} # v0.1.0`,
    `      - uses: octolab/hugs@${SHA_A} # v0.1.0`, '',
  ].join('\n'));
  at('example/install', '.github/workflows/ci.yml', [
    '    steps:', `      - run: npx -y github:example/install-action#${SHA_C} check --root . # v1.0.0`,
    `      - uses: octolab/hugs@${SHA_B} # v0.1.1`, '',
  ].join('\n'));
  at('example/install', '.github/dependabot.yml', 'version: 2\nupdates:\n  - package-ecosystem: github-actions\n    directory: /\n');
  at('example/skills', '.github/workflows/ci.yml', [
    `      - uses: octolab/hugs@${SHA_B} # v0.1.1`,
    `      - uses: example/skills-action@${SHA_C} # v0.9.0`,
    '      - uses: example/skills-action@main', '',
  ].join('\n'));
  // a deploy with the guard of Hugs and one without, and the one showcase that holds its names
  at('example/skills', '.github/workflows/cd.docs.yml', [
    'jobs:', '  deploy:', '    steps:',
    `      - uses: octolab/hugs@${SHA_B} # v0.1.1`, '        with:', "          command: 'guard' # the last step",
    `      - uses: actions/deploy-pages@${SHA_C} # v5.0.1`, '',
  ].join('\n'));
  // the guard in the job that builds: a re-run of the deploy job alone skips it
  at('example/vanity', '.github/workflows/cd.docs.yml', [
    'jobs:', '  build:', '    steps:',
    `      - uses: octolab/hugs@${SHA_B} # v0.1.1`, '        with:', '          command: guard',
    '  deploy:', '    steps:',
    `      - uses: actions/deploy-pages@${SHA_C} # v5.0.1`, '',
  ].join('\n'));
  at('example/changelog', 'ownership.yml', '');
  at('example/changelog', 'package.json', `{\n  "devDependencies": {\n    "changelog-action": "github:example/changelog-action#${SHA_C}"\n  }\n}\n`);
  // a card an older action wrote, and a hugs.json the lock has not taken yet
  const card = join(root, 'example/homebrew-tap/catalog/rocket/index.json');
  writeFileSync(card, readFileSync(card, 'utf8').replace('"example/brew-action@v1.0.0"', '"example/brew-action@v0.9.0"'));
  const vanity = join(root, 'example/vanity/hugs.json');
  writeFileSync(vanity, `${JSON.stringify({ ...readJson(vanity), site: 'https://go2.example.org' }, null, 2)}\n`);
  const from = Object.fromEntries(readJson(join(root, 'family.json')).showcases.map((repository) => [repository, join(root, repository)]));
  return { root, family: join(root, 'family.json'), from };
}

const has = (result, showcase, pattern) => result.findings.some((finding) => finding.showcase === showcase && pattern.test(finding.text));

test('the survey, offline: pins, cards, writers and findings of the example family', async () => {
  const { family, from } = surveyed();
  const fetched = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('the survey offline reaches the network'); };
  let result;
  try { result = await survey({ family, from, offline: true }); } finally { globalThis.fetch = fetched; }
  assert.equal(result.family.name, 'Example');
  assert.equal(result.showcases.length, 5);
  assert.ok(result.showcases.every((shown) => shown.read));
  const of = (repository) => result.showcases.find((shown) => shown.repository === repository);

  // the cards by profile and by writer, as the records say
  for (const shown of result.showcases.filter((entry) => entry.type !== 'changelog')) {
    const cards = walk(join(from[shown.repository], 'catalog')).filter((rel) => rel.endsWith('/index.json')).map((rel) => readJson(join(from[shown.repository], 'catalog', rel)));
    assert.equal(shown.records, cards.length, shown.repository);
    assert.equal(Object.values(shown.profiles).reduce((a, b) => a + b, 0), cards.length);
    assert.equal(Object.values(shown.written_by).reduce((a, b) => a + b, 0), cards.length);
  }
  // a changelog counts the newest announcement of each project
  assert.equal(of('example/changelog').records, readdirSync(join(from['example/changelog'], 'history')).length);

  const tap = of('example/homebrew-tap');
  assert.deepEqual(tap.pins.map((pin) => [pin.repository, pin.form, pin.tag, pin.moved_by]), [
    ['example/brew-action', 'checkout', 'v1.0.0', 'by hand'],
    ['octolab/hugs', 'uses', 'v0.1.0', 'by hand'],
    ['octolab/hugs', 'uses', 'v0.1.0', 'by hand'],
  ]);
  assert.deepEqual(of('example/install').pins.map((pin) => [pin.repository, pin.form, pin.tag, pin.moved_by]), [
    ['example/install-action', 'npx', 'v1.0.0', 'by hand'],
    ['octolab/hugs', 'uses', 'v0.1.1', 'Dependabot'],
  ]);
  assert.deepEqual(of('example/changelog').pins.map((pin) => [pin.repository, pin.form, pin.sha, pin.tag]), [['example/changelog-action', 'package.json', SHA_C, null]]);
  assert.equal(result.latest['octolab/hugs'], 'v0.1.1');
  assert.equal(result.latest['example/brew-action'], 'v1.0.0');

  assert.ok(has(result, null, /the showcases take 2 versions of Hugs: v0\.1\.0, v0\.1\.1/));
  assert.ok(has(result, 'example/homebrew-tap', /takes Hugs v0\.1\.0, and the newest is v0\.1\.1: move the pin by hand/));
  assert.ok(has(result, 'example/homebrew-tap', /1 card written by example\/brew-action@v0\.9\.0, older than v1\.0\.0: acme\/rocket/));
  assert.ok(has(result, 'example/vanity', /differs from the lock of the family/));
  assert.ok(has(result, 'example/skills', /written by example\/skills-action@v1\.0\.0, newer than the version its workflows check with/));
  assert.ok(has(result, 'example/skills', /pins example\/skills-action by main, not by the commit of a release tag/));
  assert.ok(has(result, 'example/changelog', /no workflow pins octolab\/hugs/));
  assert.ok(!has(result, 'example/install', /differs from the lock/));
  // the lock holds no bundles: a hugs.json that declares them is the one locked
  assert.ok(readJson(join(from['example/skills'], 'hugs.json')).bundles);
  assert.ok(!has(result, 'example/skills', /differs from the lock/));
  assert.ok(has(result, 'example/vanity', /\.github\/workflows\/cd\.docs\.yml:9 deploys to Pages without the guard of Hugs right before it/));
  assert.ok(!has(result, 'example/skills', /without the guard/));
  assert.ok(has(result, 'example/install', /has no ownership\.yml/));
  assert.ok(!has(result, 'example/changelog', /has no ownership\.yml/));
  const text = report(result);
  for (const shown of result.showcases) assert.match(text, new RegExp(`^${shown.repository} `, 'm'));
  assert.match(text, /^findings$/m);
});

test('the survey, offline: a showcase without a checkout is named, not read', async () => {
  const { family, from } = surveyed();
  delete from['example/vanity'];
  const result = await survey({ family, from, offline: true });
  assert.deepEqual(result.showcases.find((shown) => shown.repository === 'example/vanity'), { repository: 'example/vanity', read: false });
  assert.ok(has(result, 'example/vanity', /not read: --offline/));
  await assert.rejects(survey({ family, from: { ...from, 'example/other': from['example/install'] }, offline: true }), /--from example\/other: not a showcase of/);
  await assert.rejects(survey({ offline: true, cwd: fresh() }), /no family\.json in this folder/);
  assert.deepEqual(parseSurvey(['--offline', '--from', `example/skills=${from['example/skills']}`, '--json']), { from: { 'example/skills': from['example/skills'] }, offline: true, json: true });
  assert.throws(() => parseSurvey(['--from', 'example/skills']), SurveyError);
  assert.throws(() => parseSurvey(['--token', 'x']), SurveyError);
});

test('the survey: with tags, a pin is held to the commit of its tag', async () => {
  const { family, from } = surveyed();
  const tags = {
    'octolab/hugs': [{ name: 'v0.1.0', commit: { sha: SHA_A } }, { name: 'v0.1.1', commit: { sha: SHA_C } }, { name: 'v0.2.0-rc.1', commit: { sha: SHA_B } }],
  };
  const net = { api: async (path) => tags[path.match(/^\/repos\/([^/]+\/[^/]+)\/tags/)?.[1]] ?? null, raw: async () => { throw new Error('every showcase has a checkout'); } };
  const result = await survey({ family, from, net });
  assert.equal(result.latest['octolab/hugs'], 'v0.1.1');
  assert.ok(has(result, 'example/install', /pins octolab\/hugs at bbbbbbb, the commit of no release tag/));
  assert.ok(has(result, 'example/homebrew-tap', /takes Hugs v0\.1\.0, and the newest is v0\.1\.1/));
  const wrong = surveyed();
  const path = join(wrong.root, 'example/homebrew-tap/.github/workflows/cd.docs.yml');
  writeFileSync(path, readFileSync(path, 'utf8').replaceAll(`${SHA_A} # v0.1.0`, `${SHA_A} # v0.1.1`));
  const told = await survey({ family: wrong.family, from: wrong.from, net });
  assert.ok(has(told, 'example/homebrew-tap', /says v0\.1\.1 of octolab\/hugs, and the commit is of v0\.1\.0/));
});

test('the survey: a showcase on GitHub, a listed record that does not read, and tags past one page', async () => {
  const { family, from } = surveyed();
  const install = from['example/install'];
  delete from['example/install'];
  const listed = walk(install);
  const many = Array.from({ length: 100 }, (_, i) => ({ name: `v0.0.${i}`, commit: { sha: String(i).padStart(40, '0') } }));
  const net = {
    async api(path) {
      if (path === '/repos/example/install') return { default_branch: 'main' };
      if (path.startsWith('/repos/example/install/git/trees/main')) return { truncated: false, tree: listed.map((rel) => ({ type: 'blob', path: rel })) };
      const page = path.match(/^\/repos\/octolab\/hugs\/tags\?per_page=100&page=([0-9]+)$/)?.[1];
      if (page === '1') return many;
      if (page === '2') return [{ name: 'v0.1.1', commit: { sha: SHA_B } }];
      return null;
    },
    async raw(repository, ref, path) {
      assert.equal(`${repository}@${ref}`, 'example/install@main');
      return path === 'catalog/rocket/index.json' ? null : readFileSync(join(install, path), 'utf8');
    },
  };
  const result = await survey({ family, from, net });
  const shown = result.showcases.find((entry) => entry.repository === 'example/install');
  assert.equal(shown.where, 'github.com/example/install');
  assert.deepEqual(shown.unread, ['catalog/rocket/index.json']);
  assert.equal(shown.records, 0, 'a record that does not read is not counted');
  assert.ok(has(result, 'example/install', /catalog\/rocket\/index\.json: listed in the tree, and the read gives no file/));
  assert.equal(shown.pins.find((pin) => pin.repository === 'octolab/hugs').tag, 'v0.1.1', 'the tag of the commit, from the second page');
  assert.ok(!has(result, 'example/install', /the commit of no release tag/));
});

test('the survey: a token GitHub refuses is named', async () => {
  const refused = async (url) => new Response('', { status: String(url).startsWith('https://raw.') ? 404 : 401 });
  await assert.rejects(github({ fetcher: refused, token: 'x', from: 'GITHUB_TOKEN' }).raw('octolab/hugs', 'HEAD', 'family.json'), /GitHub refuses the token of GITHUB_TOKEN \(401\)/);
  const hidden = async (url) => new Response('', { status: 404 });
  await assert.rejects(github({ fetcher: hidden, token: 'x', from: 'gh auth token' }).raw('octolab/private', 'HEAD', 'family.json'), /octolab\/private: GitHub knows no such repository, or the token of gh auth token may not read it/);
  const there = async (url) => (String(url).startsWith('https://raw.') ? new Response('', { status: 404 }) : new Response('{"default_branch":"main"}', { status: 200 }));
  assert.equal(await github({ fetcher: there, token: 'x' }).raw('octolab/hugs', 'HEAD', 'nothing.json'), null);
});

test('the survey: a rate limit of GitHub stops it and says when it resets', async () => {
  const limited = async () => new Response('{"message":"API rate limit exceeded"}', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' } });
  await assert.rejects(github({ fetcher: limited, token: null }).api('/repos/octolab/hugs'), (error) => error instanceof SurveyError && /rate limit \(403\); it resets at 2027-01-15T08:00:00\.000Z; set GITHUB_TOKEN or sign in with gh/.test(error.message));
  const forbidden = async () => new Response('{"message":"Resource not accessible"}', { status: 403, headers: { 'x-ratelimit-remaining': '42' } });
  await assert.rejects(github({ fetcher: forbidden, token: 'x' }).api('/repos/octolab/hugs'), /GitHub answers 403/);
  const missing = async () => new Response('', { status: 404 });
  assert.equal(await github({ fetcher: missing, token: null }).raw('octolab/hugs', 'HEAD', 'family.json'), null);
});

test('the survey: the forms of a pin, and the order of tags', () => {
  const pins = pinsOf('.github/workflows/x.yml', [
    `      - uses: octolab/hugs@${SHA_A} # v0.1.0`,
    `        uses: "octomation/skills-action@${SHA_B}"`,
    '      - uses: ./.github/actions/notify',
    '      - uses: octolab/hugs@v0.1.0',
    `        run: npx --yes github:octomation/vanity-action#${SHA_C} vet . # v0.2.3`,
    '          repository: octomation/brew-action',
    `          ref: ${SHA_C} # v0.2.4`,
  ].join('\n'));
  assert.deepEqual(pins.map((pin) => [pin.repository, pin.form, pin.sha && pin.sha.slice(0, 1), pin.tag, pin.line]), [
    ['octolab/hugs', 'uses', 'a', 'v0.1.0', 1],
    ['octomation/skills-action', 'uses', 'b', null, 2],
    ['octolab/hugs', 'uses', null, 'v0.1.0', 4],
    ['octomation/vanity-action', 'npx', 'c', 'v0.2.3', 5],
    ['octomation/brew-action', 'checkout', 'c', 'v0.2.4', 7],
  ]);
  assert.deepEqual(['v0.10.0', 'v0.2.0', 'v1.0.0', 'v0.9.9'].sort(compare), ['v0.2.0', 'v0.9.9', 'v0.10.0', 'v1.0.0']);
  // a comment pins nothing: a historical command kept beside the current one, a shell comment in run, a tail comment
  const current = pinsOf('.github/workflows/ci.yml', [
    `        run: npx -y github:octomation/install-action#${SHA_A} check --root . # v0.4.0`,
    `# npx -y github:octomation/install-action#${SHA_B} check --root . # v0.3.2`,
    '        run: |',
    `          # npx -y github:octomation/install-action#${SHA_B} check --root . # v0.3.2`,
    `          echo ok # github:octomation/install-action#${SHA_C}`,
    `      # - uses: octolab/hugs@${SHA_B} # v0.1.0`,
  ].join('\n'));
  assert.deepEqual(current.map((pin) => [pin.repository, pin.sha, pin.tag, pin.line]), [['octomation/install-action', SHA_A, 'v0.4.0', 1]]);
});

// The deploy job of the starter, the shape the survey certifies, and the mutations that leave it.
const STARTER_DEPLOY = () => showcase(options('install')).find((file) => file.path === '.github/workflows/cd.docs.yml').content;
const GUARD_STEP = (text) => text.slice(text.indexOf('      - name: Guard the live site\n'), text.indexOf('      - name: Deploy it to GitHub Pages\n'));
const DEPLOY_STEP = (text) => text.slice(text.indexOf('      - name: Deploy it to GitHub Pages\n'));
const status = (text) => deploysOf(text).map((deploy) => deploy.status);

test('the survey: it certifies the guard of the starter and of every OctoLab showcase', () => {
  assert.deepEqual(status(STARTER_DEPLOY()), ['proven']);
  for (const type of Object.keys(TYPES)) {
    const text = showcase(options(type)).find((file) => file.path === '.github/workflows/cd.docs.yml').content;
    assert.deepEqual(status(text), ['proven'], type);
  }
  // the deploy jobs of the five OctoLab showcases, copied as they are
  const fixtures = join(repo, 'hub', 'testdata', 'deploys');
  const files = readdirSync(fixtures).sort();
  assert.deepEqual(files, ['changelog.pages.yml', 'homebrew-tap.cd.docs.yml', 'install.cd.scripts.yml', 'skills.cd.docs.yml', 'vanity.cd.urls.yml']);
  for (const file of files) assert.deepEqual(status(readFileSync(join(fixtures, file), 'utf8')), ['proven'], file);
});

test('the survey: the guard of Hugs is the action itself, with the inputs action.yml gives the guard', () => {
  const action = readFileSync(join(repo, 'action.yml'), 'utf8');
  const call = action.match(/^ *guard\) .*$/m)[0];
  const env = Object.fromEntries([...action.matchAll(/^ {8}([A-Z_]+): \$\{\{ inputs\.([a-z_-]+) \}\}$/gm)].map(([, name, input]) => [name, input]));
  const read = [...call.matchAll(/\$([A-Z_]+)/g)].map(([, name]) => env[name]).filter(Boolean);
  assert.deepEqual([...new Set(['command', ...read])].sort(), [...GUARD_INPUTS].sort());
});

test('the survey: whatever leaves the shape is not proven, and never missing', () => {
  const text = STARTER_DEPLOY();
  const guard = GUARD_STEP(text);
  const deploy = DEPLOY_STEP(text);
  const inGuard = (from, to) => text.replace(guard, guard.replace(from, to));
  const inDeploy = (from, to) => text.replace(deploy, deploy.replace(from, to));
  const inJob = (line) => text.replace('  deploy:\n    name: Deploying\n', `  deploy:\n    name: Deploying\n    ${line}\n`);
  const withLine = '        with:\n';
  const deployAt = text.indexOf('\n  deploy:\n');
  const inDeployJob = (from, to) => text.slice(0, deployAt) + text.slice(deployAt).replace(from, to);
  const inSteps = (step) => inDeployJob('    steps:\n', '    steps:\n' + step);
  const mutations = {
    // a condition, or a failure allowed, on the guard (19)
    'guard if': inGuard(withLine, "        if: github.run_attempt == '1'\n" + withLine),
    'guard continue-on-error': inGuard(withLine, '        continue-on-error: true\n' + withLine),
    // a condition on the deploy, with any status function, or none (23)
    'deploy if success() == false': inDeploy(withLine, '        if: success() == false\n' + withLine),
    'deploy if success() || main': inDeploy(withLine, "        if: success() || github.ref == 'refs/heads/main'\n" + withLine),
    'deploy if plain': inDeploy(withLine, "        if: github.ref == 'refs/heads/main'\n" + withLine),
    'deploy if Always()': inDeploy(withLine, '        if: ${{ Always() }}\n' + withLine),
    // YAML the scanner does not read (24)
    'quoted if key': inGuard(withLine, "        \"if\": github.run_attempt == '1'\n" + withLine),
    'quoted continue-on-error key': inGuard(withLine, '        "continue-on-error": true\n' + withLine),
    'space before the colon': inGuard(withLine, '        continue-on-error : true\n' + withLine),
    'multi-line plain if': inDeploy(withLine, "        if: github.ref == 'refs/heads/main' &&\n          always()\n" + withLine),
    'block scalar if': inDeploy(withLine, '        if: >-\n          always()\n' + withLine),
    'flow mapping of the guard': inGuard(/        with:\n[^]*$/, '        with: { command: guard, started: ${{ needs.build.outputs.started }}, attempt: ${{ needs.build.outputs.attempt }} }\n'),
    'anchor': inGuard('          command: guard', '          command: &c guard'),
    'merge key': inGuard(withLine, '        <<: *x\n' + withLine),
    'tab': inGuard('          command: guard', '\t  command: guard'),
    // a step that prints a guard, or one that runs check with a command in env (25)
    'printed guard': text.replace(guard, ["      - name: Show guard example", '        run: |', "          cat <<'EXAMPLE'", `          uses: octolab/hugs@${SHA_A} # v0.2.0`, '          with:', '            command: guard', '          EXAMPLE', ''].join('\n')),
    'check with env command': inGuard('          command: guard', '          command: check').replace(GUARD_STEP(text).split('\n')[2], GUARD_STEP(text).split('\n')[2] + '\n        env:\n          command: guard'),
    'command check': inGuard('          command: guard', '          command: check'),
    'command quoted in the value': inGuard('          command: guard', '          command: "guard # x"'),
    // the attempt of the deploy job itself, or another than the artifact's (26)
    'attempt of this run': inGuard('attempt: ${{ needs.build.outputs.attempt }}', 'attempt: ${{ github.run_attempt }}'),
    'attempt of another output': inGuard('attempt: ${{ needs.build.outputs.attempt }}', 'attempt: ${{ needs.build.outputs.other }}'),
    'artifact of another attempt': inDeploy('github-pages-${{ needs.build.outputs.attempt }}', 'github-pages-${{ github.run_attempt }}'),
    'attempt of a job it does not need': inGuard('needs.build.outputs.attempt', 'needs.check.outputs.attempt').replace('github-pages-${{ needs.build.outputs.attempt }}', 'github-pages-${{ needs.check.outputs.attempt }}'),
    // the job: a condition, a failure allowed, a key outside the shape
    'job if always()': inJob('if: always()'),
    'job if unknown': inJob("if: github.ref == 'refs/heads/main'"),
    'job continue-on-error': inJob('continue-on-error: true'),
    'job strategy': inJob('timeout-minutes: 5'),
    // the inputs: one the guard does not take, another repository, a tag instead of a commit
    'guard input it does not take': inGuard('          command: guard', '          command: guard\n          root: .'),
    'guard of another repository': inGuard('          command: guard', '          command: guard\n          repository: acme/other'),
    'guard by tag': inGuard(/octolab\/hugs@[0-9a-f]{40}/, 'octolab/hugs@v0.2.0'),
    'deploy input': inDeploy('          artifact_name:', '          preview: true\n          artifact_name:'),
    'a step between': text.replace(deploy, '      - name: Wait\n        uses: actions/setup-node@' + SHA_B + ' # v1.0.0\n' + deploy),
    // a key with a capital, read by GitHub whatever its case (53)
    'an input of the guard with capitals': inGuard('          command: guard', '          Command: guard'),
    'a key of the deploy job with capitals': inJob('Timeout-Minutes: 5'),
    'a key of the environment with capitals': text.replace('      name: github-pages\n', '      Name: github-pages\n'),
    // started from a job the deploy does not need
    'started of a job it does not need': inGuard('started: ${{ needs.build.outputs.started }}', 'started: ${{ needs.check.outputs.started }}'),
    // the deploy job holds Node, Pages, the guard and the deploy, in that order, each step under the rules of a step
    // of the jobs the survey follows (56)
    'a checkout by tag in the deploy job': inSteps('      - uses: actions/checkout@v4\n'),
    'a checkout in capitals in the deploy job': inSteps('      - uses: Actions/Checkout@' + SHA_C + '\n'),
    'a checkout with a slash in the deploy job': inSteps('      - uses: actions/checkout/@' + SHA_C + '\n'),
    'a checkout in the deploy job': inSteps('      - uses: actions/checkout@' + SHA_C + '\n'),
    'Node by tag': inDeployJob('actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce', 'actions/setup-node@v6'),
    'Node of a file': inDeployJob('          node-version: 24\n', '          node-version-file: .nvmrc\n'),
    'an empty Node': inDeployJob('          node-version: 24\n', "          node-version: ''\n"),
    'Pages before Node': inDeployJob(/( {6}- name: Set up Node\n(?: {8}.*\n)+)( {6}- name: Configure Pages\n {8}uses: .*\n)/, '$2$1'),
    'a step after the deploy': text + '      - name: Tell\n        uses: actions/setup-node@' + SHA_B + ' # v1.0.0\n',
    'an empty token': inGuard('          command: guard', "          command: guard\n          token: ''"),
    // every input takes the values of the table, as the showcases write them (57)
    'a guard input named constructor': inGuard('          command: guard', '          command: guard\n          constructor: x'),
    'a token of null': inGuard('          command: guard', '          command: guard\n          token: null'),
    'a token of ~': inGuard('          command: guard', '          command: guard\n          token: ~'),
    'a token of a blank': inGuard('          command: guard', "          command: guard\n          token: ' '"),
    'the latest Node': inDeployJob('          node-version: 24\n', '          node-version: latest\n'),
    // an action of the proof spelled otherwise than the showcases spell it (55)
    'the guard with a trailing slash': inGuard(/octolab\/hugs@/, 'octolab/hugs/@'),
    'the guard in capitals': inGuard(/octolab\/hugs@/, 'OctoLab/Hugs@'),
    'the deploy with a path': inDeploy(/actions\/deploy-pages@/, 'actions/deploy-pages/@'),
  };
  for (const [name, mutated] of Object.entries(mutations)) {
    assert.notEqual(mutated, text, `${name}: the mutation applies`);
    const found = deploysOf(mutated);
    assert.equal(found.length, 1, `${name}: the deploy is found`);
    assert.notEqual(found[0].status, 'proven', name);
    if (name !== 'a step between') assert.notEqual(found[0].status, 'unguarded', `${name}: a guard not proven is no missing guard`);
    assert.ok(found[0].at > 0, `${name}: the line outside the shape`);
  }
  // a name of an action of the proof that is no step the survey read: the deploy is not proven, and the name is a
  // deploy it cannot read
  const named = deploysOf(inGuard('      - name: Guard the live site\n', '      - name: Guard the live site before actions/deploy-pages\n'));
  assert.deepEqual(named.map((one) => one.status).sort(), ['unproven', 'unreadable']);
  assert.match(named.find((one) => one.status === 'unproven').why, /actions\/deploy-pages named 2 times, and 1 such steps read/);
  // no guard at all, and the guard in another job
  assert.deepEqual(status(text.replace(guard, '')), ['unguarded']);
  // the guard in the job before: the deploy job alone runs without it
  const moved = text.replace(guard, '').replace('  deploy:\n', guard.replace(/^      - name: /, '      - name: ') + '  deploy:\n');
  assert.deepEqual(status(moved), ['unguarded']);
});

test('the survey: a file it cannot read line by line is unreadable as a whole', () => {
  const text = STARTER_DEPLOY();
  const guard = GUARD_STEP(text);
  const deploy = DEPLOY_STEP(text);
  const cases = {
    // a carriage return alone, and the next line of Unicode, start a line YAML reads (32)
    'carriage return': text + '\r        if: always()\n',
    'next line': text.replace('Guard the live site', 'Guard the live site # comment\u0085        continue-on-error: true'),
    'line separator': text.replace('Guard the live site', 'Guard the live site\u2028'),
    'paragraph separator': text.replace('Guard the live site', 'Guard the live site\u2029'),
    // white space YAML keeps in a value, where the survey would see a comment (34)
    'no-break space': text.trimEnd() + '\u00a0#legacy\n',
    'tab in a value': text.replace('command: guard', 'command:\tguard'),
    'ideographic space': text.replace('Deploying', 'Deploying\u3000'),
    // an escape decodes to what the survey does not see (35)
    'escaped slash': text + text.slice(text.indexOf('  deploy:\n')).replace('  deploy:\n', '  again:\n').replace(guard, '').replace(/uses: actions\/deploy-pages@([0-9a-f]{40})/, 'uses: "actions\\x2fdeploy-pages@$1"'),
    'escape in a name': text.replace('Guard the live site', '"Guard the live\\u0020site"'),
    'byte order mark inside': text.replace('jobs:', '\ufeffjobs:'),
  };
  for (const [name, mutated] of Object.entries(cases)) {
    const read = readFile(mutated);
    assert.ok(read.bad?.line > 0, `${name}: unreadable, with its line`);
    const found = deploysOf(mutated);
    assert.ok(found.length >= 1, `${name}: the deploy is accounted for`);
    for (const one of found) assert.equal(one.status, 'unreadable', name);
  }
  // both deploys of the escaped one are named, the hidden one by its line
  assert.equal(deploysOf(cases['escaped slash']).length, 1, 'the escaped one is not found by name, and the file is refused whole');
  assert.ok(readFile(cases['escaped slash']).bad.why.includes('backslash'));
  // what stays readable: a byte order mark at the start, line ends of Windows, odd spaces in a comment, a backslash in a run block
  assert.deepEqual(status('\ufeff' + text), ['proven']);
  assert.deepEqual(status(text.replaceAll('\n', '\r\n')), ['proven']);
  assert.deepEqual(status(text.replace('jobs:\n', 'jobs:\n  # a comment\u00a0with\tspaces\n')), ['proven']);
  assert.ok(!readFile('jobs:\n  x:\n    steps:\n      - run: |\n          printf "a\\n"\n').bad);
  // the five showcases and the starters stay readable
  for (const file of readdirSync(join(repo, 'hub', 'testdata', 'deploys'))) assert.equal(readFile(readFileSync(join(repo, 'hub', 'testdata', 'deploys', file), 'utf8')).bad, undefined, file);
});

test('the survey: an environment around the deploy job leaves the shape', () => {
  const text = STARTER_DEPLOY();
  // a workflow-level env or defaults reaches the guard, a shell that runs nothing among them (33)
  for (const block of ['env:\n  SHELLOPTS: noexec\n', 'defaults:\n  run:\n    shell: bash\n', 'run-name: x\n', '"env":\n  X: y\n']) {
    const found = deploysOf(text.replace('jobs:\n', block + 'jobs:\n'));
    assert.deepEqual(found.map((deploy) => deploy.status), ['unproven'], block);
  }
  // and the deploy job's own env, defaults, or of a step
  const inJob = (line) => text.replace('  deploy:\n    name: Deploying\n', `  deploy:\n    name: Deploying\n${line}`);
  assert.deepEqual(status(inJob('    env:\n      SHELLOPTS: noexec\n')), ['unproven']);
  assert.deepEqual(status(inJob('    defaults:\n      run:\n        shell: sh\n')), ['unproven']);
  const guard = GUARD_STEP(text);
  assert.deepEqual(status(text.replace(guard, guard.replace('        with:\n', '        env:\n          SHELLOPTS: noexec\n        with:\n'))), ['unproven']);
});

test('the survey: the guard holds the commit of the job that built the attempt, or none', () => {
  const text = STARTER_DEPLOY();
  const guard = GUARD_STEP(text);
  const sha = (value) => text.replace(guard, guard.replace('sha: ${{ needs.build.outputs.sha }}', value === null ? '' : `sha: ${value}`).replace('\n\n', '\n'));
  assert.deepEqual(status(sha('${{ needs.build.outputs.sha }}')), ['proven']);
  assert.deepEqual(status(sha(null)), ['proven'], 'absent: the commit of the event');
  // the commit of the event while the build may read another, another output, a job it does not need (36)
  for (const value of ['${{ github.sha }}', '${{ needs.build.outputs.head }}', '${{ needs.other.outputs.sha }}', SHA_A, '${{ steps.x.outputs.sha }}']) {
    assert.deepEqual(status(sha(value)), ['unproven'], value);
  }
  // the job check, as the vanity showcase fixes the commit there, once the deploy needs it
  const vanity = text.replace('needs: [ build ]\n    runs-on', 'needs: [ check, build ]\n    runs-on');
  assert.deepEqual(status(vanity.replace('sha: ${{ needs.build.outputs.sha }}', 'sha: ${{ needs.check.outputs.sha }}')), ['proven']);
  assert.deepEqual(status(sha('${{ needs.check.outputs.sha }}')), ['unproven'], 'check, when the deploy does not need it');
  // with no sha, the build checks out the commit of the event: no ref, or the sha of a job that fixed it
  const at = text.indexOf('\n  build:\n');
  const revision = sha(null).slice(0, at) + sha(null).slice(at).replace('ref: ${{ needs.check.outputs.sha }}', 'ref: ${{ inputs.revision }}');
  assert.deepEqual(status(revision), ['unproven'], 'absent, and the build checks out a revision');
});

test('the survey: npx pins come only from a run it reads, never from a shell comment', () => {
  const pins = (lines) => pinsOf('.github/workflows/ci.yml', ['jobs:', '  x:', '    steps:', ...lines, ''].join('\n')).map((pin) => [pin.repository, pin.sha, pin.tag]);
  const npx = (sha) => `npx -y github:octomation/install-action#${sha} check --root .`;
  // a shell comment in quotes, single or double, or in a block (37)
  assert.deepEqual(pins([`      - run: "# ${npx(SHA_B)}"`]), []);
  assert.deepEqual(pins([`      - run: '  # ${npx(SHA_B)}'`]), []);
  assert.deepEqual(pins(['      - run: |', `          # ${npx(SHA_B)}`, '          echo ok']), []);
  // a run it cannot read: in flow, folded over lines in quotes, a value of another key
  assert.deepEqual(pins([`      - run: "echo &&`, `          ${npx(SHA_B)}"`]), []);
  assert.deepEqual(pins([`      - { run: "${npx(SHA_B)}" }`]), []);
  assert.deepEqual(pins(['      - env:', `          X: ${npx(SHA_B)}`, '        run: echo']), []);
  assert.deepEqual(pins(['      - run: |', `          cat <<'EOF'`, `          uses: octolab/hugs@${SHA_B} # v0.1.0`, '          EOF']), [], 'a uses: in a block scalar is text');
  // what runs: plain, quoted, a block, with the version in the comment after it
  assert.deepEqual(pins([`      - run: ${npx(SHA_A)} # v0.4.0`]), [['octomation/install-action', SHA_A, 'v0.4.0']]);
  assert.deepEqual(pins([`      - run: '${npx(SHA_A)} # v0.4.0'`]), [['octomation/install-action', SHA_A, 'v0.4.0']]);
  assert.deepEqual(pins(['      - run: |', `          ${npx(SHA_A)} # v0.4.0`]), [['octomation/install-action', SHA_A, 'v0.4.0']]);
  // a file it cannot read pins nothing
  assert.deepEqual(pins([`      - run: ${npx(SHA_A)} # v0.4.0\u00a0`]), []);
});

test('the survey: a deploy it cannot read is a finding, wherever deploy-pages is named', () => {
  const text = STARTER_DEPLOY();
  const deploy = DEPLOY_STEP(text);
  // a quoted key hides no deploy
  assert.deepEqual(status(text.replace(deploy, deploy.replace('        uses: actions/deploy-pages', '        "uses": actions/deploy-pages'))).map((s) => s === 'proven'), [false]);
  // outside any job, in a flow mapping, in a value, in a composite action, in a run block
  assert.deepEqual(status(`runs:\n  using: composite\n  steps:\n    - uses: actions/deploy-pages@${SHA_C} # v5.0.1\n`), ['unreadable']);
  assert.deepEqual(status(`jobs: { deploy: { runs-on: x, steps: [ { uses: actions/deploy-pages@${SHA_C} } ] } }\n`), ['unreadable']);
  assert.deepEqual(status(`jobs:\n  deploy:\n    runs-on: x\n    steps:\n      - name: x\n        run: |\n          echo actions/deploy-pages\n`).map((s) => s === 'proven'), [false]);
  // a comment names no deploy
  assert.deepEqual(status('# actions/deploy-pages is not used here\njobs:\n  x:\n    steps: []\n'), []);
  // two deploys: each on its own, the second of another artifact, as another github-pages- leaves the first unproven
  const again = text.slice(text.indexOf('  deploy:\n')).replace('  deploy:\n', '  again:\n').replace(GUARD_STEP(text), '');
  assert.deepEqual(status(text + again.replace('github-pages-', 'site-')), ['proven', 'unguarded']);
  assert.deepEqual(status(text + again), ['unproven', 'unguarded']);
});

test('the survey: the newest release is a release tag when GitHub gives the tags, never a comment', async () => {
  const { family, from } = surveyed();
  const path = join(from['example/install'], '.github/workflows/ci.yml');
  writeFileSync(path, readFileSync(path, 'utf8') + `      - uses: octolab/hugs@${'d'.repeat(40)} # v9.8.7\n`);
  const net = { api: async (at) => (at.startsWith('/repos/octolab/hugs/tags') ? [{ name: 'v0.1.1', commit: { sha: SHA_B } }] : null), raw: async () => null };
  const result = await survey({ family, from, net });
  assert.equal(result.latest['octolab/hugs'], 'v0.1.1');
  assert.ok(has(result, 'example/install', /pins octolab\/hugs at ddddddd, the commit of no release tag/));
  // a whole list with no release tag, empty or of prereleases only, is an answer: no release, and the comment proves nothing
  for (const list of [[], [{ name: 'v1.0.0-rc.1', commit: { sha: SHA_B } }, { name: 'next', commit: { sha: SHA_C } }]]) {
    const none = await survey({ family, from, net: { api: async (at) => (at.startsWith('/repos/octolab/hugs/tags') ? list : null), raw: async () => null } });
    assert.equal(none.latest['octolab/hugs'], null, JSON.stringify(list));
    assert.ok(has(none, 'example/install', /pins octolab\/hugs at ddddddd, the commit of no release tag/));
    assert.ok(!has(none, 'octolab/hugs', /tags of octolab\/hugs are unread/));
  }
  // a list GitHub did not give, or gave in part, is unread: the newest version in sight, said to be unproven
  const unread = await survey({ family, from, net: { api: async () => null, raw: async () => null } });
  assert.equal(unread.latest['octolab/hugs'], 'v9.8.7');
  assert.ok(has(unread, 'octolab/hugs', /the tags of octolab\/hugs are unread \(GitHub gave no whole list\)/));
  const full = Array.from({ length: 100 }, (_, i) => ({ name: `v0.0.${i}`, commit: { sha: SHA_B } }));
  const part = await survey({ family, from, net: { api: async (at) => (at === '/repos/octolab/hugs/tags?per_page=100&page=1' ? full : null), raw: async () => null } });
  assert.equal(part.latest['octolab/hugs'], 'v9.8.7');
  assert.ok(has(part, 'octolab/hugs', /are unread/));
  // offline the same
  const offline = await survey({ family, from, offline: true });
  assert.equal(offline.latest['octolab/hugs'], 'v9.8.7');
  assert.ok(has(offline, 'octolab/hugs', /the tags of octolab\/hugs are unread \(--offline\)/));
});

test('the survey: the newest announcement of a project is the one published last', async () => {
  const records = [
    { file: 'history/rocket/2026-12-01-v1.0.10.json', project: 'rocket', published_at: '2026-12-01T12:00:00Z', written_by: 'example/changelog-action@v1.0.0' },
    { file: 'history/rocket/2026-12-01-v1.0.9.json', project: 'rocket', published_at: '2026-12-01T10:00:00Z', written_by: 'example/changelog-action@v0.9.0' },
    { file: 'history/gears/2026-09-01-started.json', project: 'gears', published_at: '2026-09-01T08:00:00Z', written_by: 'manual' },
  ];
  assert.deepEqual(newestAnnouncements(records).map((record) => record.file), ['history/gears/2026-09-01-started.json', 'history/rocket/2026-12-01-v1.0.10.json']);
  // in the survey: the older writer of the same day is not taken for the newest
  const { family, from } = surveyed();
  const dir = join(from['example/changelog'], 'history', 'rocket');
  const base = readJson(join(dir, '2026-11-15-v1.2.0.json'));
  writeFileSync(join(dir, '2026-12-01-v1.0.10.json'), JSON.stringify({ ...base, tag: 'v1.0.10', published_at: '2026-12-01T12:00:00Z', written_by: 'example/changelog-action@v1.0.0' }));
  writeFileSync(join(dir, '2026-12-01-v1.0.9.json'), JSON.stringify({ ...base, tag: 'v1.0.9', published_at: '2026-12-01T10:00:00Z', written_by: 'example/changelog-action@v0.9.0' }));
  const result = await survey({ family, from, offline: true });
  const shown = result.showcases.find((entry) => entry.repository === 'example/changelog');
  assert.equal(shown.publishers.find((record) => record.file.startsWith('history/rocket/')).file, 'history/rocket/2026-12-01-v1.0.10.json');
  assert.ok(!has(result, 'example/changelog', /changelog-action@v0\.9\.0/));
});

test('the skill: the admission of owner.md checks the form of the gate before it writes', (t) => {
  const text = readFileSync(join(SKILL, 'references', 'owner.md'), 'utf8');
  const filter = text.match(/jq -ce --arg id "\$id" --arg r acme\/tool '([^']+)'/)?.[1];
  assert.ok(filter, 'owner.md: the jq filter of the admission');
  if (spawnSync('jq', ['--version']).status !== 0) return t.skip('no jq');
  const jq = (value) => spawnSync('jq', ['-ce', '--arg', 'id', '42', '--arg', 'r', 'acme/tool', filter], { input: value, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(jq('{"7": "acme/other"}').stdout), { 7: 'acme/other', 42: 'acme/tool' });
  for (const refused of ['{"tool": 123}', '{"7": 7}', '[]', '"x"']) assert.notEqual(jq(refused).status, 0, refused);
  // as owner.md says: the form of the values is not checked, the action refuses such a gate when it reads it
  assert.equal(jq('{"7": "broken"}').status, 0);
});

test('the survey: the commit the guard holds is followed to the checkout of the build, as the showcases have it', () => {
  const text = STARTER_DEPLOY();
  const build = (from, to) => { const at = text.indexOf('\n  build:\n'); const end = text.indexOf('\n  deploy:\n'); return text.slice(0, at) + text.slice(at, end).replace(from, to) + text.slice(end); };
  const check = (from, to) => { const at = text.indexOf('\n  check:\n'); const end = text.indexOf('\n  build:\n'); return text.slice(0, at) + text.slice(at, end).replace(from, to) + text.slice(end); };
  assert.ok(text.includes('ref: ${{ needs.check.outputs.sha }}'));
  const mutations = {
    // a fallback for a rebuild by hand: the artifact may hold another commit than the guard (39)
    'a fallback in the ref': build('ref: ${{ needs.check.outputs.sha }}', 'ref: ${{ inputs.revision || needs.check.outputs.sha }}'),
    'another ref': build('ref: ${{ needs.check.outputs.sha }}', 'ref: ${{ needs.check.outputs.base }}'),
    'no ref while the sha is forwarded': build('          ref: ${{ needs.check.outputs.sha }}\n', ''),
    'a ref in flow': build('        with:\n          ref: ${{ needs.check.outputs.sha }}\n          persist-credentials: false\n', '        with: { ref: main }\n'),
    'a checkout into a path': build('          persist-credentials: false\n', '          persist-credentials: false\n          path: site\n'),
    'a second checkout of the repository': build('      - name: Set up Node\n', '      - name: Again\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          ref: main\n      - name: Set up Node\n'),
    // a second checkout of the same repository by name, into the root, for a rebuild by hand (46)
    'a checkout naming its repository': build('      - name: Set up Node\n', '      - name: Check out the requested revision for a manual rebuild\n        if: inputs.revision\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          repository: ${{ github.repository }}\n          ref: ${{ inputs.revision }}\n          persist-credentials: false\n      - name: Set up Node\n'),
    'a checkout into the root by path': build('      - name: Set up Node\n', '      - name: Again\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          repository: acme/other\n          path: .\n      - name: Set up Node\n'),
    'a checkout in flow': build('      - name: Set up Node\n', '      - name: Again\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with: { repository: acme/other, path: .aux }\n      - name: Set up Node\n'),
    'the only checkout names its repository': build('          ref: ${{ needs.check.outputs.sha }}\n', '          repository: ${{ github.repository }}\n          ref: ${{ needs.check.outputs.sha }}\n'),
    // a step the reader would have left out of the count: aligned values, a folded uses:, a name in mixed case (48)
    'aligned values': build('      - name: Set up Node\n', '      - name: Check out the requested revision for a manual rebuild\n        if:    inputs.revision\n        uses:  actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          repository: ${{ github.repository }}\n          ref: ${{ inputs.revision }}\n          persist-credentials: false\n      - name: Set up Node\n'),
    'a folded uses': build('      - name: Set up Node\n', '      - name: Again\n        uses: >-\n          actions/checkout@' + SHA_C + '\n        with:\n          ref: ${{ inputs.revision }}\n      - name: Set up Node\n'),
    'a checkout in mixed case': build('      - name: Set up Node\n', '      - name: Again\n        uses: Actions/Checkout@' + SHA_C + ' # v7.0.1\n        with:\n          ref: ${{ inputs.revision }}\n      - name: Set up Node\n'),
    'a checkout the reader does not count': build('      - name: Set up Node\n', '      - name: Again\n        run: |\n          echo uses: actions/checkout\n      - name: Set up Node\n'),
    'a step in flow': build('      - name: Set up Node\n', '      - { name: Again, uses: actions/checkout@' + SHA_C + ' }\n      - name: Set up Node\n'),
    'a key of the job in quotes': build('    runs-on: ubuntu-24.04\n', '    "runs-on": ubuntu-24.04\n'),
    // a second checkout is exempt only as another repository named literally, into a dot-folder of its own (49)
    'the sources of a revision in a dot-folder, built from there': build('      - name: Set up Node\n', '      - name: Check out site sources for the requested revision\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          ref: ${{ inputs.revision || needs.check.outputs.sha }}\n          path: .source\n          persist-credentials: false\n      - name: Set up Node\n').replaceAll('          root: .\n', '          root: .source\n'),
    'the repository again in a dot-folder': build('      - name: Set up Node\n', '      - name: Again\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          ref: main\n          path: .source\n      - name: Set up Node\n'),
    'a repository by expression in a dot-folder': build('      - name: Set up Node\n', '      - name: Again\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          repository: ${{ github.repository }}\n          path: .source\n      - name: Set up Node\n'),
    // the build reads the root and writes _site, and _site is what goes up
    'Hugs builds another root': build('          command: build\n          root: .\n', '          command: build\n          root: site\n'),
    'Hugs checks another root': build('          command: check\n          root: .\n', '          command: check\n          root: ./site\n'),
    'Hugs writes another folder': build('          out: _site\n', '          out: _out\n'),
    'Hugs in flow': build('        with:\n          command: check\n          root: .\n', '        with: { command: check, root: . }\n'),
    'another folder uploaded': build('          path: _site\n', '          path: _out\n'),
    'no folder uploaded': build('          path: _site\n', ''),
    // the artifact the deploy takes is the one the certified job uploads, and only it (50)
    'another name uploaded': build('          name: github-pages-${{ github.run_attempt }}\n', '          name: site-${{ github.run_attempt }}\n'),
    'an attempt that is not of the run': build('      attempt: ${{ github.run_attempt }}\n', '      attempt: 1\n'),
    'a second producer in another job': text.replace('\n  deploy:\n', '\n  extra:\n    name: Extra\n    runs-on: ubuntu-24.04\n    steps:\n      - name: Upload\n        uses: actions/upload-pages-artifact@' + SHA_C + ' # v5.0.0\n        with:\n          path: docs\n\n  deploy:\n'),
    'another upload named github-pages': text.replace('\n  deploy:\n', '\n  extra:\n    name: Extra\n    runs-on: ubuntu-24.04\n    steps:\n      - name: Upload\n        uses: actions/upload-artifact@' + SHA_C + ' # v7.0.0\n        with:\n          name: github-pages-${{ github.run_attempt }}\n          path: docs\n\n  deploy:\n'),
    'the producer of the artifact is another build': (() => {
      const at = text.indexOf('\n  build:\n'); const end = text.indexOf('\n  deploy:\n');
      const baseline = text.slice(at, end).replace('\n  build:\n', '\n  baseline:\n').replace(/\n    outputs:\n(?:      .*\n|      #.*\n)+/, '\n')
        .replace('ref: ${{ needs.check.outputs.sha }}', 'ref: ${{ github.event.before || needs.check.outputs.sha }}');
      const renamed = text.slice(at, end).replace('name: github-pages-${{ github.run_attempt }}', 'name: baseline-${{ github.run_attempt }}');
      return (text.slice(0, at) + renamed + baseline + text.slice(end)).replace('    needs: [ build ]\n    runs-on: ubuntu-24.04\n    permissions:\n      contents: read\n      deployments: read', '    needs: [ build, baseline ]\n    runs-on: ubuntu-24.04\n    permissions:\n      contents: read\n      deployments: read');
    })(),
    // a step the proof rests on runs whenever its job does, and the job does not go on past a failure (51)
    'a checkout skipped on a retry': build('    runs-on: ubuntu-24.04\n', '    runs-on: self-hosted\n').replace(/( {6}- name: Checkout the repository\n)( {8}uses: actions\/checkout@\S+ # v[\d.]+\n {8}with:\n {10}ref: \$\{\{ needs\.check\.outputs\.sha \}\})/, "$1        if: github.run_attempt == '1' || hashFiles('hugs.json') == ''\n$2"),
    'a checkout that may fail': build('          ref: ${{ needs.check.outputs.sha }}\n          persist-credentials: false\n', '          ref: ${{ needs.check.outputs.sha }}\n          persist-credentials: false\n        continue-on-error: true\n'),
    'a step of Hugs on a condition': build('      - name: Build the site\n', '      - name: Build the site\n        if: github.run_attempt == \'1\'\n'),
    'an upload on a condition': build('      - name: Upload the site\n', '      - name: Upload the site\n        if: success()\n'),
    'a step of Hugs with its own environment': build('      - name: Build the site\n', '      - name: Build the site\n        env:\n          HUGS_ROOT: site\n'),
    'a build that may fail and go on': build('    runs-on: ubuntu-24.04\n', '    runs-on: ubuntu-24.04\n    continue-on-error: true\n'),
    'a build on another condition': build('    runs-on: ubuntu-24.04\n', '    if: always()\n    runs-on: ubuntu-24.04\n'),
    'the commit fixed on a condition': check('      - name: Fix the commit of this run\n', '      - name: Fix the commit of this run\n        if: github.run_attempt == \'1\'\n'),
    'a check that may fail and go on': check('    runs-on: ubuntu-24.04\n', '    runs-on: ubuntu-24.04\n    continue-on-error: true\n'),
    // any other github-pages- in the file, a name under a key in quotes too
    'a name in quotes': text.replace('\n  deploy:\n', '\n  extra:\n    name: Extra\n    runs-on: ubuntu-24.04\n    steps:\n      - "name": Upload\n        "uses": actions/upload-artifact@' + SHA_C + ' # v7.0.0\n        "with":\n          "name": github-pages-report\n          path: docs\n\n  deploy:\n'),
    'another output forwarded': build('      sha: ${{ needs.check.outputs.sha }}', '      sha: ${{ needs.check.outputs.head }}'),
    // a second build with a trailing slash in its uses, into the same _site (55)
    'a second build of another catalog': build('      - name: Check the showcase\n', '      - name: Check out the published catalog\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          repository: acme/catalog\n          path: .catalog\n          persist-credentials: false\n      - name: Check the showcase\n').replace('      - name: Upload the site\n', '      - name: Build the public catalog for manual delivery\n        if: github.event_name == \'workflow_dispatch\'\n        uses: octolab/hugs/@' + SHA + ' # v0.2.0\n        with:\n          command: build\n          root: .catalog\n          out: _site\n      - name: Upload the site\n'),
    'a second build of another catalog, always': build('      - name: Check the showcase\n', '      - name: Check out the published catalog\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          repository: acme/catalog\n          path: .catalog\n          persist-credentials: false\n      - name: Check the showcase\n').replace('      - name: Upload the site\n', '      - name: Build the public catalog for manual delivery\n        uses: octolab/hugs/@' + SHA + ' # v0.2.0\n        with:\n          command: build\n          root: .catalog\n          out: _site\n      - name: Upload the site\n'),
    'Hugs in capitals': build('        uses: octolab/hugs@' + SHA + ' # v0.2.0\n        with:\n          command: build\n', '        uses: OctoLab/Hugs@' + SHA + ' # v0.2.0\n        with:\n          command: build\n'),
    'Hugs with a path': build('        uses: octolab/hugs@' + SHA + ' # v0.2.0\n        with:\n          command: build\n', '        uses: octolab/hugs/hub@' + SHA + ' # v0.2.0\n        with:\n          command: build\n'),
    'Hugs by tag': build('        uses: octolab/hugs@' + SHA + ' # v0.2.0\n        with:\n          command: build\n', '        uses: octolab/hugs@v0.2.0\n        with:\n          command: build\n'),
    'a checkout by tag': build(/actions\/checkout@[0-9a-f]{40} # v7\.0\.1/, 'actions/checkout@v7'),
    'an upload with a trailing slash': build(/actions\/upload-pages-artifact@/, 'actions/upload-pages-artifact/@'),
    'Hugs named in a run': build('      - name: Set up Node\n', '      - name: Say\n        run: |\n          echo octolab/hugs\n      - name: Set up Node\n'),
    // an input with no value is an empty value, and none of the steps of the proof takes one
    'an empty command': build('          command: build\n', '          command:\n'),
    'an empty ref': build('          ref: ${{ needs.check.outputs.sha }}\n', '          ref:\n'),
    'an empty path': build('          path: _site\n', '          path:\n'),
    'an empty root': build('          command: build\n          root: .\n', '          command: build\n          root:\n'),
    'an empty input in quotes': build('          persist-credentials: false\n', "          persist-credentials: ''\n"),
    // every input takes the values of the table, as the showcases write them: a manifest uploaded over the site (57)
    'a manifest over the index of the site': build('          manifest: ${{ runner.temp }}/site.manifest.json\n', '          manifest: _site/index.json\n'),
    'a manifest inside the site': build('          manifest: ${{ runner.temp }}/site.manifest.json\n', '          manifest: _site/x.json\n'),
    'credentials kept': build('          persist-credentials: false\n', '          persist-credentials: true\n'),
    'another fetch depth': build('          persist-credentials: false\n', '          persist-credentials: false\n          fetch-depth: 2\n'),
    'the site as ./_site': build('          path: _site\n', '          path: ./_site\n'),
    'the root as ./': build('          command: build\n          root: .\n', '          command: build\n          root: ./\n'),
    'out as ./_site': build('          out: _site\n', '          out: ./_site\n'),
    // a name of the table's prototype is no input it lists
    'an input named constructor': build('          out: _site\n', '          out: _site\n          constructor: x\n'),
    'an input named __proto__': build('          out: _site\n', '          out: _site\n          __proto__: x\n'),
    'an input named toString': build('          path: _site\n', '          path: _site\n          toString: x\n'),
    // a key with a capital: GitHub reads the inputs of an action whatever their case (53)
    'ROOT': build('          command: build\n          root: .\n', '          command: build\n          ROOT: site\n'),
    'OUT': build('          out: _site\n', '          OUT: _out\n'),
    'PATH': build('          path: _site\n', '          PATH: _site\n'),
    'REF': build('          ref: ${{ needs.check.outputs.sha }}\n', '          REF: ${{ needs.check.outputs.sha }}\n'),
    'Uses': build('        uses: actions/upload-pages-artifact@', '        Uses: actions/upload-pages-artifact@'),
    'an output with a capital': build('      attempt: ${{ github.run_attempt }}\n', '      Attempt: ${{ github.run_attempt }}\n'),
    // the order of the build: every checkout, then Hugs with a build, then the upload (54)
    'the upload before the build': (() => {
      const at = text.indexOf('      - name: Upload the site\n'); const upload = text.slice(at, text.indexOf('\n\n  deploy:\n', at) + 1);
      return build(upload, '').replace('      # offline: hugs.json', upload + '      # offline: hugs.json');
    })(),
    'no build step': build(/      # offline: hugs\.json[^]*?(?=      - name: Upload the site\n)/, ''),
    'only command check': build('          command: build\n', '          command: check\n'),
    'a checkout after the build': build('      - name: Upload the site\n', '      - name: Check out the catalog\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          repository: acme/catalog\n          path: .catalog\n      - name: Upload the site\n'),
    'a step of Hugs after the upload': build('          path: _site\n', '          path: _site\n      - name: Build again\n        uses: octolab/hugs@' + SHA + ' # v0.2.0\n        with:\n          command: build\n'),
    'a guard in the build': build('          command: check\n', '          command: guard\n'),
    // the inputs of the steps the proof rests on are those of the showcases
    'Hugs of another repository': build('          command: build\n', '          command: build\n          repository: acme/other\n'),
    'an upload with another input': build('          path: _site\n', '          path: _site\n          include-hidden-files: true\n'),
    'a checkout that keeps old files': build('          persist-credentials: false\n', '          persist-credentials: false\n          clean: false\n'),
    'a sparse checkout': build('          persist-credentials: false\n', '          persist-credentials: false\n          sparse-checkout: site\n'),
    'a checkout with submodules': check('          persist-credentials: false\n', '          persist-credentials: false\n          submodules: true\n'),
    'another checkout that keeps old files': build('      - name: Set up Node\n', '      - name: Checkout brew-action\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          repository: octomation/brew-action\n          path: .brew-action\n          clean: false\n      - name: Set up Node\n'),
    // the keys of a followed job are those of the showcases: a working directory moves git rev-parse
    'defaults of the job that fixes the commit': check('    runs-on: ubuntu-24.04\n', '    runs-on: ubuntu-24.04\n    defaults:\n      run:\n        working-directory: site\n'),
    'env of the build': build('    runs-on: ubuntu-24.04\n', '    runs-on: ubuntu-24.04\n    env:\n      GIT_DIR: .other\n'),
    'a matrix of the build': build('    runs-on: ubuntu-24.04\n', '    runs-on: ubuntu-24.04\n    strategy:\n      fail-fast: false\n'),
    'the commit fixed in another folder': check('        id: checkout\n', '        id: checkout\n        working-directory: site\n'),
    // the start of the run is noted before the commit is read, by the job that reads it
    'the start noted after the checkout': (() => {
      const note = '      - name: Note the start of the run\n        id: started\n        run: echo "at=$(date -u +%Y-%m-%dT%H:%M:%SZ)" >>"${GITHUB_OUTPUT}"\n';
      return check(note, '').replace('      - name: Set up Node\n', note + '      - name: Set up Node\n');
    })(),
    'the start of another command': check('date -u +%Y-%m-%dT%H:%M:%SZ', 'date -u -d "-1 hour" +%Y-%m-%dT%H:%M:%SZ'),
    'the start noted on a condition': check('        id: started\n', "        id: started\n        if: github.run_attempt == '1'\n"),
    'the start of the build, not of the job that reads the commit': build('      started: ${{ needs.check.outputs.started }}\n', '      started: ${{ steps.started.outputs.at }}\n').replace('      - name: Checkout the repository\n        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n        with:\n          ref:', '      - name: Note the start of the run\n        id: started\n        run: echo "at=$(date -u +%Y-%m-%dT%H:%M:%SZ)" >>"${GITHUB_OUTPUT}"\n      - name: Checkout the repository\n        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n        with:\n          ref:'),
    'a time of the event for the start': build('      started: ${{ needs.check.outputs.started }}\n', '      started: ${{ github.event.head_commit.timestamp }}\n'),
    // the job that fixes the commit: a ref of its own, a step between, another command
    'check checks out a ref': check('          persist-credentials: false\n', '          persist-credentials: false\n          ref: ${{ inputs.revision }}\n'),
    'a step before the commit is fixed': check('      - name: Fix the commit of this run\n', '      - name: Move\n        run: git checkout HEAD~1\n      - name: Fix the commit of this run\n'),
    'the commit of another command': check('git rev-parse HEAD', 'git rev-parse HEAD~1'),
  };
  for (const [name, mutated] of Object.entries(mutations)) {
    assert.notEqual(mutated, text, `${name}: the mutation applies`);
    assert.deepEqual(status(mutated), ['unproven'], name);
  }
  // a checkout into a folder of its own at the root, as the tap checks out brew-action, leaves the root alone
  assert.deepEqual(status(build('      - name: Set up Node\n', '      - name: Checkout brew-action\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          repository: octomation/brew-action\n          ref: ' + SHA_C + ' # v0.3.0\n          path: .brew-action\n      - name: Set up Node\n')), ['proven']);
  // the token of the guard, as the event gives it, in either spelling
  for (const token of ['${{ github.token }}', '${{ secrets.GITHUB_TOKEN }}']) assert.deepEqual(status(text.replace('          command: guard\n', `          command: guard\n          token: ${token}\n`)), ['proven'], token);
  // the upload may share the condition of the deploy, as the changelog's does
  assert.deepEqual(status(build('      - name: Upload the site\n', "      - name: Upload the site\n        if: github.event_name != 'pull_request'\n")), ['proven']);
  // a literal name is the showcase itself when the survey knows it
  const named = build('      - name: Set up Node\n', '      - name: Again\n        uses: actions/checkout@' + SHA_C + ' # v7.0.1\n        with:\n          repository: Acme/Site\n          path: .source\n      - name: Set up Node\n');
  assert.deepEqual(deploysOf(named).map((deploy) => deploy.status), ['proven']);
  assert.deepEqual(deploysOf(named, 'acme/site').map((deploy) => deploy.status), ['unproven']);
  // the fixtures follow the same rules: the tap fixes its own commit, vanity gives the guard the sha of check
  const fixture = (name) => readFileSync(join(repo, 'hub', 'testdata', 'deploys', name), 'utf8');
  const tap = fixture('homebrew-tap.cd.docs.yml');
  assert.deepEqual(status(tap.replace('        id: checkout\n', '        id: checkout\n        if: false\n').replace('run: echo "sha=$(git rev-parse HEAD)" >> "$GITHUB_OUTPUT"', 'run: echo "sha=x" >> "$GITHUB_OUTPUT"')), ['unproven']);
  const vanity = fixture('vanity.cd.urls.yml');
  const vanityBuild = vanity.indexOf('\n  build:\n');
  assert.deepEqual(status(vanity.slice(0, vanityBuild) + vanity.slice(vanityBuild).replace('ref: ${{ needs.check.outputs.sha }}', 'ref: ${{ inputs.revision || needs.check.outputs.sha }}')), ['unproven']);
});

test('the survey: the deploy job records its deployment in the environment the guard reads', () => {
  const text = STARTER_DEPLOY();
  const deployJob = (from, to) => { const at = text.indexOf('\n  deploy:\n'); return text.slice(0, at) + text.slice(at).replace(from, to); };
  assert.ok(text.slice(text.indexOf('\n  deploy:\n')).includes('    environment:\n      name: github-pages\n'));
  for (const [name, mutated] of Object.entries({
    renamed: deployJob('      name: github-pages\n', '      name: production\n'),
    dynamic: deployJob('      name: github-pages\n', '      name: ${{ inputs.environment }}\n'),
    quoted: deployJob('      name: github-pages\n', "      name: 'github-pages '\n"),
    missing: deployJob('    environment:\n      name: github-pages\n      url: ${{ steps.deployment.outputs.page_url }}\n', ''),
    'scalar form': deployJob('    environment:\n      name: github-pages\n      url: ${{ steps.deployment.outputs.page_url }}\n', '    environment: github-pages\n'),
    'without a name': deployJob('      name: github-pages\n', ''),
    // an environment that records no deployment: the guard reads no history (47)
    'no deployment': deployJob('      name: github-pages\n', '      name: github-pages\n      deployment: false\n'),
    'another key': deployJob('      name: github-pages\n', '      name: github-pages\n      deployment: true\n'),
  })) {
    assert.notEqual(mutated, text, `${name}: the mutation applies`);
    assert.deepEqual(status(mutated), ['unproven'], name);
  }
  assert.deepEqual(status(deployJob('      name: github-pages\n', "      name: 'github-pages'\n")), ['proven'], 'the same name in quotes');
});

test('the survey: a guard pinned to a release of Hugs before the guard is not proven', async () => {
  const run = async (tags) => {
    const { family, from } = surveyed();
    writeFileSync(join(from['example/install'], '.github/workflows/cd.docs.yml'), STARTER_DEPLOY());
    const net = { api: async (at) => (at.startsWith('/repos/octolab/hugs/tags') ? tags : null), raw: async () => null };
    const result = await survey({ family, from, net });
    return { result, deploy: result.showcases.find((entry) => entry.repository === 'example/install').deploys[0] };
  };
  assert.equal((await run([{ name: 'v0.2.0', commit: { sha: SHA } }])).deploy.status, 'proven');
  const old = await run([{ name: 'v0.1.0', commit: { sha: SHA } }, { name: 'v0.2.0', commit: { sha: SHA_C } }]);
  assert.equal(old.deploy.status, 'unproven');
  assert.ok(has(old.result, 'example/install', /octolab\/hugs v0\.1\.0 has no command guard, which came with v0\.2\.0/));
  const unknown = await run([{ name: 'v0.2.0', commit: { sha: SHA_C } }]);
  assert.equal(unknown.deploy.status, 'unproven');
  assert.ok(has(unknown.result, 'example/install', /the commit of no release tag, so the survey cannot tell it has the guard/));
  // with the tags unread the certification stands, and the finding about the tags says the release is unknown
  const unread = await run(null);
  assert.equal(unread.deploy.status, 'proven');
  assert.ok(has(unread.result, 'octolab/hugs', /the tags of octolab\/hugs are unread/));
});

test('the survey: the places the build writes are free in the repository it checks out', async () => {
  const manifest = STARTER_DEPLOY().replace('          manifest: ${{ runner.temp }}/site.manifest.json\n', '          manifest: _site.manifest.json\n');
  assert.deepEqual(status(manifest), ['proven'], 'the text alone');
  const run = async (prepare) => {
    const { family, from } = surveyed();
    const root = from['example/install'];
    writeFileSync(join(root, '.github/workflows/cd.docs.yml'), manifest);
    prepare(root);
    const result = await survey({ family, from, offline: true });
    return { ...result.showcases.find((entry) => entry.repository === 'example/install').deploys[0], result };
  };
  assert.equal((await run(() => {})).status, 'proven', 'nothing stands there');
  // a link at the manifest: the build writes through it into the site (58)
  const linked = await run((root) => symlinkSync('_site/manifest.json', join(root, '_site.manifest.json')));
  assert.equal(linked.status, 'unproven');
  assert.ok(has(linked.result, 'example/install', /\(manifest: a symbolic link stands at _site\.manifest\.json in the repository/));
  // a folder _site the checkout brings, and a file at the manifest
  const folder = await run((root) => { mkdirSync(join(root, '_site')); writeFileSync(join(root, '_site', 'index.json'), '{}'); });
  assert.equal(folder.status, 'unproven');
  assert.ok(has(folder.result, 'example/install', /\(out: a folder stands at _site in the repository/));
  const file = await run((root) => writeFileSync(join(root, '_site.manifest.json'), '{}'));
  assert.equal(file.status, 'unproven');
  assert.ok(has(file.result, 'example/install', /\(manifest: a file stands at _site\.manifest\.json in the repository/));
  // only ENOENT is nothing there: an error of lstat that hides what stands (EIO, EACCES) is never a free place
  for (const code of ['EIO', 'EACCES']) {
    const real = fs.lstatSync;
    fs.lstatSync = (path, ...rest) => { if (basename(String(path)) === '_site') throw Object.assign(new Error(`${code}: lstat '${path}'`), { code }); return real(path, ...rest); };
    syncBuiltinESMExports();
    try {
      const hidden = await run(() => {});
      assert.equal(hidden.status, 'unproven', code);
      assert.ok(has(hidden.result, 'example/install', new RegExp(`\\(out: something the survey cannot read \\(${code}\\) stands at _site in the repository`)), code);
    } finally { fs.lstatSync = real; syncBuiltinESMExports(); }
  }
  // on GitHub the tree tells the same: a link is a blob of mode 120000, a folder a tree
  const tree = (entries) => githubSource({ api: async (at) => (at.includes('/git/trees/') ? { tree: entries } : { default_branch: 'main' }), raw: async () => null }, 'acme/site');
  for (const [entry, what] of [[{ path: '_site.manifest.json', type: 'blob', mode: '120000' }, 'a symbolic link'], [{ path: '_site', type: 'tree', mode: '040000' }, 'a folder'], [{ path: '_site.manifest.json', type: 'blob', mode: '100644' }, 'a file']]) {
    const source = tree([entry]);
    await source.paths();
    assert.equal(await source.stands(entry.path), what);
    assert.equal(await source.stands('other'), null);
  }
});

test('the survey: npx pins need npx as the command, after any spaces before the value', () => {
  const pins = (lines) => pinsOf('.github/workflows/ci.yml', ['jobs:', '  x:', '    steps:', ...lines, ''].join('\n')).map((pin) => [pin.repository, pin.sha]);
  const npx = (sha) => `npx -y github:octomation/install-action#${sha} check --root .`;
  // two spaces after run: still a quoted shell comment (42)
  assert.deepEqual(pins([`      - run:  "# ${npx(SHA_B)}"`]), []);
  assert.deepEqual(pins([`      - run:   '# ${npx(SHA_B)}'`]), []);
  // a command that only names npx
  assert.deepEqual(pins([`      - run: echo "${npx(SHA_B)}"`]), []);
  assert.deepEqual(pins(['      - run: |', `          echo ${npx(SHA_B)}`, `          printf '%s' '${npx(SHA_B)}'`]), []);
  // npx itself, after exec or assignments of the environment
  assert.deepEqual(pins([`      - run:  ${npx(SHA_A)}`]), [['octomation/install-action', SHA_A]]);
  assert.deepEqual(pins([`      - run: GH_TOKEN=x exec ${npx(SHA_A)}`]), [['octomation/install-action', SHA_A]]);
  assert.deepEqual(pins([`      - run: GH_TOKEN=x ${npx(SHA_A)}`]), [['octomation/install-action', SHA_A]]);
  assert.deepEqual(pins([`      - run: exec ${npx(SHA_A)}`]), [['octomation/install-action', SHA_A]]);
  assert.deepEqual(pins([`      - run: exec GH_TOKEN=x ${npx(SHA_A)}`]), [], 'bash runs a command named GH_TOKEN=x');
  assert.deepEqual(pins(['      - run: |', `          GH_TOKEN=x ${npx(SHA_A)}`]), [['octomation/install-action', SHA_A]]);
});

test('the survey: bundles are left aside only in a showcase of skills', async () => {
  const { family, from } = surveyed();
  const path = join(from['example/install'], 'hugs.json');
  writeFileSync(path, `${JSON.stringify({ ...readJson(path), bundles: { crew: { description: 'x', skills: { a: 'pilot:pilot' } } } }, null, 2)}\n`);
  const result = await survey({ family, from, offline: true });
  assert.ok(has(result, 'example/install', /differs from the lock of the family/));
  assert.ok(!has(result, 'example/skills', /differs from the lock/));
});

test('the survey: Hugs is absent only from what it read', async () => {
  const { family, from } = surveyed();
  const dir = join(from['example/install'], '.github', 'workflows');
  for (const file of readdirSync(dir)) writeFileSync(join(dir, file), readFileSync(join(dir, file), 'utf8') + '      - run: printf "\\n"\n');
  const result = await survey({ family, from, offline: true });
  assert.ok(has(result, 'example/install', /the survey cannot tell whether a workflow pins octolab\/hugs: it could not read \.github\/workflows\//));
  assert.ok(!has(result, 'example/install', /no workflow pins octolab\/hugs/));
  assert.ok(has(result, 'example/install', /is unreadable for the survey \(a backslash outside a block scalar\)/));
});

test('the survey: changes a maintainer could make to a showcase, each of them out of the proof', () => {
  const fixture = (name) => readFileSync(join(repo, 'hub', 'testdata', 'deploys', name), 'utf8');
  const changed = (name, from, to) => {
    const text = fixture(name);
    const next = typeof from === 'function' ? from(text) : text.replace(from, to);
    assert.notEqual(next, text, `${name}: the change applies`);
    return next;
  };
  const cases = {
    // the tap: rev-parse run in the folder of brew-action, a checkout that keeps the files of an earlier run
    'tap: defaults of the build': changed('homebrew-tap.cd.docs.yml', '    runs-on: ubuntu-24.04\n    permissions:\n      contents: read\n      pages: read\n', '    runs-on: ubuntu-24.04\n    defaults:\n      run:\n        working-directory: .brew-action\n    permissions:\n      contents: read\n      pages: read\n'),
    'tap: the commit remembered in another folder': changed('homebrew-tap.cd.docs.yml', '        id: checkout\n', '        id: checkout\n        working-directory: .brew-action\n'),
    'tap: a checkout that keeps old files': changed('homebrew-tap.cd.docs.yml', '        with:\n          persist-credentials: false\n      - name: Remember the commit\n', '        with:\n          persist-credentials: false\n          clean: false\n      - name: Remember the commit\n'),
    'tap: the upload before the build': changed('homebrew-tap.cd.docs.yml', (text) => {
      const at = text.indexOf('      - name: Upload the site\n'); const upload = text.slice(at, text.indexOf('\n', text.indexOf('path: _site', at)) + 1);
      return text.replace(upload, '').replace('      - name: Build the site\n', upload + '      - name: Build the site\n');
    }),
    // the changelog: no sha, so the build must check out the commit of the event
    'changelog: a revision to rebuild': changed('changelog.pages.yml', '        with:\n          persist-credentials: false\n\n      - name: Set up Node\n', '        with:\n          ref: ${{ inputs.revision }}\n          persist-credentials: false\n\n      - name: Set up Node\n'),
    'changelog: an upload whatever happens': changed('changelog.pages.yml', "        if: github.event_name != 'pull_request'\n        uses: actions/upload-pages-artifact", '        if: always()\n        uses: actions/upload-pages-artifact'),
    'changelog: the start noted after the checkout': changed('changelog.pages.yml', (text) => {
      const note = '      - name: Note the start of the run\n        id: started\n        run: echo "at=$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "${GITHUB_OUTPUT}"\n\n';
      return text.replace(note, '').replace('      - name: Set up Node\n', note + '      - name: Set up Node\n');
    }),
    'changelog: a preview artifact': changed('changelog.pages.yml', '\n  deploy:\n', '\n  preview:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/upload-artifact@' + SHA_C + ' # v7.0.0\n        with:\n          name: github-pages-preview\n          path: docs\n\n  deploy:\n'),
    // install and skills: a sparse checkout, a build that only checks, a guard that may fail
    'install: a sparse checkout of the build': changed('install.cd.scripts.yml', (text) => { const at = text.indexOf('\n  build:\n'); return text.slice(0, at) + text.slice(at).replace('          persist-credentials: false\n', '          persist-credentials: false\n          sparse-checkout: catalog\n'); }),
    'install: the build only checks': changed('install.cd.scripts.yml', '          command: build\n', '          command: check\n'),
    'install: a guard that may fail': changed('install.cd.scripts.yml', '          command: guard\n', '          command: guard\n        continue-on-error: true\n'),
    'skills: the start noted after the checkout': changed('skills.cd.docs.yml', (text) => {
      const note = '      - name: Note the start of the run\n        id: started\n        run: echo "at=$(date -u +%Y-%m-%dT%H:%M:%SZ)" >>"${GITHUB_OUTPUT}"\n';
      const at = text.indexOf('\n  build:\n');
      return text.slice(0, at).replace(note, '').replace(/( {6}- name: Set up Node)/, note + '$1') + text.slice(at);
    }),
    'skills: a deploy after a cancelled run': changed('skills.cd.docs.yml', "    if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'\n    runs-on", '    if: ${{ !cancelled() }}\n    runs-on'),
    // vanity: a root in capitals, a matrix of the build, the deploy no longer needs check
    'vanity: a root in capitals': changed('vanity.cd.urls.yml', '          command: build\n          root: .\n', '          command: build\n          ROOT: catalog\n'),
    'vanity: a matrix of the build': changed('vanity.cd.urls.yml', (text) => { const at = text.indexOf('\n  build:\n'); return text.slice(0, at) + text.slice(at).replace(/(\n    runs-on: [^\n]*\n)/, '$1    strategy:\n      fail-fast: false\n'); }),
    'vanity: the deploy no longer needs check': changed('vanity.cd.urls.yml', (text) => { const at = text.indexOf('\n  deploy:\n'); return text.slice(0, at) + text.slice(at).replace(/needs: \[ check, build \]|needs: \[check, build\]/, 'needs: [ build ]'); }),
  };
  for (const [name, text] of Object.entries(cases)) assert.notDeepEqual(status(text), ['proven'], name);
  // two jobs whose ids differ in case are one name in an expression
  const starter = STARTER_DEPLOY();
  assert.notDeepEqual(status(starter.replace('\n  deploy:\n', '\n  Build:\n    runs-on: ubuntu-24.04\n    steps:\n      - run: echo\n\n  deploy:\n')), ['proven']);
});

test('the survey: a step of Hugs that checks the bundles keeps the proof, and leaves it in the job that builds', () => {
  const skills = readFileSync(join(repo, 'hub', 'testdata', 'deploys', 'skills.cd.docs.yml'), 'utf8');
  const vetStep = '          command: vet\n          mode: transition\n';
  assert.ok(skills.includes(vetStep));
  assert.deepEqual(status(skills), ['proven']);
  const step = (mode) => `${vetStep}      - name: Check the bundles\n        uses: octolab/hugs@8b2f49e5819c21d09d7facca72006fb3dbee5464 # v0.2.2\n        with:\n          command: bundle\n          mode: ${mode}\n`;
  assert.deepEqual(status(skills.replace(vetStep, step('check'))), ['proven']);
  assert.deepEqual(status(skills.replace(vetStep, step('publish'))), ['unproven']);
  // in the job that builds the artifact, Hugs only checks and builds
  const build = '          command: check\n          root: .\n';
  assert.ok(skills.includes(build));
  assert.deepEqual(status(skills.replace(build, '          command: bundle\n          root: .\n')), ['unproven']);
});

test('the survey: a value is read apart from the comment after it, a mapping on one line from its braces alone', () => {
  // the comment after a value: at a # after a space, outside quotes
  assert.deepEqual(valueOf('docs # after migration: _site'), { value: 'docs', comment: '# after migration: _site' });
  assert.deepEqual(valueOf("'a # b' # c"), { value: "'a # b'", comment: '# c' });
  assert.deepEqual(valueOf('a#b'), { value: 'a#b', comment: '' });
  assert.equal(valueOf("'a' b"), null);
  // a mapping on one line: its inputs once each, plain or in single quotes, and only a comment after the }
  assert.deepEqual([...inputsOf("{ name: 'a # b', path: _site } # { path: docs }")], [['name', 'a # b'], ['path', '_site']]);
  for (const refused of ['{ path: docs, path: _site }', '{ path: a#b }', '{ path: a # b }', '{ path: _site } path: docs', '{ path: _site }# c', '{ path: {a} }', '{ path: _site', '{ "path": _site }', "{ path: 'a }"]) assert.equal(inputsOf(refused), null, refused);
  // the tap uploads docs, whatever its comment says (52)
  const tap = readFileSync(join(repo, 'hub', 'testdata', 'deploys', 'homebrew-tap.cd.docs.yml'), 'utf8');
  const upload = "with: { name: 'github-pages-${{ github.run_attempt }}', path: _site }";
  assert.ok(tap.includes(upload));
  assert.deepEqual(status(tap), ['proven']);
  assert.deepEqual(status(tap.replace(upload, "with: { name: 'github-pages-${{ github.run_attempt }}', path: docs } # after migration: { path: _site }")), ['unproven']);
  assert.deepEqual(status(tap.replace(upload, "with: { name: 'github-pages-${{ github.run_attempt }}', path: docs }")), ['unproven']);
  assert.deepEqual(status(tap.replace(upload, "with: { name: 'github-pages-${{ github.run_attempt }}', path: docs, path: _site }")), ['unproven']);
  assert.deepEqual(status(tap.replace(upload, "with: { name: 'github-pages-${{ github.run_attempt }}', path: _site } # was docs")), ['proven']);
  // in a block with:, the value is what the line holds before its comment
  const text = STARTER_DEPLOY();
  assert.deepEqual(status(text.replace('          path: _site\n', '          path: docs # _site\n')), ['unproven']);
  assert.deepEqual(status(text.replace('          path: _site\n', '          path: _site # not docs\n')), ['proven']);
  assert.deepEqual(status(text.replace('          command: build\n          root: .\n', '          command: build\n          root: site # .\n')), ['unproven']);
  assert.deepEqual(status(text.replace('          command: build\n          root: .\n', "          command: build\n          root: '.' # site\n")), ['proven']);
  // the pins: a comment pins nothing, and names the version of the value before it
  const pins = (yaml) => pinsOf('.github/workflows/x.yml', yaml).map(({ repository, ref, tag }) => [repository, ref, tag]);
  assert.deepEqual(pins(`      - uses: acme/a@${SHA_A} # v1.2.3\n`), [['acme/a', SHA_A, 'v1.2.3']]);
  assert.deepEqual(pins(`      - uses: acme/a@${SHA_A} # acme/b@${SHA_B} # v9.9.9\n`), [['acme/a', SHA_A, null]]);
  assert.deepEqual(pins('      - run: echo hi # npx github:acme/b#v1.0.0\n'), []);
  assert.deepEqual(pins("      - run: 'npx github:acme/b#v1.0.0' # v1.0.0\n"), [['acme/b', 'v1.0.0', 'v1.0.0']]);
  assert.deepEqual(pins(`        with:\n          repository: acme/c # acme/d\n          ref: ${SHA_C} # v2.0.0\n`), [['acme/c', SHA_C, 'v2.0.0']]);
});

test('the survey: a guard it cannot prove is a finding of its own, not a missing guard', async () => {
  const { family, from } = surveyed();
  const text = STARTER_DEPLOY();
  const guard = GUARD_STEP(text);
  writeFileSync(join(from['example/install'], '.github/workflows/cd.docs.yml'), text.replace(guard, guard.replace('        with:\n', "        if: github.run_attempt == '1'\n        with:\n")));
  const result = await survey({ family, from, offline: true });
  assert.ok(has(result, 'example/install', /cd\.docs\.yml:\d+ deploys to Pages, and the guard is not proven: \.github\/workflows\/cd\.docs\.yml:\d+ is outside the shape the survey certifies/));
  assert.ok(!has(result, 'example/install', /without the guard of Hugs/));
  assert.deepEqual(result.showcases.find((entry) => entry.repository === 'example/install').deploys.map((deploy) => deploy.status), ['unproven']);
});

// The links of a release of Hugs: the changelog tells the skills showcase where the note of the release is. skills-action
// drops its own showcase from the links it is given, so the link of the changelog is the neighbour the card keeps.
test('the release: the links of cd.hub.yml carry the changelog of Hugs to the card of its skill', async (t) => {
  const hub = readFileSync(join(repo, '.github', 'workflows', 'cd.hub.yml'), 'utf8');
  const changelog = hub.indexOf('      - name: Link changelog\n');
  const skills = hub.indexOf('      - name: Link skills\n');
  assert.ok(changelog > hub.indexOf('# hub:links begin') && changelog < skills && skills < hub.indexOf('# hub:links end'), 'Link changelog, then Link skills, in the links region');
  const step = hub.slice(changelog, skills);
  assert.match(step, /uses: octomation\/changelog-action@[0-9a-f]{40} # v[0-9]+\.[0-9]+\.[0-9]+\n/);
  assert.match(step, /command: link\n/);
  assert.match(step, /catalog-repository: octolab\/changelog\n/);
  assert.match(step, /link-file: \.hub-links\/changelog\.json\n/);
  // the address of the notes is the one the release announces, and the one the site of Hugs serves its notes at
  const notes = step.match(/notes-url: (\S+)\n/)?.[1];
  assert.equal(notes, `https://hugs.octolab.net/${NOTES_PATH}{tag}/`);
  for (const [line] of readFileSync(join(repo, '.github', 'workflows', 'cd.yml'), 'utf8').matchAll(/notes-url: \S+/g)) assert.equal(line, `notes-url: ${notes}`);
  // the merge keeps every link file: the changelog's beside the skills'
  if (spawnSync('jq', ['--version']).status !== 0) return t.skip('no jq');
  const merge = hub.slice(hub.indexOf('      - name: Merge the links\n'));
  const script = merge.slice(merge.indexOf('        run: |\n') + 15).split('\n').filter((line, i, all) => all.slice(0, i + 1).every((l) => l.startsWith('          '))).map((line) => line.slice(10)).join('\n');
  const dir = fresh();
  mkdirSync(join(dir, '.hub-links'));
  // the links as the two actions write them, #ChangelogRef and #SkillsRef of the contract
  const changelogLink = { type: 'changelog', showcase: 'octolab/changelog', name: 'hugs', tag: 'v0.2.1', notes: 'https://hugs.octolab.net/changelog/v0.2.1/', slogan: 'An agent skill for the whole domain' };
  const skillsLink = { type: 'skills', showcase: 'octolab/skills', name: 'hugs-it', tag: 'v0.2.1', skills: ['hugs-it'] };
  writeFileSync(join(dir, '.hub-links', 'changelog.json'), JSON.stringify(changelogLink));
  writeFileSync(join(dir, '.hub-links', 'skills.json'), JSON.stringify(skillsLink));
  const output = join(dir, 'output');
  writeFileSync(output, '');
  const run = spawnSync('bash', ['-e', '-c', script], { cwd: dir, env: { ...process.env, GITHUB_OUTPUT: output }, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const merged = readFileSync(output, 'utf8').replace(/^links=/, '').trim();
  const links = JSON.parse(merged);
  assert.deepEqual(links, [changelogLink, skillsLink]);
  // the merged links pass #Neighbors, and so do the ones the card keeps: skills-action drops its own showcase
  const file = join(dir, 'links.json');
  writeFileSync(file, merged);
  const kept = join(dir, 'kept.json');
  writeFileSync(kept, JSON.stringify(links.filter((link) => link.showcase !== 'octolab/skills')));
  const cue = await ensureCue();
  const schema = readdirSync(join(repo, 'schema')).filter((name) => name.endsWith('.cue')).map((name) => join(repo, 'schema', name));
  for (const path of [file, kept]) assert.deepEqual(cueVet(cue, ['-c', '-d', '#Neighbors', ...schema, path]), [], path);
  const neighbour = JSON.parse(readFileSync(kept, 'utf8'));
  assert.equal(neighbour.length, 1);
  assert.equal(neighbour[0].notes, 'https://hugs.octolab.net/changelog/v0.2.1/');
  assert.equal(neighbour[0].slogan, 'An agent skill for the whole domain');
  // the job links gives the merge as its output, and Publish skills takes that output
  assert.match(hub, /^ {6}links: \$\{\{ steps\.merge\.outputs\.links \}\}$/m);
  assert.match(merge, /^ {8}id: merge$/m);
  const publish = hub.slice(hub.indexOf('      - name: Publish skills\n'));
  const end = publish.search(/\n {6}- |\n {2}[a-z]/);
  assert.match(end > 0 ? publish.slice(0, end) : publish, /^ {10}links: \$\{\{ needs\.links\.outputs\.links \}\}$/m);
  assert.match(hub, /^ {4}needs: \[ tag, links \]$/m);
});

test('the survey: a file it cannot read is one finding, and nothing in it is certified or pinned', async () => {
  const { family, from } = surveyed();
  writeFileSync(join(from['example/install'], '.github/workflows/cd.docs.yml'), STARTER_DEPLOY() + '\r        if: always()\n');
  const result = await survey({ family, from, offline: true });
  const shown = result.showcases.find((entry) => entry.repository === 'example/install');
  assert.deepEqual(shown.deploys.map((deploy) => deploy.status), ['unreadable']);
  assert.ok(!shown.pins.some((pin) => pin.file === '.github/workflows/cd.docs.yml'));
  const about = result.findings.filter((finding) => finding.showcase === 'example/install' && finding.text.includes('cd.docs.yml'));
  assert.equal(about.length, 1);
  assert.match(about[0].text, /^\.github\/workflows\/cd\.docs\.yml:\d+ is unreadable for the survey \(a carriage return without a line feed\)/);
});
