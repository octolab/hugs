// Run with: node --test 'hub/*.test.mjs'
// The guard of a deploy against a fake GitHub API: no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { guard, timeOf } from './deploy.mjs';
import { main } from './hugs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SHA = 'a'.repeat(40);
const LIVE = 'b'.repeat(40);
const OTHER = 'c'.repeat(40);
const HEAD = 'd'.repeat(40);
const STARTED = '2026-12-06T00:00:00Z';
const BEFORE = '2026-12-05T00:00:00Z';
const AFTER = '2026-12-06T00:05:00Z';
const REPOSITORY = 'example/showcase';

// The fake API answers from a map of the path under repos/<repository>, query and all, to a body, or to
// { fail: <status> } for an answer that is not ok; a path it has no answer for is a 404. It notes every path asked.
const answerOf = (answers, path) => (Object.hasOwn(answers, path) ? answers[path] : { fail: 404 });
const api = (answers) => {
  const asked = [];
  const ask = async (url, options) => {
    assert.match(options.headers.authorization, /^bearer t$/);
    const path = url.replace(`https://api.github.com/repos/${REPOSITORY}`, '').replace(/^\//, '');
    asked.push(path);
    const answer = answerOf(answers, path);
    if (answer.fail) return { ok: false, status: answer.fail };
    return { ok: true, status: 200, json: async () => answer };
  };
  return { ask, asked };
};
const LIST = (page) => `deployments?environment=github-pages&per_page=100&page=${page}`;
const STATUS = (id) => `deployments/${id}/statuses?per_page=1`;
const ON = (head = HEAD, status = head === SHA ? 'identical' : 'ahead') => ({
  '': { default_branch: 'main' }, 'branches/main': { commit: { sha: head } }, [`compare/${SHA}...${head}?per_page=1`]: { status },
});
// deployments newest first, each [sha, created_at, latest state]
const deployments = (...list) => ({
  [LIST(1)]: list.map(([sha, created_at], id) => ({ id, sha, created_at })),
  ...Object.fromEntries(list.map(([, , state], id) => [STATUS(id), state ? [{ state }] : []])),
});
// one live deployment of LIVE before the start, SHA on main, and the comparison of LIVE with SHA
const live = (status, head = HEAD) => ({ ...deployments([LIVE, BEFORE, 'success']), ...ON(head), [`compare/${LIVE}...${SHA}?per_page=1`]: { status } });
const run = (answers, options = {}) => {
  const { ask, asked } = api(answers);
  return guard({ repository: REPOSITORY, sha: SHA, started: STARTED, attempt: '1', token: 't', ask, ...options }).then((verdict) => ({ ...verdict, asked }));
};

test('guard: no site live yet, the first deploy goes', async () => {
  const verdict = await run({ ...deployments(), ...ON() });
  assert.equal(verdict.deploy, true);
  assert.match(verdict.line, /^::notice::No site of github-pages is live yet/);
  // deployments of this commit that never went live are no site either
  assert.equal((await run({ ...deployments([SHA, BEFORE, 'inactive'], [SHA, BEFORE, 'failure'], [SHA, BEFORE, null]), ...ON() })).deploy, true);
});

test('guard: a full first page without a success, then an empty page, is no live site', async () => {
  const first = Array.from({ length: 100 }, (_, id) => ({ id, sha: SHA, created_at: BEFORE }));
  const answers = { [LIST(1)]: first, ...Object.fromEntries(first.map(({ id }) => [STATUS(id), [{ state: 'inactive' }]])), [LIST(2)]: [], ...ON() };
  const verdict = await run(answers);
  assert.equal(verdict.deploy, true);
  assert.equal(verdict.live, null);
  assert.ok(verdict.asked.includes(LIST(2)));
});

test('guard: the live site is found on a later page of deployments', async () => {
  const first = Array.from({ length: 100 }, (_, id) => ({ id, sha: SHA, created_at: BEFORE }));
  const answers = {
    [LIST(1)]: first, ...Object.fromEntries(first.map(({ id }) => [STATUS(id), [{ state: 'inactive' }]])),
    [LIST(2)]: [{ id: 100, sha: LIVE, created_at: BEFORE }], [STATUS(100)]: [{ state: 'success' }],
    ...ON(), [`compare/${LIVE}...${SHA}?per_page=1`]: { status: 'behind' },
  };
  const verdict = await run(answers);
  assert.equal(verdict.live, LIVE);
  assert.equal(verdict.deploy, false);
});

test('guard: a commit identical to or ahead of the live one goes live', async () => {
  for (const status of ['identical', 'ahead']) {
    const verdict = await run(live(status));
    assert.equal(verdict.deploy, true, status);
    assert.equal(verdict.line, `${SHA} is ${status} of the live ${LIVE}: it goes live.`);
  }
});

test('guard: a commit behind the live one is refused, unless main was rewound to it', async () => {
  const refused = await run(live('behind'));
  assert.equal(refused.deploy, false);
  assert.match(refused.line, /^::error::.*is behind the live .*is not the head of main .*refusing to roll the site back/);
  const rewound = await run(live('behind', SHA));
  assert.equal(rewound.deploy, true);
  assert.match(rewound.line, new RegExp(`^::warning::.*main was rewound to an ancestor of ${LIVE}`));
  assert.ok(rewound.line.includes(SHA) && rewound.line.includes(LIVE));
});

test('guard: a diverged commit goes live only as the head of the default branch, with a warning that names both', async () => {
  const taken = await run(live('diverged', SHA));
  assert.equal(taken.deploy, true);
  assert.match(taken.line, /^::warning::/);
  assert.match(taken.line, /main was rewritten after it was deployed/);
  assert.ok(taken.line.includes(SHA) && taken.line.includes(LIVE));
  const refused = await run(live('diverged'));
  assert.equal(refused.deploy, false);
  assert.match(refused.line, new RegExp(`^::error::.*is not the head of main \\(${HEAD}\\)`));
});

test('guard: a live commit GitHub no longer knows counts as diverged; a 422 fails closed', async () => {
  const gone = (head) => ({ ...live('diverged', head), [`compare/${LIVE}...${SHA}?per_page=1`]: { fail: 404 } });
  const taken = await run(gone(SHA));
  assert.equal(taken.deploy, true);
  assert.match(taken.line, /^::warning::The live .* cannot be compared .*main was rewritten/);
  assert.equal((await run(gone(HEAD))).deploy, false);
  await assert.rejects(run({ ...live('diverged', SHA), [`compare/${LIVE}...${SHA}?per_page=1`]: { fail: 422 } }), /GitHub answered 422 to .*compare/);
});

test('guard: a comparison of another status is refused, without speaking of a roll back', async () => {
  const verdict = await run(live('weird', SHA));
  assert.equal(verdict.deploy, false);
  assert.match(verdict.line, /^::error::.*'weird'/);
  assert.doesNotMatch(verdict.line, /roll/);
});

test('guard: a commit that is not on the default branch is refused', async () => {
  for (const status of ['behind', 'diverged']) {
    const verdict = await run({ ...deployments(), ...ON(HEAD, status) });
    assert.equal(verdict.deploy, false, status);
    assert.match(verdict.line, new RegExp(`^::error::${SHA} is not on main \\(its head ${HEAD} is '${status}' of it\\)`));
  }
});

test('guard: a commit other than the one of the event is refused before anything is asked', async () => {
  const verdict = await run(live('ahead'), { event: OTHER });
  assert.equal(verdict.deploy, false);
  assert.match(verdict.line, /^::error::.*is not the commit of this run's event.*deploy-pages records the commit of the event/);
  assert.deepEqual(verdict.asked, []);
  assert.equal((await run(live('ahead'), { event: SHA })).deploy, true);
});

test('guard: an artifact built in an earlier attempt is refused before anything is asked', async () => {
  const verdict = await run(live('ahead'), { attempt: '1', rerun: '2' });
  assert.equal(verdict.deploy, false);
  assert.match(verdict.line, /^::error::The site was built in attempt 1 of this run, and this is attempt 2: a re-run of the deploy job alone deploys that older artifact, which may hold older data\. Re-run all jobs: the build makes a fresh one\.$/);
  assert.deepEqual(verdict.asked, []);
  assert.equal((await run(live('ahead'), { attempt: '2', rerun: '2' })).deploy, true);
  // no attempt of the run known: the build's own is all there is
  assert.equal((await run(live('ahead'), { attempt: '3' })).deploy, true);
  for (const attempt of [undefined, '', '0', 'x']) await assert.rejects(run(live('ahead'), { attempt }), /not a number of an attempt/);
});

test('guard: a deployment created after the run started is never overwritten', async () => {
  // the same commit built again later: this commit's own deployment, and re-running all jobs deploys it again
  const own = await run({ ...deployments([SHA, AFTER, 'in_progress'], [SHA, AFTER, 'success'], [LIVE, BEFORE, 'inactive']), ...ON() });
  assert.equal(own.deploy, false);
  assert.match(own.line, new RegExp(`^::error::A deployment of ${SHA} was created at ${AFTER}, after this run started at ${STARTED}, and is live\\. It is this commit's own deployment: to deploy it again, re-run all jobs\\. To recover`));
  assert.ok(!own.asked.some((path) => path.startsWith('compare/')));
  const newer = await run({ ...deployments([OTHER, AFTER, 'success']), ...ON() });
  assert.match(newer.line, /It may hold a newer commit/);
  // a deployment after the start that is not live, this job's own among them, is no reason
  assert.equal((await run({ ...deployments([SHA, AFTER, 'in_progress'], [LIVE, BEFORE, 'success']), ...ON(), [`compare/${LIVE}...${SHA}?per_page=1`]: { status: 'ahead' } })).deploy, true);
  // created at the very second the run started is not after it
  assert.equal((await run({ ...deployments([LIVE, STARTED, 'success']), ...ON(), [`compare/${LIVE}...${SHA}?per_page=1`]: { status: 'ahead' } })).deploy, true);
});

test('guard: every deployment of another commit newer than the live one may be live, and holds the commit too', async () => {
  // Pages served OTHER, and its job failed or was cancelled after: an older SHA does not go over it
  const failed = (state, status, head = HEAD) => ({
    ...deployments([OTHER, BEFORE, state], [LIVE, BEFORE, 'success']), ...ON(head),
    [`compare/${OTHER}...${SHA}?per_page=1`]: { status }, [`compare/${LIVE}...${SHA}?per_page=1`]: { status: 'ahead' },
  });
  for (const state of ['failure', 'error', 'in_progress', 'queued', 'pending', 'inactive', null]) {
    const refused = await run(failed(state, 'behind'));
    assert.equal(refused.deploy, false, String(state));
    assert.match(refused.line, new RegExp(`^::error::${SHA} is behind the deployment of ${OTHER} \\(${BEFORE}, ${state ?? 'none'}\\), which may be live\\. .*is not the head of main \\(${HEAD}\\): refusing to deploy it\\. To recover, dispatch the delivery workflow on main: it builds its head\\.`));
  }
  // a failed deployment of an older commit does not stop a newer one
  const older = await run(failed('failure', 'ahead'));
  assert.equal(older.deploy, true);
  assert.deepEqual(older.lines, [`${SHA} is ahead of the deployment of ${OTHER} (${BEFORE}, failure), which may be live: it goes live.`, `${SHA} is ahead of the live ${LIVE}: it goes live.`]);
  // the head of main goes over it, with a warning that names the commit
  const taken = await run(failed('failure', 'diverged', SHA));
  assert.equal(taken.deploy, true);
  assert.match(taken.lines[0], new RegExp(`^::warning::${SHA} diverged from the deployment of ${OTHER} .*main was rewritten after that deployment was created: ${SHA} replaces ${OTHER}\\.`));
  // nothing live, and a failed deployment of another commit: it is held to that one alone
  const alone = { ...deployments([OTHER, BEFORE, 'failure']), ...ON(), [`compare/${OTHER}...${SHA}?per_page=1`]: { status: 'behind' } };
  assert.equal((await run(alone)).deploy, false);
  // deployments of this commit, this job's own among them, and those older than the live one are not asked about;
  // two newer deployments of one commit are compared once
  const quiet = await run({ ...deployments([SHA, AFTER, 'in_progress'], [OTHER, BEFORE, 'inactive'], [OTHER, BEFORE, 'failure'], [LIVE, BEFORE, 'success'], [HEAD, BEFORE, 'failure']), ...ON(), [`compare/${OTHER}...${SHA}?per_page=1`]: { status: 'ahead' }, [`compare/${LIVE}...${SHA}?per_page=1`]: { status: 'ahead' } });
  assert.equal(quiet.deploy, true);
  assert.deepEqual(quiet.asked.filter((path) => path.startsWith('compare/')), [`compare/${SHA}...${HEAD}?per_page=1`, `compare/${OTHER}...${SHA}?per_page=1`, `compare/${LIVE}...${SHA}?per_page=1`]);
  assert.ok(!quiet.asked.includes(STATUS(4)), 'the walk stops at the live deployment');
});

test('guard: every refusal but those of the event commit and the attempt says how to recover', async () => {
  const WAY = /To recover, dispatch the delivery workflow on main: it builds its head\.$/;
  const WAY_DEFAULT = /To recover, dispatch the delivery workflow on the default branch: it builds its head\.$/;
  assert.match((await run(live('diverged'))).line, WAY);
  // a roll back of the live site, and an event commit main lost to a rewrite
  assert.match((await run(live('behind'))).line, WAY);
  assert.match((await run({ ...deployments(), ...ON(HEAD, 'diverged') })).line, WAY);
  assert.match((await run(live('weird', SHA))).line, WAY);
  // a deployment created after the start: the default branch is not read yet
  assert.match((await run({ ...deployments([OTHER, AFTER, 'success']), ...ON() })).line, WAY_DEFAULT);
  assert.match((await run({ ...deployments([SHA, AFTER, 'success']), ...ON() })).line, WAY_DEFAULT);
  // the event commit and the attempt have their own way: the run of the event, all jobs again
  assert.doesNotMatch((await run(live('ahead'), { event: OTHER })).line, /To recover/);
  assert.doesNotMatch((await run(live('ahead'), { attempt: '1', rerun: '2' })).line, /To recover/);
});

test('guard: an API that fails fails the guard, after one retry of a 5xx or a request that did not come back', async () => {
  await assert.rejects(run({}), /GitHub answered 404 to repos\/example\/showcase\/deployments/);
  const headless = live('ahead');
  delete headless['branches/main'];
  await assert.rejects(run(headless), /GitHub answered 404 to repos\/example\/showcase\/branches\/main/);
  // a 5xx is asked again once: a second 5xx fails, an answer then goes on
  let tries = 0;
  const flaky = (fails) => async (url, options) => {
    if (url.includes('/deployments?') && tries++ < fails) return { ok: false, status: 502 };
    return api({ ...deployments(), ...ON() }).ask(url, options);
  };
  assert.equal((await guard({ repository: REPOSITORY, sha: SHA, started: STARTED, attempt: '1', token: 't', ask: flaky(1) })).deploy, true);
  tries = 0;
  await assert.rejects(guard({ repository: REPOSITORY, sha: SHA, started: STARTED, attempt: '1', token: 't', ask: flaky(2) }), /GitHub answered 502/);
  let asked = 0;
  const lost = async () => { asked += 1; throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }); };
  await assert.rejects(guard({ repository: REPOSITORY, sha: SHA, started: STARTED, attempt: '1', token: 't', ask: lost }), /GitHub did not answer .*timeout/);
  assert.equal(asked, 2);
  // the headers come and the body stalls: the body is inside the retry too
  let stalls = 1;
  const stall = async (url, options) => {
    const answer = await api({ ...deployments(), ...ON() }).ask(url, options);
    if (!url.includes('/deployments?') || stalls-- <= 0) return answer;
    return { ...answer, json: async () => { throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }); } };
  };
  assert.equal((await guard({ repository: REPOSITORY, sha: SHA, started: STARTED, attempt: '1', token: 't', ask: stall })).deploy, true);
  stalls = 2;
  await assert.rejects(guard({ repository: REPOSITORY, sha: SHA, started: STARTED, attempt: '1', token: 't', ask: stall }), /GitHub did not answer repos\/example\/showcase\/deployments.*timeout/);
});

