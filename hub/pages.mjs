// A note release works from the previous Pages deployment. No showcase checkout or new product facts.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { manifestOf } from './build.mjs';
import { verify } from './check.mjs';
import { readNotes, buildNotes } from './notes.mjs';
import { compare } from './version.mjs';

const read = (name) => readFileSync(name, 'utf8');
const json = (name) => JSON.parse(read(name));
const save = (name, data) => writeFileSync(name, `${JSON.stringify(data, null, 2)}\n`);
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const requireThat = (ok, why) => { if (!ok) throw new Error(why); };
const files = (dir) => readdirSync(dir, { recursive: true }).filter((name) => statSync(join(dir, name)).isFile());
const sums = (dir, site) => JSON.parse(manifestOf(dir, site, files(dir)));
const stable = /^v\d+\.\d+\.\d+$/;
const gitSha = /^[0-9a-f]{40}$/;
const env = process.env;
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 16 << 20 }).trim();
const api = (path) => JSON.parse(gh('api', `repos/${env.GITHUB_REPOSITORY}/${path}`));

export function validateBase(state, dir, render, site, commit, repositories) {
  requireThat(state.format === 1 && state.commit === commit && gitSha.test(commit) && state.render === sha(render), 'wrong snapshot, render data or SHA');
  requireThat(repositories.every((repo) => gitSha.test(state.inputs[repo])), 'missing showcase revision');
  requireThat(JSON.stringify(state.files) === JSON.stringify(sums(dir, site)), 'snapshot files differ from manifest');
}

export function updateNotes(dir, render, source, tag) {
  const { site, foot } = render;
  const old = sums(dir, site);
  const index = json(join(dir, 'index.json'));
  requireThat(stable.test(index.changelog?.latest), 'no published notes in snapshot: bootstrap with a full deployment');
  const previous = index.changelog.latest;
  const stream = json(join(dir, 'changelog/index.json'));
  const next = readNotes(source);
  const latest = next.notes[0]?.tag;
  requireThat(stable.test(tag) && next.notes.some((n) => n.tag === tag && n.published_at), 'missing published tag');
  requireThat(compare(latest, previous) >= 0 && stream.items.every((n) => next.notes.some((m) => m.tag === n.tag && m.published_at === n.published_at)), 'refusing to roll back release history');
  const built = buildNotes(next, { ...render, footLinks: (prefix) => foot[prefix] });
  const write = (file, body) => {
    const path = join(dir, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body);
  };
  for (const [file, body] of built.files) {
    requireThat(/^changelog\/(?:v\d+\.\d+\.\d+\/)?index\.(html|md|json)$/.test(file), 'unexpected note file');
    if (!file.endsWith('.json')) write(file, body);
    else {
      const doc = JSON.parse(body);
      save(join(dir, file), { $schema: `${site}/schema/${doc.document}.v1.json`, ...doc });
    }
  }
  index.changelog.latest = latest;
  save(join(dir, 'index.json'), index);
  for (const file of ['index.md', 'llms.txt']) {
    const text = read(join(dir, file));
    const line = text.split('\n').find((s) => s.startsWith('- [The changelog of Hugs](changelog/index.md)'));
    requireThat(line?.endsWith(`the latest is ${previous}`), 'unknown note pointer');
    write(file, text.replace(line, line.slice(0, -previous.length) + latest));
  }
  const map = read(join(dir, 'sitemap.xml'));
  const added = next.notes.filter((n) => !stream.items.some((m) => m.tag === n.tag));
  write('sitemap.xml', map.replace('</urlset>', added.map((n) => `  <url><loc>${site}/changelog/${n.tag}/</loc></url>\n`).join('') + '</urlset>'));
  const after = sums(dir, site);
  for (const url of new Set([...Object.keys(old), ...Object.keys(after)])) {
    if (old[url] === after[url]) continue;
    const file = url.slice(site.length + 1);
    requireThat(['index.json', 'index.md', 'llms.txt', 'sitemap.xml'].includes(file) || built.files.has(file), `unexpected change to ${file}`);
  }
  const written = files(dir);
  const texts = new Map(written.filter((p) => /\.(html|md|json|txt|xml)$/.test(p)).map((p) => [p, read(join(dir, p))]));
  const errors = verify(texts, written);
  requireThat(!errors.length, errors.join('\n'));
  return after;
}

