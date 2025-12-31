// Only the read-only build runs npm. Write jobs run this file from the
// accepted Hugs release and read the candidate's files as data.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, isAbsolute } from 'node:path'
import { pathToFileURL } from 'node:url'
import { cueDir, ensureCue } from '../record-core/cue.mjs'
import { REPOSITORY } from './release.mjs'
import { checkedFiles, DEPENDENCY, json, LOCK_ENTRY, manifests, packageChanged, packagePin, SHA, SOURCE } from './sync-files.mjs'
import { MAX_PLAN, readPlan, syncClient } from './sync-github.mjs'

const READER = '.github/actions/hugs/action.yml'
const CI = '.github/workflows/ci.yml'
const STABLE = 'v(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)'
const PIN = new RegExp(`^    - uses: ${REPOSITORY}@([a-f0-9]{40}) # (${STABLE})$`, 'gm')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const output = (env, key, value) => appendFileSync(env.GITHUB_OUTPUT, `${key}=${value}\n`)
const parts = text => text.split('\0').filter(Boolean)

export function updateOf(before, after) {
  const old = [...before.matchAll(PIN)]
  const pins = [...after.matchAll(PIN)]
  assert.ok(old.length === 1 && pins.length === 1, 'expected one released Hugs action')
  const [[line, sha, tag]] = pins
  assert.equal(before.replace(old[0][0], line), after, 'only the Hugs pin can change')
  assert.notEqual(sha, old[0][1])
  const version = value => value.slice(1).split('.').map(BigInt)
  const previous = version(old[0][2])
  const next = version(tag)
  const first = next.findIndex((part, index) => part !== previous[index])
  assert.ok(first >= 0 && next[first] > previous[first], 'expected a newer stable release')
  return { sha, tag }
}

export async function verifyRelease(get, { sha, tag }, repository = REPOSITORY) {
  assert.match(repository, /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/)
  assert.match(sha, SHA)
  assert.match(tag, new RegExp(`^${STABLE}$`))
  const repo = '/repos/' + repository
  const [published, ref] = await Promise.all([
    get(`${repo}/releases/tags/${tag}`),
    get(`${repo}/git/ref/tags/${tag}`),
  ])
  assert.ok(published?.immutable === true && published.draft === false &&
    published.prerelease === false && published.tag_name === tag, 'expected a published immutable release')
  assert.equal(ref?.object?.type, 'tag', 'release tag must be annotated')
  assert.match(ref.object.sha, SHA)
  const signed = await get(`${repo}/git/tags/${ref.object.sha}`)
  assert.ok(signed?.verification?.verified === true && signed.tag === tag &&
    signed.object?.type === 'commit' && signed.object.sha === sha, 'unverified or mismatched release tag')
}

function contextOf(env) {
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_run')
  const event = read(env.GITHUB_EVENT_PATH)
  const repository = env.GITHUB_REPOSITORY
  assert.match(repository, /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/)
  assert.equal(event.repository?.full_name, repository)
  const repositoryId = event.repository.node_id
  assert.match(repositoryId, /^[a-zA-Z0-9_=-]+$/, 'missing repository node ID')
  const run = event.workflow_run
  assert.ok(run?.head_repository?.full_name === repository && run.repository?.full_name === repository &&
    run.name === 'ci' && run.path === CI && run.event === 'pull_request' &&
    run.status === 'completed' && run.conclusion === 'success', 'expected a successful publisher CI run')
  assert.match(run.head_branch, /^dependabot\/github_actions\/.+hugs(?:[/-]|$)/)
  assert.match(run.head_sha, SHA)
  assert.match(env.GITHUB_SHA, SHA)
  assert.match(env.GITHUB_RUN_ID, /^[1-9][0-9]*$/)
  assert.match(env.GITHUB_RUN_ATTEMPT, /^[1-9][0-9]*$/)
  assert.equal(git('rev-parse', 'HEAD').trim(), env.GITHUB_SHA, 'sync must run from the trusted base')
  return { repository, repositoryId, base: env.GITHUB_SHA, head: run.head_sha, branch: run.head_branch,
    run: env.GITHUB_RUN_ID, attempt: env.GITHUB_RUN_ATTEMPT }
}

