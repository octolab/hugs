import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { test } from 'node:test'
import { checkedFiles, json, LOCK_ENTRY, manifests, packageChanged, SOURCE } from './sync-files.mjs'
import { sync, updateOf, verifyRelease } from './sync.mjs'

const oid = n => n.toString(16).repeat(40)
const pinned = oid(1)
const oldReader = oid(2)
const target = oid(3)
const candidate = oid(4)
const tag = 'v0.2.10'
const integrity = 'sha512-' + 'A'.repeat(86) + '=='
const repo = '/repos/owner/publisher'
const readerPath = '.github/actions/hugs/action.yml'
const branch = 'dependabot/github_actions/octolab/hugs-0.2.10'
const lockEntry = { version: '0.0.0', resolved: SOURCE + pinned, integrity, dev: true, license: 'MIT' }
const pkg = {
  version: '1.0.0',
  bin: { publisher: 'dist/bin/publisher.mjs' },
  hugsBundle: { entries: { 'dist/scripts/tap.mjs': 'scripts/check-tap.mjs' }, assets: ['scripts/installer.sh'] },
  devDependencies: { '@octolab/hugs': SOURCE + pinned, esbuild: '0.28.2' },
}
const lock = { lockfileVersion: 3, packages: { '': { devDependencies: pkg.devDependencies }, [LOCK_ENTRY]: lockEntry } }
const newEntry = { ...lockEntry, resolved: SOURCE + target }
const addition = (path, value) => ({ path, contents: Buffer.from(value).toString('base64') })
const plannedManifests = () => Object.entries(manifests(pkg, lock, target, newEntry)).map(([path, value]) => addition(path, value))
const pin = (sha, version) => 'runs:\n  using: composite\n  steps:\n    - uses: octolab/hugs@' + sha + ' # ' + version + '\n'
const before = pin(oldReader, 'v0.2.9')
const after = pin(target, tag)

test('only a single full Hugs pin may move forward to a stable release', () => {
  assert.deepEqual(updateOf(before, after), { sha: target, tag })
  for (const invalid of [after + 'extra', after.replace(tag, 'v0.2.8'), after.replace(tag, tag + '-rc1'),
    after.replace(target, 'main'), before, after + after]) assert.throws(() => updateOf(before, invalid))
  assert.throws(() => updateOf(before + before, after + before))
})

function release() {
  const published = { immutable: true, draft: false, prerelease: false, tag_name: tag }
  const ref = { object: { type: 'tag', sha: oid(5) } }
  const signed = { verification: { verified: true }, tag, object: { sha: target, type: 'commit' } }
  const routes = new Map([
    ['/repos/octolab/hugs/releases/tags/' + tag, published],
    ['/repos/octolab/hugs/git/ref/tags/' + tag, ref],
    ['/repos/octolab/hugs/git/tags/' + oid(5), signed],
  ])
  return { published, ref, signed, routes }
}

test('the release must be immutable and its verified annotated tag must point to the proposed commit', async () => {
  const { published, ref, signed, routes } = release()
  const get = async path => routes.get(path)
  await verifyRelease(get, { sha: target, tag })
  for (const key of ['immutable', 'draft', 'prerelease']) {
    published[key] = !published[key]
    await assert.rejects(verifyRelease(get, { sha: target, tag }), /published immutable/)
    published[key] = !published[key]
  }
  await assert.rejects(verifyRelease(get, { sha: pinned, tag }), /mismatched/)
  ref.object.type = 'commit'
  await assert.rejects(verifyRelease(get, { sha: target, tag }), /annotated/)
  ref.object.type = 'tag'
  signed.verification.verified = false
  await assert.rejects(verifyRelease(get, { sha: target, tag }), /unverified/)
})

