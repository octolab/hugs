import { execFileSync } from 'node:child_process'
import {
  chmodSync, cpSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  renameSync, rmSync, writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import { schemaDirectory, schemaFiles } from './cue.mjs'

const ACTION = 'dist/scripts/action.mjs'
const LICENSE = 'dist/HUGS-LICENSE'
const SCHEMA = 'dist/schema/hugs'
const PACKAGE = 'dist/package.json'

function pathOf(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*(\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*)*$/.test(value)) {
    throw new Error(`invalid bundle path: ${JSON.stringify(value)}`)
  }
  return value
}

function plain(value) {
  if (!value || typeof value !== 'object') return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

// Read only the manifest. Sync uses this same plan with the trusted base's
// package.json to decide which generated paths may change.
export function bundlePlan(manifest) {
  if (!plain(manifest) || typeof manifest.version !== 'string' || !manifest.version.trim()) {
    throw new Error('expected package.json with a nonempty version string')
  }
  const bins = plain(manifest.bin) ? Object.entries(manifest.bin) : []
  if (bins.length !== 1 || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(bins[0][0]) ||
    !/^dist\/bin\/[^/]+\.mjs$/.test(pathOf(bins[0][1]))) {
    throw new Error('expected one named package.json bin entry under dist/bin')
  }
  const [[, bin]] = bins
  const config = manifest.hugsBundle === undefined ? {} : manifest.hugsBundle
  if (!plain(config) || Object.keys(config).some((key) => key !== 'entries' && key !== 'assets')) {
    throw new Error('expected hugsBundle to contain only entries and assets')
  }
  const { entries: extras = {}, assets: sources = [] } = config
  if (!plain(extras) || !Array.isArray(sources)) {
    throw new Error('expected hugsBundle.entries as an object and hugsBundle.assets as an array')
  }

  const claimed = []
  const claim = (path) => {
    const normalized = pathOf(path).toLowerCase()
    if (!normalized.startsWith('dist/')) throw new Error(`bundle output is outside dist: ${path}`)
    if (claimed.some((used) => used === normalized || used.startsWith(normalized + '/') || normalized.startsWith(used + '/'))) {
      throw new Error(`colliding bundle path: ${path}`)
    }
    claimed.push(normalized)
  }
  for (const path of [ACTION, bin, LICENSE, SCHEMA, PACKAGE]) claim(path)

  const entries = { [ACTION]: 'scripts/action.mjs', [bin]: 'scripts/command.mjs' }
  for (const [dest, source] of Object.entries(extras)) {
    claim(dest)
    if (!/^dist\/(scripts|schema)\/[^/]+\.mjs$/.test(dest) || !/^scripts\/.+\.mjs$/.test(pathOf(source))) {
      throw new Error(`invalid extra bundle entry: ${dest} <- ${source}`)
    }
    entries[dest] = source
  }

  const assets = {}
  for (const source of sources) {
    pathOf(source)
    if (source.startsWith('dist/')) throw new Error(`bundle asset source is under dist: ${source}`)
    const dest = `dist/${source}`
    claim(dest)
    assets[dest] = source
  }
  return { entries, bin, assets, license: LICENSE, schema: SCHEMA, package: PACKAGE }
}

function sourceFile(root, relative) {
  const parts = relative.split('/')
  const file = parts.pop()
  let directory = root
  for (const part of parts) {
    directory = join(directory, part)
    if (!lstatSync(directory).isDirectory()) throw new Error(`expected a regular directory: ${directory}`)
  }
  const path = join(directory, file)
  if (!lstatSync(path).isFile()) throw new Error(`expected a regular file: ${path}`)
  return path
}

function files(directory, prefix = 'dist/') {
  const stat = lstatSync(directory, { throwIfNoEntry: false })
  if (!stat) return []
  if (!stat.isDirectory()) throw new Error(`expected a regular directory: ${directory}`)
  return readdirSync(directory).sort().flatMap((name) => {
    const relative = prefix + name
    const path = join(directory, name)
    const entry = lstatSync(path)
    if (entry.isDirectory()) return files(path, relative + '/')
    if (!entry.isFile()) throw new Error(`unexpected file type in the bundle: ${relative}`)
    return [{ relative, executable: Boolean(entry.mode & 0o111), bytes: readFileSync(path) }]
  })
}

function gitFiles(root) {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { maxBuffer: 64 << 20 })
  return git('ls-tree', '-r', '-z', 'HEAD', '--', 'dist/').toString('utf8').split('\0').filter(Boolean).map((line) => {
    const match = /^(100644|100755) blob [a-f0-9]+\t([^\0]+)$/.exec(line)
    if (!match) throw new Error(`unexpected file type in Git dist: ${line}`)
    const [, mode, relative] = match
    return { relative, executable: mode === '100755', bytes: git('cat-file', 'blob', `HEAD:${relative}`) }
  })
}