test('guard: the start of the run is a real time', async () => {
  assert.equal(timeOf(STARTED), Date.parse(STARTED));
  for (const text of ['2026-13-45T99:99:99Z', '2026-02-30T00:00:00Z', '2026-12-06 00:00:00', '', undefined]) assert.ok(Number.isNaN(timeOf(text)), String(text));
  await assert.rejects(run(live('ahead'), { started: '2026-13-45T99:99:99Z' }), /not a UTC time/);
});

test('guard on the command line: an annotation, and every argument checked', async () => {
  const lines = [];
  const { ask } = api(live('behind'));
  const args = ['guard', '--repository', REPOSITORY, '--sha', SHA, '--started', STARTED, '--attempt', '1'];
  const verdict = await main(args, { log: (line) => lines.push(line), env: { GH_TOKEN: 't' }, ask });
  assert.equal(verdict.deploy, false);
  assert.deepEqual(lines, [verdict.line]);
  // an API that fails is an annotation of the run too
  lines.length = 0;
  await assert.rejects(main(args, { log: (line) => lines.push(line), env: { GH_TOKEN: 't' }, ask: api({}).ask }), /GitHub answered 404/);
  assert.match(lines[0], /^::error::GitHub answered 404/);
  await assert.rejects(main(args, { env: {}, ask }), /set GH_TOKEN/);
  await assert.rejects(main(['guard', '--repository', REPOSITORY, '--sha', 'main', '--started', STARTED], { env: { GH_TOKEN: 't' }, ask }), /--sha main: not the 40 hex digits/);
  await assert.rejects(main(['guard', '--repository', REPOSITORY, '--sha', SHA], { env: { GH_TOKEN: 't' }, ask }), /--started is required/);
  await assert.rejects(main(['guard', '--repository', REPOSITORY, '--sha', SHA, '--started', STARTED], { env: { GH_TOKEN: 't' }, ask }), /--attempt is required/);
  await assert.rejects(main([...args.slice(0, -1), 'first'], { env: { GH_TOKEN: 't' }, ask }), /--attempt first: not the number of an attempt/);
  for (const started of ['2026-12-06 00:00', '2026-13-45T99:99:99Z']) {
    await assert.rejects(main(['guard', '--repository', REPOSITORY, '--sha', SHA, '--started', started], { env: { GH_TOKEN: 't' }, ask }), new RegExp(`--started ${started}: not a UTC time`));
  }
});