function checkPullRequest(pr, { repository, base, head, branch }) {
  assert.ok(pr?.state === 'open' && pr.draft === false && pr.user?.login === 'dependabot[bot]' &&
    pr.commits === 1, 'expected one commit on an open Dependabot PR')
  assert.equal(pr.auto_merge, null, 'expected a pull request without auto-merge')
  assert.equal(pr.base.repo.full_name, repository)
  assert.equal(pr.base.ref, 'main')
  assert.equal(pr.base.sha, base, 'PR base moved')
  assert.equal(pr.head.repo.full_name, repository)
  assert.equal(pr.head.ref, branch)
  assert.equal(pr.head.sha, head, 'PR moved')
}

async function inspect(get, { repository, base, head, branch }) {
  const repo = '/repos/' + repository
  const owner = repository.split('/')[0]
  const prs = await get(`${repo}/pulls?base=main&head=${encodeURIComponent(owner + ':' + branch)}`)
  const matches = prs.filter(item => item.head?.sha === head)
  assert.ok(matches.length === 1 && Number.isSafeInteger(matches[0].number) && matches[0].number > 0,
    'the triggering PR is no longer current')
  const number = matches[0].number
  const [pr, commit, main] = await Promise.all([
    get(`${repo}/pulls/${number}`),
    get(`${repo}/commits/${head}`),
    get(`${repo}/git/ref/heads/main`),
  ])
  checkPullRequest(pr, { repository, base, head, branch })
  assert.equal(main?.object?.sha, base, 'main moved')
  assert.ok(commit?.sha === head && commit.author?.login === 'dependabot[bot]' &&
    commit.commit?.verification?.verified === true, 'unverified Dependabot commit')
  assert.deepEqual(commit.parents.map(parent => parent.sha), [base], 'PR needs a rebase')
  git('fetch', '--quiet', '--no-tags', 'origin', `refs/pull/${number}/head`)
  assert.equal(git('rev-parse', 'FETCH_HEAD').trim(), head, 'PR changed while fetching')
  assert.deepEqual(git('rev-list', '--parents', '-n', '1', head).trim().split(' '), [head, base])
  assert.deepEqual(parts(git('diff', '--no-renames', '--name-only', '-z', base, head)), [READER],
    'the PR must change only the local Hugs pin')
  assert.equal(git('diff', '--summary', base, head), '', 'unexpected file mode change')
  const target = updateOf(git('show', `${base}:${READER}`), git('show', `${head}:${READER}`))
  await verifyRelease(get, target)
  return { target, number }
}

const baseManifest = (base, path) => JSON.parse(git('show', `${base}:${path}`))
const manifestPair = base => [baseManifest(base, 'package.json'), baseManifest(base, 'package-lock.json')]
const update = ({ run, attempt, base, head }, target) => ({ run, attempt, base, head, target })
const branchOf = ({ run, attempt }) => `hugs-update/${run}-${attempt}`

function baseFiles(base) {
  return new Map(parts(git('ls-tree', '-r', '-z', base, '--', 'dist', 'package.json', 'package-lock.json')).map(line => {
    const tab = line.indexOf('\t')
    return [line.slice(tab + 1), line.slice(0, 6)]
  }))
}

