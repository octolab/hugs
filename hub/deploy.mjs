// The guard of a deploy to GitHub Pages: may the build of a commit go live over the site that is live now?
//
//   GH_TOKEN=<token> node hub/hugs.mjs guard --repository <owner/repo> --sha <commit> --started <UTC time> --attempt <n>
//
// GitHub lets anyone with write access re-run the deploy job of an old run: it skips the checks and puts an old build
// over a newer site without a word. So a showcase runs the guard in its deploy job, as the last step before
// actions/deploy-pages, where a re-run runs it again. deploy-pages records the commit of the event (GITHUB_SHA), so
// the run builds and guards that commit, and it deploys the artifact of its run: a re-run of the deploy job alone
// takes the artifact of an earlier attempt, which may be older data at the same commit. The live site is the commit of
// the last github-pages deployment whose latest status is success. Every newer deployment of another commit, in any
// state, may be live too: Pages may have served its build before its job was cancelled or failed. In order, the guard:
//
// 1. refuses a commit other than GITHUB_SHA, when that is set;
// 2. refuses an artifact built in another attempt than GITHUB_RUN_ATTEMPT, when that is set: re-run all jobs;
// 3. refuses when a successful deployment was created after the run started (STARTED, noted before the run reads its
//    commit): it may hold a newer commit, or the same one with newer data;
// 4. refuses a commit that is not in the history of the head of the default branch;
// 5. lets the first deploy go when nothing is or may be live;
// 6. holds the commit to the live one and to every one that may be live: identical to or ahead of each, it goes.
//    Behind one, diverged from it, or compared with a commit GitHub no longer knows (404: it may prune a commit no
//    branch holds), it goes only when it is the head of the default branch: the branch was rewound or rewritten since,
//    and its head is the site it describes; it goes with a warning that names both commits. Otherwise it is refused,
//    and a run of the delivery on the default branch, which builds its head, is the way out.
//
// Every refusal past steps 1 and 2 names that way out.
//
// Every refusal and every takeover is an annotation of the run. Any other answer of the API fails the guard, and the
// deploy with it, after one retry of a 5xx or of a request that timed out, its body included.

export const SHA = /^[0-9a-f]{40}$/;
export const ATTEMPT = /^[1-9]\d*$/;
export const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const PAGE = 100;

// A UTC time to the second that names a real moment: 2026-02-30T00:00:00Z is no time.
export const timeOf = (text) => {
  if (!TIME.test(text || '')) return NaN;
  const at = Date.parse(text);
  return Number.isNaN(at) || new Date(at).toISOString() !== text.replace('Z', '.000Z') ? NaN : at;
};

