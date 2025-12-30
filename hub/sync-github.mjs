import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

export const MAX_PLAN = 32 * 1024 * 1024
const MAX_ARCHIVE = 16 * 1024 * 1024

export function syncClient(env) {
  const api = (env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '')
  assert.ok(env.GITHUB_TOKEN, 'sync requires a GitHub API token')
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: 'Bearer ' + env.GITHUB_TOKEN,
    'X-GitHub-Api-Version': '2022-11-28',
  }
  async function send(url, method, data) {
    return fetch(url, {
      method, redirect: 'manual', signal: AbortSignal.timeout(60_000),
      headers: data ? { ...headers, 'Content-Type': 'application/json' } : headers,
      body: data && JSON.stringify(data),
    })
  }
  return {
    async rest(method, path, data) {
      const response = await send(api + path, method, data)
      if (response.status === 404 && method === 'GET') return null
      assert.ok(response.ok, `${method} ${path}: GitHub returned ${response.status}`)
      return response.status === 204 ? null : response.json()
    },
    async graphql(query, variables) {
      const response = await send(env.GITHUB_GRAPHQL_URL || api + '/graphql', 'POST', { query, variables })
      assert.ok(response.ok, `GitHub GraphQL write failed: GitHub returned ${response.status}`)
      const result = await response.json()
      assert.ok(!result.errors?.length, `GitHub GraphQL write failed: ${JSON.stringify(result.errors)}`)
      return result.data
    },
    async archive(path) {
      const response = await send(api + path, 'GET')
      assert.equal(response.status, 302, 'expected an artifact download redirect')
      const url = new URL(response.headers.get('location'))
      assert.equal(url.protocol, 'https:', 'artifact storage must use HTTPS')
      // The storage request carries no GitHub credentials.
      const storage = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(60_000) })
      assert.ok(storage.ok, `artifact storage returned ${storage.status}`)
      const chunks = []
      let size = 0
      for await (const chunk of storage.body) {
        size += chunk.length
        assert.ok(size <= MAX_ARCHIVE, 'artifact exceeds the download limit')
        chunks.push(chunk)
      }
      return Buffer.concat(chunks)
    },
  }
}

export async function readPlan(api, context, id) {
  assert.match(id, /^[1-9][0-9]*$/, 'expected a numeric artifact ID')
  const { repository, run, attempt, base, head, target } = context
  const path = `/repos/${repository}/actions/artifacts/${id}`
  const artifact = await api.rest('GET', path)
  assert.ok(artifact && String(artifact.id) === id && artifact.expired === false &&
    artifact.name === `hugs-${attempt}` && String(artifact.workflow_run?.id) === run &&
    artifact.workflow_run?.head_sha === base && artifact.size_in_bytes > 0 &&
    artifact.size_in_bytes <= MAX_ARCHIVE,
  'expected an artifact from this workflow attempt; rerun all jobs to build a fresh artifact')
  assert.match(artifact.digest, /^sha256:[a-f0-9]{64}$/, 'missing artifact digest')
  const archive = await api.archive(path + '/zip')
  const digest = 'sha256:' + createHash('sha256').update(archive).digest('hex')
  assert.equal(digest, artifact.digest, 'artifact digest mismatch')
  const directory = mkdtempSync(join(tmpdir(), 'hugs-plan-'))
  try {
    const file = join(directory, 'plan.zip')
    writeFileSync(file, archive)
    const unzip = flags => execFileSync('unzip', [flags, file], { encoding: 'utf8', maxBuffer: MAX_PLAN })
    assert.equal(unzip('-Z1'), 'plan.json\n', 'expected only plan.json in the artifact')
    const plan = JSON.parse(unzip('-p'))
    assert.deepEqual(plan.update, { run, attempt, base, head, target }, 'artifact was built for a different update')
    return plan
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}