function packageRoutes(routes, { records = oid(7), manifest = { files: ['record-core/', 'schema/*.cue'] } } = {}) {
  const entry = (path, sha, type = 'blob', mode = '100644') => ({ path, sha, type, mode })
  const schema = oid(8)
  const packageJSON = oid(9)
  const treePath = sha => '/repos/octolab/hugs/git/trees/' + sha
  const tree = (core, docs, sync) => ({ truncated: false, tree: [
    entry('schema', schema, 'tree', '040000'),
    entry('record-core', core, 'tree', '040000'),
    entry('hub', sync, 'tree', '040000'),
    entry('README.md', docs),
    entry('docs', docs, 'tree', '040000'),
    entry('package.json', packageJSON),
    entry('LICENSE', oid(10)),
  ] })
  routes.set(treePath(pinned), tree(oid(7), pinned, pinned))
  routes.set(treePath(oldReader), tree(oid(7), oldReader, pinned))
  routes.set(treePath(oid(11)), tree(oid(7), oldReader, oid(11)))
  routes.set(treePath(target), tree(records, oldReader, oid(11)))
  routes.set(treePath(schema), { truncated: false, tree: [entry('core.cue', oid(12)), entry('README.md', oldReader)] })
  routes.set('/repos/octolab/hugs/git/blobs/' + packageJSON, {
    encoding: 'base64', sha: packageJSON, content: Buffer.from(json(manifest)).toString('base64'),
  })
}

test('a site change and a sync change skip the rebuild while a package change from the actual npm pin rebuilds', async () => {
  const routes = new Map()
  packageRoutes(routes, { records: oid(13) })
  const get = async path => routes.get(path)
  assert.equal(await packageChanged(get, pinned, oldReader), false)
  assert.equal(await packageChanged(get, pinned, oid(11)), false)
  assert.equal(await packageChanged(get, pinned, target), true)
  packageRoutes(routes, { manifest: { files: ['record-core/', 'schema/*.cue', 'hub/'] } })
  await assert.rejects(packageChanged(get, pinned, target), /unknown Hugs package layout/)
  packageRoutes(routes)
  routes.get('/repos/octolab/hugs/git/trees/' + target).truncated = true
  await assert.rejects(packageChanged(get, pinned, target), /incomplete/)
})

test('signing permits only the manifests, generated JS from the base plan, license and shared CUE', () => {
  const modes = new Map([
    ...['package.json', 'package-lock.json', 'dist/HUGS-LICENSE', 'dist/schema/hugs/old.cue'].map(path => [path, '100644']),
    ...['dist/scripts/action.mjs', 'dist/bin/publisher.mjs', 'dist/scripts/tap.mjs'].map(path => [path, '100755']),
  ])
  const filenames = ['dist/scripts/action.mjs', 'dist/bin/publisher.mjs', 'dist/scripts/tap.mjs',
    'dist/HUGS-LICENSE', 'dist/schema/hugs/new.core.cue']
  const plan = { additions: [...plannedManifests(), ...filenames.map(path => addition(path, 'generated'))],
    deletions: [{ path: 'dist/schema/hugs/old.cue' }] }
  const check = value => checkedFiles({ ...plan, ...value }, pkg, lock, target, modes)
  assert.deepEqual(check({}), plan)
  for (const path of ['dist/../package.json', 'dist/schema/hugs/../core.cue', 'dist/scripts/other.mjs',
    'dist/package.json', 'dist/scripts/installer.sh', '.github/workflows/ci.yml', 'dist/schema/hugs/new.core.cue']) {
    assert.throws(() => check({ additions: [...plan.additions, addition(path, 'unauthorized')] }))
  }
  assert.throws(() => check({ deletions: [{ path: 'dist/scripts/action.mjs' }] }), /unexpected deletion/)
  assert.throws(() => check({ deletions: [{ path: 'dist/package.json' }] }), /unexpected deletion/)
  assert.throws(() => check({ additions: [...plan.additions, { path: 'dist/schema/hugs/next.cue', contents: '?' }] }), /base64/)
  const edited = json({ ...pkg, devDependencies: { ...pkg.devDependencies, '@octolab/hugs': SOURCE + target, esbuild: '0.0.0' } })
  assert.throws(() => check({ additions: [addition('package.json', edited), ...plan.additions.slice(1)] }), /unexpected changes/)
  assert.throws(() => manifests(pkg, lock, target, { ...newEntry, version: '1.0.0' }), /lock metadata changed/)
  modes.set('dist/scripts/action.mjs', '100644')
  assert.deepEqual(check({}), plan)
  modes.set('dist/scripts/action.mjs', '120000')
  assert.throws(() => check({}), /unexpected addition: dist\/scripts\/action.mjs/)
})

