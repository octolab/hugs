import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { bundlePlan } from '../record-core/build.mjs'
import { knownPackageFiles, packageInput } from '../record-core/package-inputs.mjs'
import { REPOSITORY } from './release.mjs'

export const SHA = /^[a-f0-9]{40}$/
export const SOURCE = 'git+https://github.com/' + REPOSITORY + '.git#'
export const DEPENDENCY = '@' + REPOSITORY
export const LOCK_ENTRY = 'node_modules/' + DEPENDENCY
const REPO = '/repos/' + REPOSITORY
const MANIFESTS = ['package.json', 'package-lock.json']
export const json = value => JSON.stringify(value, null, 2) + '\n'

export function packagePin(pkg, lock) {
  const pinned = pkg.devDependencies?.[DEPENDENCY]
  assert.ok(pinned?.startsWith(SOURCE) && SHA.test(pinned.slice(SOURCE.length)), 'expected a pinned Hugs devDependency')
  assert.equal(lock.lockfileVersion, 3)
  assert.equal(lock.packages[''].devDependencies[DEPENDENCY], pinned, 'Hugs manifest and lock disagree')
  assert.equal(lock.packages[LOCK_ENTRY]?.resolved, pinned, 'Hugs lock resolves a different commit')
  return pinned.slice(SOURCE.length)
}

export function manifests(pkg, lock, sha, entry) {
  packagePin(pkg, lock)
  assert.match(sha, SHA)
  assert.match(entry.integrity, /^sha512-[A-Za-z0-9+/]{86}==$/)
  const pinned = SOURCE + sha
  const lockedEntry = { ...lock.packages[LOCK_ENTRY], resolved: pinned, integrity: entry.integrity }
  assert.deepEqual(entry, lockedEntry, 'Hugs lock metadata changed')
  const next = structuredClone(pkg)
  const locked = structuredClone(lock)
  next.devDependencies[DEPENDENCY] = pinned
  locked.packages[''].devDependencies[DEPENDENCY] = pinned
  locked.packages[LOCK_ENTRY] = lockedEntry
  return { 'package.json': json(next), 'package-lock.json': json(locked) }
}

async function treeOf(get, sha) {
  assert.match(sha, SHA)
  const result = await get(REPO + '/git/trees/' + sha)
  assert.ok(result?.truncated === false && Array.isArray(result.tree), 'incomplete Hugs package tree')
  const entries = new Map()
  for (const entry of result.tree) {
    assert.ok(entry.path && !entry.path.includes('/') && SHA.test(entry.sha) && !entries.has(entry.path),
      'invalid entry in Hugs package tree')
    entries.set(entry.path, entry)
  }
  return entries
}

async function packageTree(get, sha) {
  const entries = await treeOf(get, sha)
  assert.equal(entries.get('schema')?.type, 'tree', 'missing Hugs schema')
  assert.equal(entries.get('record-core')?.type, 'tree', 'missing Hugs record-core')
  for (const name of ['LICENSE', 'package.json']) assert.equal(entries.get(name)?.mode, '100644', 'missing Hugs ' + name)
  const schema = await treeOf(get, entries.get('schema').sha)
  const files = new Map()
  for (const [name, item] of entries) {
    // npm ships README implicitly. It never supplies input to the bundle.
    if (name === 'README.md') continue
    if (packageInput(name) || /^\.(?:git|npm)ignore$|^(?:licen[cs]e|copying)(?:\..*)?$/i.test(name)) files.set(name, item)
  }
  // A directory-level ignore file is an npm pack input as well.
  for (const [name, item] of schema) {
    const path = 'schema/' + name
    if (packageInput(path) || /^\.(?:git|npm)ignore$/.test(name)) files.set(path, item)
  }
  assert.ok([...files.keys()].some(path => packageInput(path) && path.startsWith('schema/')), 'missing shared CUE')
  return files
}

export async function packageChanged(get, current, target) {
  const [before, after] = await Promise.all([packageTree(get, current), packageTree(get, target)])
  const manifest = async files => {
    const entry = files.get('package.json')
    const blob = await get(REPO + '/git/blobs/' + entry.sha)
    assert.ok(blob?.encoding === 'base64' && blob.sha === entry.sha, 'missing Hugs package manifest')
    const pkg = JSON.parse(Buffer.from(blob.content, 'base64').toString())
    assert.ok(knownPackageFiles(pkg.files) && !pkg.main && !pkg.bin && !pkg.man && !pkg.directories &&
      !pkg.bundleDependencies && !pkg.bundledDependencies, 'unknown Hugs package layout')
  }
  await manifest(before)
  if (before.get('package.json').sha !== after.get('package.json').sha) await manifest(after)
  const fingerprint = files => new Map([...files].map(([path, { mode, sha, type }]) => [path, { mode, sha, type }]))
  return !isDeepStrictEqual(fingerprint(before), fingerprint(after))
}

export function checkedFiles(plan, pkg, lock, sha, baseFiles) {
  const bundle = bundlePlan(pkg)
  const schemaName = path => path.startsWith(bundle.schema + '/') &&
    /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.cue$/.test(path.slice(bundle.schema.length + 1))
  const plain = new Set([...MANIFESTS, bundle.license])
  const entries = new Set(Object.keys(bundle.entries))
  const canAdd = path => {
    const mode = baseFiles.get(path)
    if (entries.has(path)) return mode === '100644' || mode === '100755'
    if (schemaName(path)) return mode === undefined || mode === '100644'
    return plain.has(path) && mode === '100644'
  }
  assert.ok(Array.isArray(plan.additions) && Array.isArray(plan.deletions), 'expected file changes')
  const files = new Map()
  const additions = plan.additions.map(({ path, contents }) => {
    assert.equal(typeof path, 'string')
    assert.equal(typeof contents, 'string')
    assert.ok(!files.has(path), 'duplicate change in plan: ' + path)
    assert.ok(canAdd(path), 'unexpected addition: ' + path)
    const bytes = Buffer.from(contents, 'base64')
    assert.equal(bytes.toString('base64'), contents, 'non-canonical base64 in ' + path)
    files.set(path, bytes)
    return { path, contents }
  })
  const deletions = plan.deletions.map(({ path }) => {
    assert.equal(typeof path, 'string')
    assert.ok(schemaName(path) && baseFiles.get(path) === '100644' && !files.has(path), 'unexpected deletion: ' + path)
    files.set(path, null)
    return { path }
  })
  const entry = JSON.parse(files.get('package-lock.json') ?? 'null')?.packages?.[LOCK_ENTRY]
  assert.ok(entry, 'missing Hugs lock update')
  for (const [path, text] of Object.entries(manifests(pkg, lock, sha, entry))) {
    assert.deepEqual(files.get(path), Buffer.from(text), 'unexpected changes in ' + path)
  }
  return { additions, deletions }
}
