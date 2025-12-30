// The cue CLI and contract files shared by Hugs and its publisher actions.
// A schema is the contract of an action, so the action checks its records
// with cue itself, not with a port of its rules. ensureCue finds cue of the
// pinned version, or downloads its release archive and checks it against the
// sha256 pinned here; cueVet runs cue vet and returns what it reports. The
// schema of a channel and its checks live next to this file, not in it.

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const CUE_VERSION = 'v0.18.0'
// sha256 of the release archives, from the digests GitHub reports for them
export const CUE_SHA256 = {
  'darwin-amd64': 'd122cb6717bc6b80240882a3a85ae5d364e5483e57829c185d58214bd93206e9',
  'darwin-arm64': '9f8959a8a8bee82db08facd890b138f285c0b850b8b18125086761c0fded58a5',
  'linux-amd64': '6f763cc20c42174344fbead70737714d63a50c3fa7ec71179e67974c4f9c5f81',
  'linux-arm64': '20b99a70821f358413318d80c956d36214aa98f61307af19130d31c3490b8451',
}

// CueError: cue cannot be had, or cue vet could not run.
export class CueError extends Error {}

// cuePlatform names a pinned build of Node's platform and arch, or null.
export function cuePlatform(platform = process.platform, arch = process.arch) {
  const os = { darwin: 'darwin', linux: 'linux' }[platform]
  const cpu = { x64: 'amd64', arm64: 'arm64' }[arch]
  return os && cpu ? `${os}-${cpu}` : null
}

// onPath returns "cue" when the cue on the PATH of env is exactly the
// pinned version.
function onPath(env) {
  try {
    const out = execFileSync('cue', ['version'], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    return out.split('\n')[0].trim() === `cue version ${CUE_VERSION}` ? 'cue' : null
  } catch {
    return null
  }
}

// trusted: a path of the kind it should be, never a symbolic link, owned by
// this user and writable by no one else, so no one else can have put a
// binary there
function trusted(path, kind) {
  let st
  try {
    st = lstatSync(path)
  } catch {
    return false
  }
  if (kind === 'dir' ? !st.isDirectory() : !st.isFile()) return false
  if (typeof process.getuid === 'function' && st.uid !== process.getuid()) return false
  return (st.mode & 0o022) === 0
}

// step runs one stage of the installation; a failure is a CueError that
// names the stage
async function step(what, fn) {
  try {
    return await fn()
  } catch (err) {
    if (err instanceof CueError) throw err
    throw new CueError(`${what}: ${String(err.stderr || err.message).trim()}`)
  }
}

// ensureCue returns the path of a cue binary of CUE_VERSION: CUE_BIN when it
// is set, else "cue" when the PATH of env has exactly that version, else the
// release archive for this machine, checked against its pinned sha256. The
// binary is kept in RUNNER_TEMP (or the temporary directory), in a cache per
// version and platform that only this user can write; when that directory
// is someone else's, the binary goes to a private directory of this run. A
// failure is a CueError. platform and arch stand for the machine in tests.
export async function ensureCue({ env = process.env, fetcher = fetch, platform = process.platform, arch = process.arch } = {}) {
  if (env.CUE_BIN) return env.CUE_BIN
  const local = onPath(env)
  if (local) return local
  const p = cuePlatform(platform, arch)
  if (!p) throw new CueError(`cue ${CUE_VERSION} has no pinned build for ${platform}/${arch}; run the job on Linux or macOS`)
  const base = env.RUNNER_TEMP || tmpdir()
  const cache = join(base, `octolab-cue-${CUE_VERSION}-${p}`)
  const bin = join(cache, 'cue')
  try {
    mkdirSync(cache, { recursive: true, mode: 0o700 })
  } catch {
    // judged below, like a directory someone else made
  }
  const ours = trusted(cache, 'dir')
  if (ours && trusted(bin, 'file')) return bin
  const [os, cpu] = p.split('-')
  const name = `cue_${CUE_VERSION}_${os}_${cpu}.tar.gz`
  const res = await step(`downloading ${name}`, () => fetcher(`https://github.com/cue-lang/cue/releases/download/${CUE_VERSION}/${name}`, { signal: AbortSignal.timeout(120_000) }))
  if (!res.ok) throw new CueError(`downloading ${name}: ${res.status}`)
  const bytes = await step(`downloading ${name}`, async () => Buffer.from(await res.arrayBuffer()))
  const sum = createHash('sha256').update(bytes).digest('hex')
  if (sum !== CUE_SHA256[p]) throw new CueError(`${name}: sha256 ${sum} is not the pinned ${CUE_SHA256[p]}`)
  // processes that download at once (test files run in parallel) each
  // unpack into their own private directory; the binary appears at bin only
  // whole, by an atomic rename, so no one runs a file another is still
  // writing
  const own = await step(`unpacking ${name}`, () => mkdtempSync(join(ours ? cache : base, 'octolab-cue-')))
  let keep = false
  try {
    await step(`unpacking ${name}`, () => {
      const archive = join(own, name)
      writeFileSync(archive, bytes)
      execFileSync('tar', ['-xzf', archive, '-C', own, 'cue'], { stdio: ['ignore', 'ignore', 'pipe'] })
      rmSync(archive, { force: true })
    })
    if (!ours) {
      keep = true
      return join(own, 'cue')
    }
    await step(`caching ${name}`, () => renameSync(join(own, 'cue'), bin))
  } finally {
    if (!keep) rmSync(own, { recursive: true, force: true })
  }
  return bin
}

// cueDir is the directory to put first on PATH for a step that runs cue by
// name, or null when PATH has the pinned cue already.
export function cueDir(bin) {
  return bin === 'cue' ? null : dirname(bin)
}

// cueVet runs `cue vet` with args and returns the lines cue reports, empty
// when the files pass. A cue that cannot run is a CueError, not a problem of
// the files.
export function cueVet(cue, args, { cwd, maxBuffer = 64 << 20 } = {}) {
  try {
    execFileSync(cue, ['vet', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer })
    return []
  } catch (err) {
    if (err.status === undefined || err.status === null) throw new CueError(`running ${cue} vet: ${err.message}`)
    const text = `${err.stderr || ''}${err.stdout || ''}`.trim()
    return text ? text.split('\n') : [`cue vet exited with ${err.status}`]
  }
}

// An entry bundled under dist/scripts or dist/bin reads its shipped schemas.
// Source callers use the same package's schema tree, independent of cwd.
export function schemaDirectory(caller = import.meta.url) {
  const url = typeof HUGS_BUNDLED !== 'undefined' && HUGS_BUNDLED
    ? new URL('../schema/hugs/', caller)
    : new URL('../schema/', import.meta.url)
  return dirname(fileURLToPath(new URL('core.cue', url)))
}

export function schemaFiles(directory) {
  return readdirSync(directory).filter((name) => name.endsWith('.cue')).sort().map((name) => join(directory, name))
}

export function vetFiles(cue, definition, schemas, files, options) {
  if (files.length === 0) return []
  const positional = [...schemas, ...files].map((file) => file.startsWith('-') ? `./${file}` : file)
  return cueVet(cue, ['-c', '-d', definition, ...positional], options)
}
