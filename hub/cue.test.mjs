// The cue of the hub actions, without the network: a fake download.

import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { CUE_SHA256, CUE_VERSION, CueError, cueDir, cuePlatform, cueVet, ensureCue } from '@octolab/hugs/cue'

// env without a cue on PATH, and a cache of its own
const bare = () => ({ PATH: '/nonexistent', RUNNER_TEMP: mkdtempSync(join(tmpdir(), 'cue-test-')) })
const never = async () => assert.fail('no download expected')

test('cuePlatform names the pinned builds only', () => {
  assert.equal(cuePlatform('linux', 'x64'), 'linux-amd64')
  assert.equal(cuePlatform('darwin', 'arm64'), 'darwin-arm64')
  assert.equal(cuePlatform('win32', 'x64'), null)
  assert.equal(cuePlatform('linux', 'ia32'), null)
  assert.deepEqual(Object.keys(CUE_SHA256).sort(), ['darwin-amd64', 'darwin-arm64', 'linux-amd64', 'linux-arm64'])
})

test('ensureCue takes CUE_BIN first, then a cue of the pinned version on PATH', async () => {
  assert.equal(await ensureCue({ env: { CUE_BIN: '/opt/cue' }, fetcher: never }), '/opt/cue')
  const bin = mkdtempSync(join(tmpdir(), 'cue-path-'))
  const fake = (version) => {
    writeFileSync(join(bin, 'cue'), `#!/bin/sh\necho "cue version ${version}"\n`)
    chmodSync(join(bin, 'cue'), 0o755)
  }
  fake(CUE_VERSION)
  assert.equal(await ensureCue({ env: { PATH: bin }, fetcher: never }), 'cue')
  // another version on PATH is not taken: the download is
  fake('v0.17.0')
  const env = { PATH: bin, RUNNER_TEMP: mkdtempSync(join(tmpdir(), 'cue-test-')) }
  await assert.rejects(ensureCue({ env, fetcher: async () => ({ ok: false, status: 404 }) }), (err) => err instanceof CueError && /downloading cue_v0\.18\.0_.+\.tar\.gz: 404/.test(err.message))
})

test('ensureCue refuses a machine without a pinned build, a failed download and a wrong sha256', async () => {
  await assert.rejects(ensureCue({ env: bare(), fetcher: never, platform: 'win32', arch: 'x64' }), (err) => err instanceof CueError && /no pinned build for win32\/x64/.test(err.message))
  await assert.rejects(ensureCue({ env: bare(), fetcher: async () => { throw new Error('offline') }, platform: 'linux', arch: 'x64' }), (err) => err instanceof CueError && /downloading cue_v0\.18\.0_linux_amd64\.tar\.gz: offline/.test(err.message))
  const tampered = async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode('not the archive').buffer })
  await assert.rejects(ensureCue({ env: bare(), fetcher: tampered, platform: 'linux', arch: 'x64' }), (err) => err instanceof CueError && /sha256 [0-9a-f]{64} is not the pinned 6f763cc2/.test(err.message))
})

test('ensureCue reuses its cache only when it is this user\'s and no one else can write it', async () => {
  const cached = (mode) => {
    const env = bare()
    const dir = join(env.RUNNER_TEMP, `octolab-cue-${CUE_VERSION}-linux-amd64`)
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    writeFileSync(join(dir, 'cue'), '')
    chmodSync(join(dir, 'cue'), mode)
    return { env, dir }
  }
  const gone = async () => ({ ok: false, status: 404 })
  const { env, dir } = cached(0o755)
  assert.equal(await ensureCue({ env, fetcher: never, platform: 'linux', arch: 'x64' }), join(dir, 'cue'))
  assert.equal(cueDir(join(dir, 'cue')), dir)
  assert.equal(cueDir('cue'), null)
  // another platform has a cache of its own
  await assert.rejects(ensureCue({ env, fetcher: gone, platform: 'linux', arch: 'arm64' }), /cue_v0\.18\.0_linux_arm64\.tar\.gz: 404/)
  // a binary anyone can write, or a link, is not taken: it is downloaded again
  const open = cached(0o777)
  await assert.rejects(ensureCue({ env: open.env, fetcher: gone, platform: 'linux', arch: 'x64' }), /: 404/)
  const linked = cached(0o755)
  rmSync(join(linked.dir, 'cue'))
  symlinkSync('/bin/sh', join(linked.dir, 'cue'))
  await assert.rejects(ensureCue({ env: linked.env, fetcher: gone, platform: 'linux', arch: 'x64' }), /: 404/)
  // a cache directory others can write is not used at all
  const shared = cached(0o755)
  chmodSync(shared.dir, 0o777)
  await assert.rejects(ensureCue({ env: shared.env, fetcher: gone, platform: 'linux', arch: 'x64' }), /: 404/)
})

test('a download that breaks while it is read is a CueError', async () => {
  const broken = async () => ({ ok: true, arrayBuffer: async () => { throw new TypeError('terminated') } })
  await assert.rejects(ensureCue({ env: bare(), fetcher: broken, platform: 'linux', arch: 'x64' }), (err) => err instanceof CueError && /downloading cue_v0\.18\.0_linux_amd64\.tar\.gz: terminated/.test(err.message))
})

test('cueVet returns what cue reports, and a cue that cannot run is a CueError', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cue-vet-'))
  const script = (name, body) => {
    writeFileSync(join(dir, name), `#!/bin/sh\n${body}\n`)
    chmodSync(join(dir, name), 0o755)
    return join(dir, name)
  }
  assert.deepEqual(cueVet(script('pass', 'exit 0'), ['a.json']), [])
  assert.deepEqual(cueVet(script('fail', 'echo "a.json: conflict" >&2; echo "  ./x.cue:1:2" >&2; exit 1'), ['a.json']), ['a.json: conflict', '  ./x.cue:1:2'])
  assert.deepEqual(cueVet(script('silent', 'exit 3'), []), ['cue vet exited with 3'])
  assert.deepEqual(cueVet(script('args', 'echo "$@" >&2; exit 1'), ['-c', 'b.json']), ['vet -c b.json'])
  assert.throws(() => cueVet(join(dir, 'missing'), []), (err) => err instanceof CueError && /running .*missing vet/.test(err.message))
})
