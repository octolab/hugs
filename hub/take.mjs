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
import { compare } from './version.mjs';
import { known } from './shell.mjs';
import { FACTS, FAMILY } from './family.mjs';

const normalizeTarget = (entry) => (typeof entry === 'string' ? { id: null, repository: entry } : { id: entry.id ?? null, repository: entry.repository });

const positiveId = (value) => {
  if (value == null) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

const GRAPHQL_FIELDS = 'databaseId nameWithOwner isPrivate isArchived hasIssuesEnabled hasDiscussionsEnabled isSecurityPolicyEnabled fundingLinks { url }';

async function queryGraph(repositories, headers, ask) {
  if (!repositories.length) return {};
  const query = `query {${repositories.map((repository, index) => {
    const [owner, name] = repository.split('/');
    return ` r${index}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ${GRAPHQL_FIELDS} }`;
  }).join('')} }`;
  const answer = await ask('https://api.github.com/graphql', { method: 'POST', headers, body: JSON.stringify({ query }) });
  if (!answer.ok) throw new Error(`GitHub did not answer about the repositories: ${answer.status}`);
  const { data } = await answer.json();
  return data || {};
}

async function lookupCanonicalById(id, headers, ask) {
  const answer = await ask(`https://api.github.com/repositories/${id}`, { headers });
  if (!answer.ok) return null;
  const meta = await answer.json();
  if (!meta || typeof meta !== 'object') return null;
  if (positiveId(meta.id) !== id) return null;
  if (meta.private === true || (meta.visibility && meta.visibility !== 'public')) return null;
  if (typeof meta.full_name !== 'string' || !REPOSITORY.test(meta.full_name)) return null;
  return meta.full_name;
}

// What the public repositories say about themselves, in one question to GitHub and one more per repository.
// targets: array of "owner/repo" strings or { id, repository } objects. When id is known and the slug lookup misses
// or reports a different databaseId (e.g. a transferred repository or a reused old slug), we fall back to the
// numeric REST lookup (GET /repositories/<id>) and re-verify databaseId via GraphQL before attributing any facts.
export async function readFactEntries(targets, token, ask = fetch) {
  const list = targets.map(normalizeTarget);
  if (!list.length) return { repositories: {}, by_id: {} };
  const headers = { authorization: `bearer ${token}`, 'user-agent': 'hugs-take', accept: 'application/vnd.github+json' };
  const data = await queryGraph(list.map(({ repository }) => repository), headers, ask);
  const resolved = [];
  const fallback = [];
  const mismatches = {};
  for (const [index, { id, repository }] of list.entries()) {
    const expectedId = positiveId(id);
    if (id != null && expectedId == null) continue;
    const said = data?.[`r${index}`];
    if (expectedId != null) {
      if (said && positiveId(said.databaseId) === expectedId) {
        // verified exact repository; if private, it says nothing in public
        if (!said.isPrivate) resolved.push({ id: expectedId, repository, said });
        continue;
      }
      const foreign = Boolean(said && positiveId(said.databaseId) !== expectedId);
      // old slug is missing, unverified, or reused by a foreign repository: recover canonical slug by numeric ID
      const canonical = await lookupCanonicalById(expectedId, headers, ask);
      if (canonical) fallback.push({ id: expectedId, repository: canonical, original: foreign ? repository : null });
      else if (foreign) mismatches[String(expectedId)] = repository;
      continue;
    }
    // a repository the token cannot see, or a private one, says nothing in public: no door opens on it
    if (!said || said.isPrivate) continue;
    resolved.push({ id: positiveId(said.databaseId), repository, said });
  }
  if (fallback.length) {
    const rechecked = await queryGraph(fallback.map(({ repository }) => repository), headers, ask);
    for (const [index, { id, repository, original }] of fallback.entries()) {
      const said = rechecked?.[`r${index}`];
      // verify databaseId again so a concurrent transfer or slug reuse cannot attribute foreign facts
      if (!said || said.isPrivate || positiveId(said.databaseId) !== id) {
        if (original) mismatches[String(id)] = original;
        continue;
      }
      resolved.push({ id, repository, said });
    }
  }
  const repositories = {};
  const by_id = {};
  for (const { id, repository, said } of resolved) {
    const canonical = said.nameWithOwner || repository;
    const reports = await ask(`https://api.github.com/repos/${canonical}/private-vulnerability-reporting`, { headers });
    const facts = {
      issues: said.hasIssuesEnabled, discussions: said.hasDiscussionsEnabled, archived: said.isArchived,
      funding: said.fundingLinks.length > 0, security_policy: said.isSecurityPolicyEnabled,
      private_reports: reports.ok ? (await reports.json()).enabled === true : false,
    };
    repositories[canonical] = facts;
    const resolvedId = positiveId(said.databaseId) ?? id;
    if (resolvedId != null) by_id[String(resolvedId)] = { repository: canonical, ...facts };
  }
  return { repositories, by_id, ...(Object.keys(mismatches).length ? { mismatches } : {}) };
}