// The command as a workflow runs it: a process against a fake API on a loopback port, GITHUB_API_URL naming it.
test('guard as a process exits with 1 on a refusal and 0 when the deploy goes', async () => {
  let answers = {};
  const server = createServer((request, response) => {
    const path = request.url.replace(`/repos/${REPOSITORY}`, '').replace(/^\//, '');
    const answer = answerOf(answers, path);
    response.writeHead(answer.fail || 200, { 'content-type': 'application/json' });
    response.end(answer.fail ? '{}' : JSON.stringify(answer));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const exec = (env = {}) => new Promise((done) => {
    const child = spawn(process.execPath, [join(here, 'hugs.mjs'), 'guard', '--repository', REPOSITORY, '--sha', SHA, '--started', STARTED, '--attempt', '1'], {
      env: { PATH: process.env.PATH, GH_TOKEN: 't', GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, ...env },
    });
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.on('close', (code) => done({ code, out }));
  });
  try {
    answers = live('behind');
    const refused = await exec();
    assert.equal(refused.code, 1);
    assert.match(refused.out, /^::error::.*refusing to roll the site back/);
    answers = live('ahead');
    const taken = await exec({ GITHUB_SHA: SHA });
    assert.equal(taken.code, 0);
    assert.match(taken.out, /it goes live/);
    assert.equal((await exec({ GITHUB_SHA: OTHER })).code, 1);
    // a re-run of the deploy job alone, in a later attempt than the build
    const later = await exec({ GITHUB_SHA: SHA, GITHUB_RUN_ATTEMPT: '2' });
    assert.equal(later.code, 1);
    assert.match(later.out, /^::error::The site was built in attempt 1 of this run, and this is attempt 2: .*Re-run all jobs/);
    assert.equal((await exec({ GITHUB_SHA: SHA, GITHUB_RUN_ATTEMPT: '1' })).code, 0);
  } finally {
    server.close();
  }
});