export async function publicNote(site, repo, tag, published, get = fetch) {
  const url = `${site}/changelog/${tag}/`;
  const options = { redirect: 'error', signal: AbortSignal.timeout(12000) };
  const [html, twin] = await Promise.all([get(url, options), get(`${url}index.json`, options)]);
  if (html.status !== 200 || twin.status !== 200) return false;
  const record = await twin.json();
  const release = `https://github.com/${repo}/releases/tag/${tag}`;
  const text = await html.text();
  return text.includes(`rel="canonical" href="${url}"`) && text.includes(`href="${release}"`)
    && record.document === 'release-note' && record.tag === tag && record.url === url && record.release === release && !!published && record.published_at === published;
}

async function live(skip) {
  for (const deploy of api('deployments?environment=github-pages&per_page=50')) {
    if (String(deploy.id) === skip) continue;
    const [status] = api(`deployments/${deploy.id}/statuses?per_page=1`);
    if (status?.state === 'success') return deploy;
    requireThat(['failure', 'error', 'inactive'].includes(status?.state), 'unconfirmed Pages deployment');
  }
  throw new Error('no successful deployment');
}

export function trustedRun(run, receipt, deployment, repo) {
  return run.path === '.github/workflows/pages.yml' && run.event === 'workflow_dispatch' && run.head_branch === 'main'
    && run.conclusion === 'success' && run.head_sha === deployment.sha && run.repository.full_name === repo
    && receipt.deployment === deployment.id && receipt.sha === deployment.sha && receipt.run === run.id && receipt.attempt === run.run_attempt;
}

async function restore(family, dest) {
  const deployment = await live();
  requireThat(deployment.sha === env.GITHUB_SHA, 'deploy the reviewed full build from this commit first');
  const runs = api(`actions/workflows/pages.yml/runs?branch=main&event=workflow_dispatch&status=success&head_sha=${deployment.sha}&per_page=100`);
  for (const run of runs.workflow_runs) {
    const usable = (name) => api(`actions/runs/${run.id}/artifacts?name=${name}`).artifacts.some((a) =>
      a.name === name && !a.expired && Date.parse(a.expires_at) > Date.now() + 86400000);
    const proof = `receipt-${run.run_attempt}`;
    if (!usable(proof)) continue;
    const folder = mkdtempSync(join(tmpdir(), 'hugs-receipt-'));
    let receipt;
    try {
      gh('run', 'download', String(run.id), '-n', proof, '-D', folder);
      receipt = json(join(folder, 'receipt.json'));
    } finally { rmSync(folder, { recursive: true, force: true }); }
    if (!trustedRun(run, receipt, deployment, env.GITHUB_REPOSITORY)) continue;
    requireThat(Number.isSafeInteger(receipt.build) && receipt.build > 0 && receipt.build <= receipt.attempt, 'invalid build attempt');
    const snapshot = `snapshot-${receipt.build}`;
    requireThat(usable(snapshot), 'refresh the full snapshot first');
    gh('run', 'download', String(run.id), '-n', snapshot, '-D', dest);
    const file = join(dest, 'state.json');
    requireThat(sha(file) === receipt.digest, 'snapshot digest mismatch');
    const state = json(file);
    validateBase(state, join(dest, 'dist'), join(dest, 'render.json'), family.site, deployment.sha, family.showcases);
    return { state, deployment };
  }
  throw new Error('missing or expired deployment receipt: refresh the full snapshot first');
}