export async function readFacts(repositories, token, ask = fetch) {
  return (await readFactEntries(repositories, token, ask)).repositories;
}

const newerTarget = (candidate, current) => {
  if (!current) return true;
  if (candidate.rank !== current.rank) return candidate.rank > current.rank;
  const ver = compare(candidate.tag, current.tag);
  if (ver !== 0) return ver > 0;
  const time = String(candidate.published_at || '').localeCompare(String(current.published_at || ''));
  if (time !== 0) return time > 0;
  return candidate.repository < current.repository;
};

// The distinct repositories of the products of showcases, deduplicated by repository_id so an old slug in a frozen
// announcement does not shadow a newer card or announcement of the same repository.
export async function targetsOf(from) {
  const vet = await vetter();
  const byId = new Map();
  const consider = (candidate) => {
    const key = candidate.id != null ? `id:${candidate.id}` : `repo:${candidate.repository}`;
    if (newerTarget(candidate, byId.get(key))) byId.set(key, candidate);
  };
  for (const [repository, folder] of Object.entries(from)) {
    const show = await check(folder, repository, { vet });
    for (const card of show.cards) consider({ id: card.record.repository_id, repository: card.record.repository, rank: 2, tag: card.record.tag, published_at: card.record.published_at });
    for (const { record } of show.announcements) consider({ id: record.repository_id, repository: record.repository, rank: 1, tag: record.tag, published_at: record.published_at });
  }
  return [...byId.values()].map(({ id, repository }) => ({ id, repository })).sort((a, b) => a.repository.localeCompare(b.repository));
}

// The repositories of the products of showcases, as their checked records name them.
export async function repositoriesOf(from) {
  return (await targetsOf(from)).map(({ repository }) => repository);
}

export async function take({ from, family = FAMILY, out = join(dirname(resolve(family)), FACTS), token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN, today = new Date().toISOString().slice(0, 10), ask = fetch, log = () => {} } = {}) {
  if (!Object.keys(from || {}).length) throw new CheckError('name the showcases to read with --from <owner/repo>=<folder>');
  if (!token) throw new CheckError('the facts of the repositories are read from the GitHub API: set GH_TOKEN');
  const targets = await targetsOf(from);
  const { repositories, by_id, mismatches } = await readFactEntries(targets, token, ask);
  mkdirSync(dirname(out), { recursive: true });
  const payload = {
    note: 'What the public repositories say about themselves, read from the GitHub API by hub/take.mjs.',
    read_at: today,
    repositories,
    ...(Object.keys(by_id).length ? { by_id } : {}),
    ...(mismatches ? { mismatches } : {}),
  };
  writeFileSync(out, `${JSON.stringify(payload, null, 2)}\n`);
  log(`repositories: ${targets.length}`);
  return targets.map(({ repository }) => repository);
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
