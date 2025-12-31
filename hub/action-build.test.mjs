import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { bundle, bundlePlan } from '@octolab/hugs/build'
import { knownPackageFiles, packageInput } from '../record-core/package-inputs.mjs'

const manifest = { version: '1.2.3', bin: { sample: 'dist/bin/sample.mjs' } }

test('the bundle plan derives the CLI and permitted local entries and assets', () => {
  const plan = bundlePlan({
    ...manifest,
    hugsBundle: {
      entries: { 'dist/scripts/extra.mjs': 'scripts/extra.mjs' },
      assets: ['scripts/installer.sh'],
    },
  })
  assert.deepEqual(plan, {
    bin: 'dist/bin/sample.mjs',
    entries: {
      'dist/scripts/action.mjs': 'scripts/action.mjs',
      'dist/bin/sample.mjs': 'scripts/command.mjs',
      'dist/scripts/extra.mjs': 'scripts/extra.mjs',
    },
    assets: { 'dist/scripts/installer.sh': 'scripts/installer.sh' },
    license: 'dist/HUGS-LICENSE',
    schema: 'dist/schema/hugs',
    package: 'dist/package.json',
  })
  for (const bin of ['/tmp/output.mjs', 'dist/bin/../out.mjs', 'dist/bin/no-extension', 'distish/bin/out.mjs']) {
    assert.throws(() => bundlePlan({ ...manifest, bin: { sample: bin } }), /bundle path|bin entry/)
  }
  for (const entries of [
    { 'dist/scripts/action.mjs': 'scripts/extra.mjs' },
    { 'dist/scripts/EXTRA.mjs': 'scripts/extra.mjs', 'dist/scripts/extra.mjs': 'scripts/other.mjs' },
    { 'dist/scripts/x.mjs': '../outside.mjs' },
    { '../escaped.mjs': 'scripts/extra.mjs' },
  ]) {
    assert.throws(() => bundlePlan({ ...manifest, hugsBundle: { entries } }), /bundle path|bundle entry/)
  }
  for (const assets of [
    ['package.json'], ['scripts/action.mjs'], ['scripts'], ['schema/hugs/core.cue'],
    ['scripts/x', 'scripts/x/y'], ['dist/bin/sample.mjs'], ['../outside'],
  ]) {
    assert.throws(() => bundlePlan({ ...manifest, hugsBundle: { assets } }), /bundle path|bundle asset/)
  }
})

test('the bundle plan rejects malformed manifest fields before deriving outputs', () => {
  for (const invalid of [null, [], 1, {}, { ...manifest, version: '  ' }, { ...manifest, version: 123 }]) {
    assert.throws(() => bundlePlan(invalid), /package.json with a nonempty version/)
  }
  for (const bin of [null, [], ['dist/bin/sample.mjs'], { '': 'dist/bin/sample.mjs' }, { 'sample cli': 'dist/bin/sample.mjs' }]) {
    assert.throws(() => bundlePlan({ ...manifest, bin }), /named package.json bin entry/)
  }
  for (const hugsBundle of [null, [], 'assets', { entry: {} }, { asset: [] }]) {
    assert.throws(() => bundlePlan({ ...manifest, hugsBundle }), /hugsBundle to contain only entries and assets/)
  }
  for (const hugsBundle of [{ entries: null }, { entries: [] }, { assets: 'scripts/file' }]) {
    assert.throws(() => bundlePlan({ ...manifest, hugsBundle }), /hugsBundle.entries as an object/)
  }
})