export async function guard({ repository, sha, started, attempt, token, event = '', rerun = '', api = 'https://api.github.com', ask = fetch }) {
  const since = timeOf(started);
  if (Number.isNaN(since)) throw new Error(`the start of the run ${started}: not a UTC time, YYYY-MM-DDTHH:MM:SSZ`);
  const go = (lines, extra = {}) => ({ deploy: true, lines, line: lines.join('\n'), ...extra });
  const refuse = (line, extra = {}) => ({ deploy: false, lines: [line], line, ...extra });
  // 1. the commit deploy-pages records
  if (event && event !== sha) return refuse(`::error::${sha} is not the commit of this run's event, ${event}: deploy-pages records the commit of the event, so the run builds and guards that one.`);
  // 2. the artifact deploy-pages takes is the one of this attempt
  if (!ATTEMPT.test(String(attempt ?? ''))) throw new Error(`the attempt of the build ${attempt}: not a number of an attempt`);
  if (rerun && String(rerun) !== String(attempt)) return refuse(`::error::The site was built in attempt ${attempt} of this run, and this is attempt ${rerun}: a re-run of the deploy job alone deploys that older artifact, which may hold older data. Re-run all jobs: the build makes a fresh one.`);

  const headers = { authorization: `bearer ${token}`, 'user-agent': 'hugs-guard', accept: 'application/vnd.github+json' };
  const base = `${api.replace(/\/+$/, '')}/repos/${repository}`;
  const named = (path) => `repos/${repository}${path && `/${path}`}`;
  // an answer and its body, read inside one boundary: a 5xx, or a request or body that did not come back, is asked
  // once more
  const get = async (path) => {
    for (let attempt = 1; ; attempt += 1) {
      try {
        const answer = await ask(`${base}${path && `/${path}`}`, { headers, signal: AbortSignal.timeout(30_000) });
        if (answer.status >= 500 && attempt < 2) continue;
        return { ok: answer.ok, status: answer.status, body: answer.ok ? await answer.json() : null };
      } catch (error) {
        if (attempt < 2) continue;
        throw new Error(`GitHub did not answer ${named(path)}: ${error.message}; the guard cannot tell what is live`);
      }
    }
  };
  const failed = (path, answer) => new Error(`GitHub answered ${answer.status} to ${named(path)}: the guard cannot tell what is live`);
  const json = async (path) => {
    const answer = await get(path);
    if (!answer.ok) throw failed(path, answer);
    return answer.body;
  };

  // every refusal past the first two names the way out: the head of the branch, built by a run of its own
  const way = (branch = 'the default branch') => `To recover, dispatch the delivery workflow on ${branch}: it builds its head.`;

  // 3. newest first, a page at a time, down to the live deployment: a success created after the start refuses; a
  // newer deployment of another commit, in any state, may be live
  let live = null;
  const maybe = new Map();
  for (let page = 1; !live; page += 1) {
    const deployments = await json(`deployments?environment=github-pages&per_page=${PAGE}&page=${page}`);
    for (const deployment of deployments) {
      const [status] = await json(`deployments/${deployment.id}/statuses?per_page=1`);
      const state = status?.state ?? 'none';
      if (state === 'success') {
        if (Date.parse(deployment.created_at) > since) {
          const own = deployment.sha === sha
            ? ` It is this commit's own deployment: to deploy it again, re-run all jobs.`
            : ' It may hold a newer commit, and this run does not go over it.';
          return refuse(`::error::A deployment of ${deployment.sha} was created at ${deployment.created_at}, after this run started at ${started}, and is live.${own} ${way()}`, { live: deployment.sha });
        }
        live = deployment.sha;
        break;
      }
      // this job's own deployment, and any of this commit, holds nothing newer than it
      if (deployment.sha !== sha && !maybe.has(deployment.sha)) maybe.set(deployment.sha, `${deployment.created_at}, ${state}`);
    }
    if (!live && deployments.length < PAGE) break;
  }

  // 4. the commit must be in the history of the default branch, whatever the rule of the environment allows
  const branch = (await json('')).default_branch;
  const head = (await json(`branches/${encodeURIComponent(branch)}`)).commit.sha;
  const on = (await json(`compare/${sha}...${head}?per_page=1`)).status;
  if (on !== 'identical' && on !== 'ahead') return refuse(`::error::${sha} is not on ${branch} (its head ${head} is '${on}' of it): refusing to deploy it. ${way(branch)}`, { live, head });

  // 5. nothing is or may be live
  const held = [...maybe.entries()].map(([commit, how]) => ({ commit, name: `the deployment of ${commit} (${how}), which may be live` }));
  if (live) held.push({ commit: live, name: `the live ${live}` });
  if (held.length === 0) return go([`::notice::No site of github-pages is live yet: ${sha} is the first.`], { live, head });

  // 6. the commit against each that is or may be live
  const lines = [];
  for (const { commit, name } of held) {
    const when = commit === live ? 'it was deployed' : 'that deployment was created';
    const path = `compare/${commit}...${sha}?per_page=1`;
    const compared = await get(path);
    let status;
    if (compared.ok) status = compared.body.status;
    else if (compared.status === 404) status = 'gone';
    else throw failed(path, compared);
    if (status === 'identical' || status === 'ahead') { lines.push(`${sha} is ${status} of ${name}: it goes live.`); continue; }
    const why = {
      behind: [`${sha} is behind ${name}.`, `${branch} was rewound to an ancestor of ${commit} after ${when}`],
      diverged: [`${sha} diverged from ${name}.`, `${commit} is in no history of ${branch}: ${branch} was rewritten after ${when}`],
      gone: [`${name[0].toUpperCase()}${name.slice(1)} cannot be compared with ${sha}: it may be gone with a rewritten ${branch}.`, `${branch} was rewritten after ${when}`],
    }[status];
    if (!why) return refuse(`::error::${sha} is '${status}' of ${name}: refusing to deploy it. ${way(branch)}`, { live, status, head });
    if (head !== sha) {
      const end = `${status === 'behind' && commit === live ? 'refusing to roll the site back' : 'refusing to deploy it'}. ${way(branch)}`;
      return refuse(`::error::${why[0]} ${sha} is not the head of ${branch} (${head}): ${end}`, { live, status, head });
    }
    lines.push(`::warning::${why[0]} ${sha} is the head of ${branch}, and ${why[1]}: ${sha} replaces ${commit}.`);
  }
  return go(lines, { live, head });
}