function compare(expected, actual, message) {
  const byPath = new Map(actual.map((file) => [file.relative, file]))
  for (const file of expected) {
    const found = byPath.get(file.relative)
    if (!found || found.executable !== file.executable || !found.bytes.equals(file.bytes)) {
      throw new Error(`${message}: ${file.relative}`)
    }
    byPath.delete(file.relative)
  }
  if (byPath.size) throw new Error(`${message}: unexpected ${byPath.keys().next().value}`)
}

const inside = (dest) => dest.slice('dist/'.length)

async function assemble(root, output, manifest, plan, build) {
  const dest = (path) => join(output, inside(path))
  const schema = schemaDirectory()
  mkdirSync(dest(plan.schema), { recursive: true })
  cpSync(sourceFile(dirname(schema), 'LICENSE'), dest(plan.license))
  for (const file of schemaFiles(schema)) {
    const name = file.slice(schema.length + 1)
    cpSync(sourceFile(schema, name), join(dest(plan.schema), name))
  }

  writeFileSync(dest(plan.package), JSON.stringify({ version: manifest.version, type: 'module' }, null, 2) + '\n')
  const entryPoints = Object.fromEntries(Object.entries(plan.entries).map(([path, source]) => {
    sourceFile(root, source)
    return [inside(path).slice(0, -'.mjs'.length), source]
  }))
  await build({
    absWorkingDir: root,
    entryPoints,
    bundle: true,
    outExtension: { '.js': '.mjs' },
    outdir: output,
    platform: 'node',
    format: 'esm',
    target: 'node24',
    define: { HUGS_BUNDLED: 'true' },
    legalComments: 'eof',
  })
  for (const [path, source] of Object.entries(plan.assets)) {
    mkdirSync(dirname(dest(path)), { recursive: true })
    cpSync(sourceFile(root, source), dest(path))
  }
  chmodSync(dest(plan.bin), 0o755)
}

export async function bundle({ root, build, args = process.argv.slice(2) }) {
  const check = args[0] === '--check'
  const workingTree = args[1] === '--working-tree'
  if (args.length !== Number(check) + Number(workingTree) || (workingTree && !check)) {
    throw new Error('usage: node scripts/bundle.mjs [--check [--working-tree]]')
  }

  root = resolve(root)
  const target = join(root, 'dist')
  const manifest = JSON.parse(readFileSync(sourceFile(root, 'package.json'), 'utf8'))
  const plan = bundlePlan(manifest)
  const existing = files(target)
  const temp = mkdtempSync(join(root, '.bundle-'))
  const first = join(temp, 'first')
  try {
    await assemble(root, first, manifest, plan, build)
    const expected = files(first)
    if (check) {
      const second = join(temp, 'second')
      await assemble(root, second, manifest, plan, build)
      compare(expected, files(second), 'two clean builds produced different dist')
      const stale = 'dist is stale; run npm run build and commit all additions and removals'
      compare(expected, existing, stale)
      if (!workingTree) compare(expected, gitFiles(root), `Git HEAD ${stale}`)
    } else {
      const previous = join(temp, 'previous')
      const hadTarget = lstatSync(target, { throwIfNoEntry: false }) !== undefined
      if (hadTarget) renameSync(target, previous)
      try {
        renameSync(first, target)
      } catch (error) {
        if (hadTarget) renameSync(previous, target)
        throw error
      }
    }
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}