async function main(mode) {
  const family = json('family.json');
  const repo = env.GITHUB_REPOSITORY;
  const tag = env.TAG;
  const commit = env.GITHUB_SHA;
  const run = Number(env.GITHUB_RUN_ID);
  const attempt = Number(env.GITHUB_RUN_ATTEMPT);
  if (mode === 'public') {
    requireThat(stable.test(tag), 'invalid release tag');
    const release = api(`releases/tags/${tag}`);
    requireThat(!release.draft && !release.prerelease, 'not a stable release');
    for (let n = 0; n < Number(env.TRIES || 12); n++) {
      try { if (await publicNote(family.site, repo, tag, release.published_at)) return; } catch (e) { console.warn(e.message); }
      if (n + 1 < Number(env.TRIES || 12)) await wait(10000);
    }
    throw new Error('public note not ready');
  }
  requireThat(env.GITHUB_REF === 'refs/heads/main' || mode === 'preflight', 'expected main');
  if (mode === 'confirm') {
    const deployment = await live();
    requireThat(deployment.sha === commit && String(deployment.id) === env.DEPLOYMENT, 'another deployment is live');
    const build = Number(env.BUILD_ATTEMPT);
    requireThat(Number.isSafeInteger(build) && build > 0 && build <= attempt, 'invalid build attempt');
    save('receipt.json', { run, attempt, build, sha: commit, deployment: deployment.id, digest: env.DIGEST });
    return;
  }
  requireThat(api('branches/main').commit.sha === commit, 'main moved');
  if (mode === 'guard') {
    const [current] = api('deployments?environment=github-pages&per_page=1');
    requireThat(current?.sha === commit && current.created_at >= env.STARTED, 'missing current Pages deployment');
    if (env.BASE) requireThat(String((await live(String(current.id))).id) === env.BASE, 'deployment changed during build');
    writeFileSync(env.GITHUB_OUTPUT, `deployment=${current.id}\n`, { flag: 'a' });
    return;
  }
  const releases = Object.fromEntries(JSON.parse(gh('api', '--paginate', '--slurp', `repos/${repo}/releases?per_page=100`))
    .flat().filter((r) => !r.draft && !r.prerelease && stable.test(r.tag_name)).map((r) => [r.tag_name, r.published_at]));
  const trial = mode === 'rehearse' || mode === 'preflight';
  const dest = trial ? mkdtempSync(join(tmpdir(), 'hugs-trial-')) : 'snapshot';
  if (trial) process.once('exit', () => rmSync(dest, { recursive: true, force: true }));
  const dir = join(dest, 'dist');
  const render = join(dest, 'render.json');
  let inputs;
  if (mode === 'full') {
    inputs = Object.fromEntries(family.showcases.map((name) => [name, execFileSync('git', ['-C', `family/${name}`, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()]));
    const reviewed = JSON.parse(env.INPUTS);
    requireThat(reviewed.main === commit && family.showcases.every((name) => reviewed[name] === inputs[name]), 'reviewed showcase SHAs changed');
    requireThat(Object.keys(releases).length, 'the Hugs release stream needs a published release');
    mkdirSync('snapshot');
    save('snapshot/releases.json', releases);
    execFileSync('node', ['hub/hugs.mjs', 'site', '--out', dir, ...family.showcases.flatMap((name) => ['--from', `${name}=family/${name}`])],
      { stdio: 'inherit', env: { ...env, HUGS_RELEASES: 'snapshot/releases.json', HUGS_RENDER: render } });
  } else {
    requireThat(stable.test(tag) && commit === env.EXPECTED, 'unexpected tag or SHA');
    if (trial) {
      requireThat(!releases[tag], 'only rehearse an unpublished release');
      releases[tag] = '2000-01-01T00:00:00Z'; // synthetic fixture, never uploaded
    } else {
      requireThat(mode === 'note' && releases[tag], 'unpublished release');
      requireThat(api(`commits/${tag}`).sha === commit, 'tag and main differ');
    }
    const { state, deployment } = await restore(family, dest);
    requireThat(state.commit === commit, 'deploy the reviewed full build from this commit first');
    inputs = state.inputs;
    updateNotes(dir, json(render), { repository: repo, releases, dir: 'docs/content/changelog', thumb: `${dir}/changelog/thumb.png` }, tag);
    if (trial) {
      console.log('Rehearsed locally against deployment', deployment.id, state.inputs);
      return;
    }
    writeFileSync(env.GITHUB_OUTPUT, `base=${deployment.id}\n`, { flag: 'a' });
  }
  requireThat(stable.test(json(join(dir, 'index.json')).changelog?.latest), 'no published notes: cannot confirm a baseline');
  save('snapshot/releases.json', releases);
  save('snapshot/state.json', { format: 1, commit, inputs, render: sha(render), files: sums(dir, family.site) });
  writeFileSync(env.GITHUB_OUTPUT, `digest=${sha('snapshot/state.json')}\n`, { flag: 'a' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