function repository(t) {
  const root = mkdtempSync(join(tmpdir(), 'hugs action test é-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'scripts'))
  writeFileSync(join(root, 'package.json'), JSON.stringify(manifest))
  for (const file of ['action', 'command']) writeFileSync(join(root, 'scripts', `${file}.mjs`), file)
  return root
}

// The actual esbuild version comes from each publisher. Here the builder
// produces an entry per esbuild option and can simulate a bad second build.
async function fixtureBuild({ absWorkingDir, entryPoints, outdir, outExtension }) {
  for (const [dest, source] of Object.entries(entryPoints)) {
    const path = join(outdir, dest + outExtension['.js'])
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, readFileSync(join(absWorkingDir, source)))
  }
}

test('check reads both clean builds and compares the file set, bytes and executable bits with Git', async (t) => {
  const root = repository(t)
  const git = (...args) => execFileSync('git', [
    '-C', root, '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false',
    '-c', 'user.name=Hugs test', '-c', 'user.email=test@example.org', ...args,
  ], { stdio: 'pipe' })
  git('init', '-q')
  const run = (args, build = fixtureBuild) => bundle({ root, build, args })
  await run([])
  git('add', '-f', 'dist')
  git('commit', '-qm', 'Fixture bundle')
  let cleanBuilds = 0
  await run(['--check'], (options) => {
    cleanBuilds++
    return fixtureBuild(options)
  })
  assert.equal(cleanBuilds, 2)

  const action = join(root, 'dist/scripts/action.mjs')
  await assert.rejects(run(['--check'], async (options) => {
    await fixtureBuild(options)
    if (options.outdir.endsWith('/second')) writeFileSync(join(options.outdir, 'scripts/action.mjs'), 'nondeterministic')
  }), /two clean builds produced different dist.*action.mjs/)
  chmodSync(action, 0o755)
  await assert.rejects(run(['--check']), /dist is stale.*action.mjs/)
  chmodSync(action, 0o644)
  writeFileSync(action, 'modified')
  await assert.rejects(run(['--check']), /dist is stale.*action.mjs/)
  writeFileSync(join(root, 'scripts/action.mjs'), 'modified')
  await run(['--check', '--working-tree'])
  await assert.rejects(run(['--check']), /Git HEAD dist is stale.*action.mjs/)
  writeFileSync(join(root, 'dist/unexpected'), '')
  await assert.rejects(run(['--check']), /unexpected dist\/unexpected/)
})

test('the builder refuses links in declared sources and existing dist', async (t) => {
  const root = repository(t)
  const run = () => bundle({ root, build: fixtureBuild, args: [] })
  const action = join(root, 'scripts/action.mjs')
  rmSync(action)
  symlinkSync('command.mjs', action)
  await assert.rejects(run(), /expected a regular file.*action.mjs/)
  rmSync(action)
  writeFileSync(action, 'action')
  symlinkSync('scripts', join(root, 'dist'))
  await assert.rejects(run(), /expected a regular directory.*dist/)
})

test('the fast-path comparison covers every file in the npm archive', (t) => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const scratch = mkdtempSync(join(tmpdir(), 'hugs pack é-'))
  t.after(() => rmSync(scratch, { recursive: true, force: true }))
  const packed = JSON.parse(execFileSync('npm', [
    'pack', '--ignore-scripts', '--json', '--pack-destination', scratch,
  ], { cwd: root, encoding: 'utf8' }))
  assert.equal(packed.length, 1)
  const { files } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.ok(knownPackageFiles(files))
  assert.ok(!knownPackageFiles([...files, 'other/']))
  assert.ok(!knownPackageFiles(undefined))
  const delivered = packed[0].files.map(({ path }) => path)
  for (const path of delivered) assert.ok(packageInput(path), path)
  for (const path of [
    'package.json', 'LICENSE', 'record-core/index.mjs', 'record-core/cue.mjs', 'record-core/event.mjs', 'record-core/project.mjs',
    'record-core/build.mjs', 'record-core/contract.mjs', 'record-core/presentation.md', 'schema/core.cue',
  ]) assert.ok(delivered.includes(path), path)
  for (const path of ['docs/content/changelog/example.md', 'kit/style.css', 'hub/sync.mjs', 'schema/schema.test.mjs']) {
    assert.ok(!packageInput(path), path)
    assert.ok(!delivered.includes(path), path)
  }
})

test('the exported presentation block matches the project guide byte for byte', () => {
  const guide = readFileSync(new URL('../AGENTS.md', import.meta.url), 'utf8')
  const blocks = [...guide.matchAll(/^<!-- hub:presentation v1 -->\n[\s\S]*?^<!-- \/hub:presentation -->\n/gm)]
  assert.equal(blocks.length, 1)
  const exported = readFileSync(new URL(import.meta.resolve('@octolab/hugs/presentation.md')))
  assert.deepEqual(exported, Buffer.from(blocks[0][0]))
})
