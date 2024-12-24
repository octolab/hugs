// Reads what the public repositories of the products say about themselves, into family.facts.json next to family.json.
//
//   GH_TOKEN=<token> node hub/take.mjs [--family <family.json>] --from <owner/repo>=<folder> ...
//
// The repositories are those of the cards and the announcements of the showcases named with --from, each checked as
// the build checks it. The site shows a door of a product only when a fact read here stands behind it. The records
// themselves are not copied: a site is built from the folders of its showcases.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, CheckError, REPOSITORY, vetter } from './showcase.mjs';
import { known } from './shell.mjs';
import { FACTS, FAMILY } from './family.mjs';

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

// The repositories of the products of showcases, as their checked records name them.
export async function repositoriesOf(from) {
  const vet = await vetter();
  const found = new Set();
  for (const [repository, folder] of Object.entries(from)) {
    const show = await check(folder, repository, { vet });
    for (const card of show.cards) found.add(card.record.repository);
    for (const { record } of show.announcements) found.add(record.repository);
  }
  return [...found].sort();
}

export async function take({ from, family = FAMILY, out = join(dirname(resolve(family)), FACTS), token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN, today = new Date().toISOString().slice(0, 10), ask = fetch, log = () => {} } = {}) {
  if (!Object.keys(from || {}).length) throw new CheckError('name the showcases to read with --from <owner/repo>=<folder>');
  if (!token) throw new CheckError('the facts of the repositories are read from the GitHub API: set GH_TOKEN');
  const repositories = await repositoriesOf(from);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify({
    note: 'What the public repositories say about themselves, read from the GitHub API by hub/take.mjs.',
    read_at: today, repositories: await readFacts(repositories, token, ask),
  }, null, 2)}\n`);
  log(`repositories: ${repositories.length}`);
  return repositories;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2); const from = {}; let family = FAMILY;
  known(args, { '--from': 1, '--family': 1 }, '--family <family.json>, --from <owner/repo>=<folder>');
  for (let index = 0; index < args.length; index += 2) {
    if (args[index] === '--family') { family = resolve(args[index + 1]); continue; }
    const pair = args[index + 1]; const at = pair.indexOf('=');
    if (at < 0 || !REPOSITORY.test(pair.slice(0, at)) || !pair.slice(at + 1)) throw new Error(`--from ${pair}: not <owner/repo>=<folder>`);
    from[pair.slice(0, at)] = resolve(pair.slice(at + 1));
  }
  await take({ from, family, log: (line) => console.log(line) });
}
