// Takes the copy of the public records the site is built from, into records/.
//
//   GH_TOKEN=<token> node hub/take.mjs            every catalog from its public repository
//   node hub/take.mjs --from install=<folder>     a catalog from a folder that holds it, such as a checkout
//   node hub/take.mjs --keep-facts                leave records/repositories.json as it is and ask GitHub nothing
//
// The copy holds what the build reads and nothing more: the records with the files they name, the history of
// versions and, for Go, the entries of the modules. Pictures stay in the catalogs. Nothing in records/ is
// written by hand: a release reaches the site when the copy is taken again.

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HUBS, HUB_ORDER, known } from './shell.mjs';
import { PATTERNS } from './guard.mjs';

const here = dirname(fileURLToPath(import.meta.url));

// What a catalog keeps for its readers: the folder in its repository, and the folder of the copy.
export const FOLDERS = {
  install: [['catalog', 'catalog'], ['history', 'history']],
  brew: [['catalog', 'catalog'], ['history', 'history']],
  go: [['cards', 'cards'], ['modules', 'modules'], ['history', 'history']],
  skills: [['catalog', 'catalog'], ['history', 'history']],
  changelog: [['changelog', '']],
};
const PICTURE = /\.(png|jpe?g|gif|webp|avif)$/i;

const walk = (dir) => (existsSync(dir) ? readdirSync(dir).sort().flatMap((name) => { const path = join(dir, name); return statSync(path).isDirectory() ? walk(path) : [path]; }) : []);
const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const commitOf = (folder) => { try { return git(['rev-parse', 'HEAD'], folder); } catch { return null; } };
// A folder that is not a checkout of the catalog, or one with changes of its own, is not a commit of the catalog.
const cleanCommit = (folder) => { try { return git(['rev-parse', '--show-toplevel'], folder) === resolve(folder) && git(['status', '--porcelain'], folder) === '' ? commitOf(folder) : null; } catch { return null; } };

// One catalog into the copy. Returns how many records it holds and the commit they were read at.
export function takeCatalog(hub, source, into) {
  const target = join(into, hub);
  rmSync(target, { recursive: true, force: true });
  let records = 0;
  for (const [from, to] of FOLDERS[hub]) {
    const base = join(source, from);
    for (const file of walk(base)) {
      if (PICTURE.test(file)) continue;
      const path = join(target, to, file.slice(base.length + 1));
      mkdirSync(dirname(path), { recursive: true });
      cpSync(file, path);
      if (from === FOLDERS[hub][0][0] && file.endsWith('/index.json')) records += 1;
    }
  }
  return records;
}

// What the public repositories say about themselves, in one question to GitHub and one more per repository.
export async function readFacts(repositories, token, ask = fetch) {
  const headers = { authorization: `bearer ${token}`, 'user-agent': 'hugs-take', accept: 'application/vnd.github+json' };
  const fields = 'isPrivate isArchived hasIssuesEnabled hasDiscussionsEnabled isSecurityPolicyEnabled fundingLinks { url }';
  const query = `query {${repositories.map((repository, index) => { const [owner, name] = repository.split('/'); return ` r${index}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ${fields} }`; }).join('')} }`;
  const answer = await ask('https://api.github.com/graphql', { method: 'POST', headers, body: JSON.stringify({ query }) });
  if (!answer.ok) throw new Error(`GitHub did not answer about the repositories: ${answer.status}`);
  const { data } = await answer.json();
  const out = {};
  for (const [index, repository] of repositories.entries()) {
    const said = data?.[`r${index}`];
    // a repository the token cannot see, or a private one, says nothing in public: no door opens on it
    if (!said || said.isPrivate) continue;
    const reports = await ask(`https://api.github.com/repos/${repository}/private-vulnerability-reporting`, { headers });
    out[repository] = {
      issues: said.hasIssuesEnabled, discussions: said.hasDiscussionsEnabled, archived: said.isArchived,
      funding: said.fundingLinks.length > 0, security_policy: said.isSecurityPolicyEnabled,
      private_reports: reports.ok ? (await reports.json()).enabled === true : false,
    };
  }
  return out;
}

const repositoriesOf = (into) => [...new Set(HUB_ORDER.flatMap((hub) => walk(join(into, hub, FOLDERS[hub][0][1])).filter((file) => file.endsWith('/index.json')).map((file) => JSON.parse(readFileSync(file, 'utf8')).repository)))]
  .filter((repository) => typeof repository === 'string' && PATTERNS.repository.test(repository)).sort();

export async function take({ into = join(here, 'records'), from = {}, facts = true, token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN, today = new Date().toISOString().slice(0, 10), log = () => {} } = {}) {
  if (facts && !token) throw new Error('the facts of the repositories are read from the GitHub API: set GH_TOKEN, or pass --keep-facts');
  const work = mkdtempSync(join(tmpdir(), 'hugs-take-'));
  const catalogs = {};
  try {
    for (const hub of [...HUB_ORDER, 'changelog']) {
      let source = from[hub]; let commit = null;
      if (source) commit = cleanCommit(source);
      else {
        source = join(work, hub);
        git(['clone', '--quiet', '--depth', '1', `https://github.com/${HUBS[hub].repository}.git`, source]);
        commit = commitOf(source);
      }
      const records = takeCatalog(hub, source, into);
      catalogs[hub] = { repository: HUBS[hub].repository, commit, records };
      log(`${hub}: ${records} records of ${HUBS[hub].repository}${commit ? ` at ${commit.slice(0, 7)}` : ', from a folder that is not a commit of it'}`);
    }
  } finally { rmSync(work, { recursive: true, force: true }); }
  writeFileSync(join(into, 'snapshot.json'), `${JSON.stringify({
    note: 'A copy of the public records of the catalogs, taken by hub/take.mjs. The build reads this copy and nothing else: a release reaches the site when the copy is taken again.',
    taken_at: today, catalogs,
  }, null, 2)}\n`);
  if (facts) {
    const repositories = repositoriesOf(into);
    writeFileSync(join(into, 'repositories.json'), `${JSON.stringify({
      note: 'What the public repositories say about themselves, read from the GitHub API by hub/take.mjs.',
      read_at: today, repositories: await readFacts(repositories, token),
    }, null, 2)}\n`);
    log(`repositories: ${repositories.length}`);
  }
  return catalogs;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2); const from = {};
  known(args, { '--from': 1, '--keep-facts': 0 }, '--from <catalog>=<folder>, --keep-facts');
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] !== '--from') continue;
    const [hub, ...folder] = String(args[index + 1] || '').split('=');
    if (!FOLDERS[hub] || !folder.join('=')) throw new Error(`--from takes <catalog>=<folder>, and the catalog is one of ${Object.keys(FOLDERS).join(', ')}`);
    from[hub] = resolve(folder.join('='));
  }
  await take({ from, facts: !args.includes('--keep-facts'), log: (line) => console.log(line) });
}