function fixture(t, { changed = false, extra = false, replay } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'hugs sync ú-'))
  const cwd = process.cwd()
  t.after(() => {
    process.chdir(cwd)
    rmSync(root, { recursive: true, force: true })
  })
  const remote = join(root, 'remote')
  const checkout = join(root, 'checkout')
  mkdirSync(checkout)
  process.chdir(checkout)
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
  const write = (path, text, mode) => {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text)
    if (mode) chmodSync(path, mode)
  }
  git('init', '--quiet', '--initial-branch=main')
  git('init', '--quiet', '--bare', remote)
  git('config', 'user.name', 'Fake')
  git('config', 'user.email', 'fake@example.com')
  git('config', 'commit.gpgsign', 'false')
  write(readerPath, before)
  write('package.json', json(replay === undefined ? pkg : { ...pkg, scripts: { replay } }))
  write('package-lock.json', json(lock))
  write('.gitignore', 'dist/ignored.tmp\n')
  write('dist/package.json', json({ version: pkg.version, type: 'module' }))
  write('dist/scripts/action.mjs', 'old entry\n', 0o755)
  write('dist/schema/hugs/old.cue', 'old schema\n')
  git('add', '.')
  git('commit', '-qm', 'Base')
  const base = git('rev-parse', 'HEAD')
  git('checkout', '--quiet', '--detach', base)
  write(readerPath, after)
  if (extra) write('extra', 'unexpected change')
  git('add', '.')
  git('commit', '-qm', 'Bump Hugs')
  const head = git('rev-parse', 'HEAD')
  git('push', '--quiet', remote, head + ':refs/pull/1/head')
  git('remote', 'add', 'origin', remote)
  git('checkout', '--quiet', 'main')

  const eventPath = join(root, 'event.json')
  const repository = { full_name: 'owner/publisher', node_id: 'R_fixture' }
  const event = { repository, workflow_run: {
    name: 'ci', path: '.github/workflows/ci.yml', event: 'pull_request', conclusion: 'success', status: 'completed',
    repository, head_repository: repository, head_branch: branch, head_sha: head,
  } }
  write(eventPath, json(event))
  const env = { ...process.env, GITHUB_EVENT_NAME: 'workflow_run', GITHUB_EVENT_PATH: eventPath,
    GITHUB_REPOSITORY: repository.full_name, GITHUB_SHA: base, GITHUB_OUTPUT: join(root, 'outputs'),
    GITHUB_RUN_ID: '101', GITHUB_RUN_ATTEMPT: '2', SYNC_TARGET: target, SYNC_PLAN: join(root, 'plan.json') }
  const tempBranch = 'hugs-update/101-2'
  const user = { login: 'dependabot[bot]' }
  const pr = { state: 'open', draft: false, auto_merge: null, user, commits: 1, base: { ref: 'main', repo: repository, sha: base },
    head: { ref: branch, repo: repository, sha: head } }
  const valid = { verification: { verified: true } }
  const commit = { sha: head, author: user, commit: valid, parents: [{ sha: base }] }
  const child = { sha: candidate, commit: valid, parents: [{ sha: head }] }
  const main = { object: { sha: base } }
  const refPath = repo + '/git/ref/heads/' + tempBranch
  const botRefPath = repo + '/git/ref/heads/' + branch
  const botRef = { object: { sha: head } }
  const { routes } = release()
  packageRoutes(routes, { records: changed ? oid(13) : oid(7) })
  routes.set(repo + '/pulls?base=main&head=' + encodeURIComponent('owner:' + branch), [{ number: 1, head: { sha: head } }])
  routes.set(repo + '/pulls/1', pr)
  routes.set(repo + '/commits/' + head, commit)
  routes.set(repo + '/commits/' + candidate, child)
  routes.set(repo + '/git/ref/heads/main', main)
  routes.set(refPath, null)
  routes.set(botRefPath, botRef)
  const writes = []
  const api = {
    async rest(method, path, body) {
      if (method === 'GET') {
        assert.ok(routes.has(path), 'unexpected request: ' + path)
        return routes.get(path)
      }
      writes.push({ method, path, body })
      if (method === 'POST') {
        assert.equal(path, repo + '/git/refs')
        assert.ok(!routes.get(refPath), 'branch already exists')
        assert.deepEqual(body, { ref: 'refs/heads/' + tempBranch, sha: head })
        routes.set(refPath, { ref: body.ref, object: { type: 'commit', sha: head } })
      } else {
        assert.fail('unexpected write: ' + method)
      }
    },
    async graphql(query, { input }) {
      if (query.includes('updateRefs')) {
        assert.equal(input.repositoryId, repository.node_id)
        assert.equal(input.refUpdates.length, 1)
        const [change] = input.refUpdates
        assert.equal(change.force, false)
        const path = repo + '/git/ref/' + change.name.slice('refs/'.length)
        assert.equal(routes.get(path)?.object.sha, change.beforeOid, 'ref moved before atomic update')
        if (path === botRefPath) {
          assert.equal(change.afterOid, candidate)
          writes.push({ method: 'attach', change })
          botRef.object.sha = change.afterOid
        } else {
          assert.equal(path, refPath)
          assert.equal(change.afterOid, '0'.repeat(40))
          writes.push({ method: 'clean', change })
          routes.set(refPath, null)
        }
        return { updateRefs: { clientMutationId: null } }
      }
      assert.match(query, /createCommitOnBranch/)
      assert.equal(input.expectedHeadOid, head)
      assert.deepEqual(input.branch, { repositoryNameWithOwner: repository.full_name, branchName: tempBranch })
      writes.push({ method: 'sign', files: input.fileChanges })
      routes.get(refPath).object.sha = candidate
      return { createCommitOnBranch: { commit: { oid: candidate } } }
    },
  }
  return { root, env, base, head, main, pr, child, event, write, branch, botRef, tempBranch, refPath, routes, writes, api }
}