async function build(context, env) {
  const { base } = context
  const target = env.SYNC_TARGET
  const file = env.SYNC_PLAN
  assert.match(target, SHA, 'build must receive the inspected Hugs SHA')
  assert.ok(isAbsolute(file), 'expected an absolute artifact plan path')
  assert.equal(git('status', '--porcelain', '--untracked-files=no'), '', 'build needs a clean base checkout')
  const [pkg, lock] = manifestPair(base)
  packagePin(pkg, lock)
  const cue = await ensureCue({ env })
  const dir = cueDir(cue)
  const childEnv = { ...env, CUE_BIN: cue }
  if (dir) childEnv.PATH = dir + delimiter + env.PATH
  for (const key of ['GITHUB_TOKEN', 'GH_TOKEN', 'TOKEN', 'GITHUB_OUTPUT', 'GITHUB_ENV', 'GITHUB_PATH',
    'GITHUB_STATE', 'GITHUB_STEP_SUMMARY', 'ACTIONS_RUNTIME_TOKEN', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN']) delete childEnv[key]
  childEnv.npm_config_ignore_scripts = 'true'
  const npm = (...args) => execFileSync('npm', args, { stdio: 'inherit', env: childEnv })
  const next = structuredClone(pkg)
  next.devDependencies[DEPENDENCY] = SOURCE + target
  writeFileSync('package.json', json(next))
  npm('install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund')
  const updated = read('package-lock.json')
  const entry = updated.packages[LOCK_ENTRY]
  entry.resolved = entry.resolved.replace('git+ssh://git@github.com/', 'git+https://github.com/')
  const expected = manifests(pkg, lock, target, entry)
  assert.deepEqual(updated, JSON.parse(expected['package-lock.json']), 'unexpected dependency change')
  writeFileSync('package-lock.json', expected['package-lock.json'])
  npm('ci', '--ignore-scripts', '--no-audit', '--no-fund')
  npm('run', 'build')
  npm('run', 'check:dist', '--', '--working-tree')
  npm('test')
  // Some publishers generate replay inputs. The action checks the readers
  // after every build, including publishers with checked-in examples.
  if (Object.hasOwn(pkg.scripts ?? {}, 'replay')) {
    assert.ok(typeof pkg.scripts.replay === 'string' && pkg.scripts.replay.trim(), 'expected a replay generator command')
    npm('run', 'replay')
  }

  const original = baseFiles(base)
  const paths = [
    ...parts(git('diff', '--no-renames', '--name-only', '-z', base, '--')),
    ...parts(git('ls-files', '--others', '-z', '--', 'dist')),
  ]
  const additions = []
  const deletions = []
  for (const path of paths) {
    const stat = lstatSync(path, { throwIfNoEntry: false })
    if (!stat) {
      deletions.push({ path })
      continue
    }
    const mode = stat.mode & 0o111 ? '100755' : '100644'
    assert.ok(stat.isFile() && mode === (original.get(path) || '100644'), 'unexpected file mode: ' + path)
    additions.push({ path, contents: readFileSync(path, 'base64') })
  }
  const changes = checkedFiles({ additions, deletions }, pkg, lock, target, original)
  const plan = json({ update: update(context, target), ...changes })
  assert.ok(Buffer.byteLength(plan) <= MAX_PLAN, 'artifact exceeds the plan limit')
  writeFileSync(file, plan, { flag: 'wx' })
}

const mutation = `mutation($input: CreateCommitOnBranchInput!) {
  createCommitOnBranch(input: $input) { commit { oid } }
}`

async function sign(api, env, context, target, files) {
  const { repository, head } = context
  const branch = branchOf(context)
  try {
    await api.rest('POST', `/repos/${repository}/git/refs`, { ref: 'refs/heads/' + branch, sha: head })
    output(env, 'created', branch)
    const result = await api.graphql(mutation, { input: {
      branch: { repositoryNameWithOwner: repository, branchName: branch },
      expectedHeadOid: head,
      message: { headline: `build(hugs): synchronize the shared package and rebuild dist for ${target.tag}` },
      fileChanges: files,
    } })
    const candidate = result.createCommitOnBranch.commit.oid
    assert.match(candidate, SHA)
    assert.notEqual(candidate, head)
    output(env, 'candidate', candidate)
  } catch (cause) {
    throw new Error(`could not confirm signing on ${branch}; inspect its ref if cleanup cannot confirm ownership`, { cause })
  }
}

function ownedBranch(context, branch) {
  assert.match(branch, new RegExp(`^hugs-update/${context.run}-[1-9][0-9]*$`), 'foreign temporary branch')
  assert.ok(BigInt(branch.split('-').at(-1)) <= BigInt(context.attempt), 'temporary branch is from a later attempt')
  return branch
}

async function branchHead(get, repo, branch) {
  const ref = await get(`${repo}/git/ref/heads/${branch}`)
  if (!ref) return null
  assert.equal(ref.ref, 'refs/heads/' + branch)
  assert.equal(ref.object.type, 'commit')
  assert.match(ref.object.sha, SHA)
  return ref.object.sha
}

// The ref update compares the expected SHA atomically. A reference that
// moved after the read checks cannot be updated or deleted by this run.
async function updateRef(api, repositoryId, branch, beforeOid, afterOid) {
  const result = await api.graphql(`mutation($input: UpdateRefsInput!) {
    updateRefs(input: $input) { clientMutationId }
  }`, { input: {
    repositoryId,
    refUpdates: [{ name: 'refs/heads/' + branch, beforeOid, afterOid, force: false }],
  } })
  assert.ok(result?.updateRefs, 'GitHub did not update the ref')
}

export async function sync(phase, env = process.env, api) {
  const context = contextOf(env)
  if (phase === 'build') return build(context, env)
  api ??= syncClient(env)
  const get = path => api.rest('GET', path)
  const repo = '/repos/' + context.repository
  if (phase === 'clean') {
    const branch = ownedBranch(context, env.SYNC_CREATED)
    const expected = env.SYNC_CANDIDATE || context.head
    assert.match(expected, SHA)
    const head = await branchHead(get, repo, branch)
    if (head) {
      // A signed child could belong to someone else if GitHub's signing
      // response was lost. Only a recorded candidate or the initial head
      // proves which commit this run is allowed to remove.
      assert.equal(head, expected, `temporary branch moved; inspect refs/heads/${branch} manually`)
      await updateRef(api, context.repositoryId, branch, expected, '0'.repeat(40))
    }
    return
  }
  assert.ok(['inspect', 'sign', 'attach'].includes(phase), 'unknown sync phase')
  const { target, number } = await inspect(get, context)
  const [pkg, lock] = manifestPair(context.base)
  const changed = await packageChanged(get, packagePin(pkg, lock), target.sha)
  if (phase === 'inspect') {
    output(env, 'target', target.sha)
    output(env, 'changed', changed)
    return
  }
  if (phase === 'sign') {
    assert.ok(changed, 'an equivalent package does not need a signed rebuild')
    const plan = await readPlan(api, { ...context, target: target.sha }, env.SYNC_ARTIFACT)
    const files = checkedFiles(plan, pkg, lock, target.sha, baseFiles(context.base))
    return sign(api, env, context, target, files)
  }
  assert.ok(changed, 'an equivalent package does not need a signed rebuild')
  const candidate = env.SYNC_CANDIDATE
  assert.ok(typeof candidate === 'string' && SHA.test(candidate) && candidate !== context.head,
    'changed package requires a signed candidate')
  const branch = ownedBranch(context, env.SYNC_CREATED)
  assert.equal(await branchHead(get, repo, branch), candidate, 'temporary branch moved')
  const commit = await get(`${repo}/commits/${candidate}`)
  assert.ok(commit?.sha === candidate && commit.commit?.verification?.verified === true,
    'unverified bundle commit')
  assert.deepEqual(commit.parents.map(parent => parent.sha), [context.head])
  const [pr, main] = await Promise.all([
    get(`${repo}/pulls/${number}`),
    get(`${repo}/git/ref/heads/main`),
  ])
  checkPullRequest(pr, context)
  assert.equal(main?.object?.sha, context.base, 'main moved')
  await updateRef(api, context.repositoryId, context.branch, context.head, candidate)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await sync(process.argv[2])
}