function artifact(f, plan, { name = 'plan.json' } = {}) {
  const directory = mkdtempSync(join(f.root, 'artifact-'))
  const archive = join(directory, 'plan.zip')
  f.write(join(directory, name), json(plan))
  execFileSync('zip', ['-q', archive, name], { cwd: directory })
  const bytes = readFileSync(archive)
  const id = 42
  const meta = { id, name: 'hugs-2', expired: false, size_in_bytes: bytes.length,
    digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex'), workflow_run: { id: 101, head_sha: f.base } }
  f.routes.set(repo + '/actions/artifacts/' + id, meta)
  f.api.archive = async path => {
    assert.equal(path, repo + '/actions/artifacts/' + id + '/zip')
    return bytes
  }
  f.env.SYNC_ARTIFACT = String(id)
  return meta
}

test('an equivalent package leaves both refs untouched and the old advance phase is refused', async t => {
  const f = fixture(t)
  await sync('inspect', f.env, f.api)
  assert.equal(readFileSync(f.env.GITHUB_OUTPUT, 'utf8'), `target=${target}\nchanged=false\n`)
  await assert.rejects(sync('attach', f.env, f.api), /does not need a signed rebuild/)
  await assert.rejects(sync('advance', f.env, f.api), /unknown sync phase/)
  assert.deepEqual(f.writes, [])
  assert.equal(f.botRef.object.sha, f.head)
  assert.equal(f.main.object.sha, f.base)
})

test('the updater refuses stale PRs, failed CI runs and a moved main branch', async t => {
  const f = fixture(t)
  f.event.workflow_run.conclusion = 'failure'
  f.write(f.env.GITHUB_EVENT_PATH, json(f.event))
  await assert.rejects(sync('inspect', f.env, f.api), /successful publisher CI/)
  f.event.workflow_run.conclusion = 'success'
  f.write(f.env.GITHUB_EVENT_PATH, json(f.event))
  f.pr.head.sha = oid(14)
  await assert.rejects(sync('inspect', f.env, f.api), /PR moved/)
  f.pr.head.sha = f.head
  f.pr.state = 'closed'
  await assert.rejects(sync('inspect', f.env, f.api), /open Dependabot PR/)
  f.pr.state = 'open'
  delete f.pr.auto_merge
  await assert.rejects(sync('attach', f.env, f.api), /without auto-merge/)
  f.pr.auto_merge = { merge_method: 'squash' }
  await assert.rejects(sync('attach', f.env, f.api), /without auto-merge/)
  f.pr.auto_merge = null
  f.main.object.sha = oid(14)
  await assert.rejects(sync('attach', f.env, f.api), /main moved/)
  assert.equal(f.writes.length, 0)
})

test('inspect rejects extra PR paths even with verified GitHub metadata', async t => {
  const f = fixture(t, { extra: true })
  await assert.rejects(sync('inspect', f.env, f.api), /only the local Hugs pin/)
  assert.equal(f.writes.length, 0)
})

test('sign binds its artifact, attach verifies the child and fast-forwards only the PR, and clean owns one temporary ref', async t => {
  const f = fixture(t, { changed: true })
  await sync('inspect', f.env, f.api)
  assert.match(readFileSync(f.env.GITHUB_OUTPUT, 'utf8'), /changed=true/)
  await assert.rejects(sync('attach', f.env, f.api), /requires a signed candidate/)
  const files = { additions: [...plannedManifests(), addition('dist/scripts/action.mjs', 'new entry\n')],
    deletions: [{ path: 'dist/schema/hugs/old.cue' }] }
  const update = { run: '101', attempt: '2', base: f.base, head: f.head, target }
  const meta = artifact(f, { update, ...files })
  const digest = meta.digest
  meta.digest = 'sha256:' + '1'.repeat(64)
  await assert.rejects(sync('sign', f.env, f.api), /digest mismatch/)
  meta.digest = digest
  meta.workflow_run.id = 102
  await assert.rejects(sync('sign', f.env, f.api), /this workflow attempt/)
  meta.workflow_run.id = 101
  meta.name = 'hugs-1'
  await assert.rejects(sync('sign', f.env, f.api), /this workflow attempt/)
  meta.name = 'hugs-2'
  f.env.GITHUB_RUN_ATTEMPT = '3'
  await assert.rejects(sync('sign', f.env, f.api), /rerun all jobs/)
  f.env.GITHUB_RUN_ATTEMPT = '2'
  artifact(f, { update: { ...update, head: oid(15) }, ...files })
  await assert.rejects(sync('sign', f.env, f.api), /different update/)
  artifact(f, { update, ...files }, { name: 'extra.js' })
  await assert.rejects(sync('sign', f.env, f.api), /only plan.json/)
  assert.equal(f.writes.length, 0)
  artifact(f, { update, ...files })
  await sync('sign', f.env, f.api)
  assert.match(readFileSync(f.env.GITHUB_OUTPUT, 'utf8'), new RegExp('created=' + f.tempBranch + '\\ncandidate=' + candidate))
  assert.deepEqual(f.writes.map(item => item.method), ['POST', 'sign'])
  assert.deepEqual(f.writes[1].files, files)

  f.env.SYNC_CANDIDATE = candidate
  f.env.SYNC_CREATED = f.tempBranch
  f.child.commit = { verification: { verified: false } }
  await assert.rejects(sync('attach', f.env, f.api), /unverified bundle/)
  f.child.commit.verification.verified = true
  f.child.parents = [{ sha: f.base }]
  await assert.rejects(sync('attach', f.env, f.api), /deep-equal/)
  f.child.parents = [{ sha: f.head }]

  const rest = f.api.rest
  f.api.rest = async (method, path, body) => {
    if (method === 'GET' && path === repo + '/commits/' + candidate) f.pr.state = 'closed'
    return rest(method, path, body)
  }
  await assert.rejects(sync('attach', f.env, f.api), /open Dependabot PR/)
  f.pr.state = 'open'

  f.api.rest = async (method, path, body) => {
    if (method === 'GET' && path === repo + '/commits/' + candidate) f.main.object.sha = oid(15)
    return rest(method, path, body)
  }
  await assert.rejects(sync('attach', f.env, f.api), /main moved/)
  f.api.rest = rest
  f.main.object.sha = f.base

  f.botRef.object.sha = oid(15)
  await assert.rejects(sync('attach', f.env, f.api), /ref moved before atomic update/)
  assert.deepEqual(f.writes.map(item => item.method), ['POST', 'sign'])
  f.botRef.object.sha = f.head

  await sync('attach', f.env, f.api)
  assert.deepEqual(f.writes[2], { method: 'attach', change: { name: 'refs/heads/' + f.branch, beforeOid: f.head, afterOid: candidate, force: false } })
  assert.equal(f.botRef.object.sha, candidate)
  assert.equal(f.main.object.sha, f.base)

  f.env.SYNC_CREATED = 'hugs-update/100-2'
  await assert.rejects(sync('clean', f.env, f.api), /foreign temporary branch/)
  f.env.SYNC_CREATED = f.tempBranch
  f.routes.get(f.refPath).object.sha = oid(15)
  await assert.rejects(sync('clean', f.env, f.api), /temporary branch moved/)
  f.routes.get(f.refPath).object.sha = candidate
  await sync('clean', f.env, f.api)
  await sync('clean', f.env, f.api)
  assert.deepEqual(f.writes.map(item => item.method), ['POST', 'sign', 'attach', 'clean'])
})

test('cleanup refuses to delete an unrecorded signed child after the signing response is lost', async t => {
  const f = fixture(t, { changed: true })
  const update = { run: '101', attempt: '2', base: f.base, head: f.head, target }
  artifact(f, { update, additions: plannedManifests(), deletions: [] })
  const graphql = f.api.graphql
  f.api.graphql = async (query, args) => {
    const result = await graphql(query, args)
    if (query.includes('createCommitOnBranch')) throw new Error('response lost')
    return result
  }
  await assert.rejects(sync('sign', f.env, f.api), /could not confirm signing on hugs-update\/101-2/)
  assert.equal(readFileSync(f.env.GITHUB_OUTPUT, 'utf8'), 'created=' + f.tempBranch + '\n')
  f.env.SYNC_CREATED = f.tempBranch
  await assert.rejects(sync('clean', f.env, f.api), /inspect refs\/heads\/hugs-update\/101-2 manually/)
  assert.deepEqual(f.writes.map(item => item.method), ['POST', 'sign'])
  assert.equal(f.routes.get(f.refPath).object.sha, candidate)
  f.routes.get(f.refPath).object.sha = f.head
  f.env.GITHUB_RUN_ATTEMPT = '3'
  await sync('clean', f.env, f.api)
  assert.equal(f.routes.get(f.refPath), null)
})

function fakeNpm(f) {
  const bin = join(f.root, 'bin')
  const calls = join(f.root, 'calls')
  f.write(join(bin, 'npm'), `#!${process.execPath}
const assert = require('node:assert/strict')
const fs = require('node:fs')
const args = process.argv.slice(2)
assert.equal(process.env.GITHUB_TOKEN, undefined)
assert.equal(process.env.GITHUB_ENV, undefined)
assert.equal(process.env.GITHUB_OUTPUT, undefined)
assert.equal(process.env.npm_config_ignore_scripts, 'true')
fs.appendFileSync(${JSON.stringify(calls)}, args.join(' ') + '\\n')
if (args[0] === 'install') {
  const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'))
  lock.packages[''].devDependencies['@octolab/hugs'] = ${JSON.stringify(SOURCE + target)}
  lock.packages[${JSON.stringify(LOCK_ENTRY)}].resolved = ${JSON.stringify(SOURCE.replace('git+https://github.com/', 'git+ssh://git@github.com/') + target)}
  fs.writeFileSync('package-lock.json', JSON.stringify(lock))
}
if (args[1] === 'build') {
  fs.writeFileSync('dist/scripts/action.mjs', 'new entry\\n')
  fs.unlinkSync('dist/schema/hugs/old.cue')
  fs.writeFileSync('dist/schema/hugs/new.cue', 'new schema\\n')
  if (process.env.HIDE_DIST_CHANGE) fs.writeFileSync('dist/ignored.tmp', 'unexpected')
}
if (args[0] === 'test' && process.env.FAIL_FAKE_CI) process.exit(1)
if (args[1] === 'replay' && process.env.FAIL_REPLAY) process.exit(1)
`, 0o755)
  f.env.PATH = bin + delimiter + f.env.PATH
  f.env.CUE_BIN = join(bin, 'cue')
  f.env.GITHUB_TOKEN = 'mock-read-token'
  f.env.GITHUB_ENV = join(f.root, 'environment')
  return calls
}

test('build runs an ignore-scripts install and tests before leaving only allowed data to sign', async t => {
  const f = fixture(t)
  const calls = fakeNpm(f)
  await sync('build', f.env)
  assert.equal(readFileSync(calls, 'utf8'), [
    'install --package-lock-only --ignore-scripts --no-audit --no-fund',
    'ci --ignore-scripts --no-audit --no-fund', 'run build', 'run check:dist -- --working-tree',
    'test', '',
  ].join('\n'))
  const plan = JSON.parse(readFileSync(f.env.SYNC_PLAN))
  assert.deepEqual(plan.update, { run: '101', attempt: '2', base: f.base, head: f.head, target })
  assert.deepEqual(plan.additions.map(({ path }) => path).sort(),
    ['dist/schema/hugs/new.cue', 'dist/scripts/action.mjs', 'package-lock.json', 'package.json'])
  assert.deepEqual(plan.deletions, [{ path: 'dist/schema/hugs/old.cue' }])
  execFileSync('git', ['reset', '--hard', 'HEAD'])
  execFileSync('git', ['clean', '-f'])
  f.env.SYNC_PLAN = join(f.root, 'failed-plan.json')
  f.env.FAIL_FAKE_CI = '1'
  await assert.rejects(sync('build', f.env), /npm test/)
  assert.ok(!existsSync(f.env.SYNC_PLAN))
})

test('build stops on a failed declared replay generator and checks ignored additions to dist', async t => {
  const f = fixture(t, { replay: 'Generate the showcase input' })
  const calls = fakeNpm(f)
  f.env.FAIL_REPLAY = '1'
  await assert.rejects(sync('build', f.env), /npm run replay/)
  assert.match(readFileSync(calls, 'utf8'), /\nrun replay\n$/)
  assert.ok(!existsSync(f.env.SYNC_PLAN))
  execFileSync('git', ['reset', '--hard', 'HEAD'])
  execFileSync('git', ['clean', '-f'])
  delete f.env.FAIL_REPLAY
  f.env.HIDE_DIST_CHANGE = '1'
  await assert.rejects(sync('build', f.env), /unexpected addition: dist\/ignored.tmp/)
  assert.ok(!existsSync(f.env.SYNC_PLAN))
})
