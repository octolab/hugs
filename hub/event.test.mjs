import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import {
  checkRepositoryIdentity,
  EventInputError,
  loadRepository,
  REPOSITORY,
  repositoryFromEvent,
  validateRepository,
  VISIBILITIES,
} from '@octolab/hugs/event'

const baseRepo = () => ({
  id: 420123456,
  full_name: 'acme/rocket',
  description: '🚀 Launch rockets.',
  homepage: 'https://rocket.acme.example/',
  topics: ['kind--cli', 'theme--dev-workflow'],
  is_template: false,
  archived: false,
  fork: false,
  private: false,
  visibility: 'public',
  default_branch: 'main',
  license: { spdx_id: 'MIT' },
  parent: null,
})

test('validateRepository accepts valid bare repository objects and empty topics array', () => {
  const full = baseRepo()
  assert.equal(validateRepository(full), full)

  const minimal = {
    id: 1,
    full_name: 'acme/tool.v2',
    topics: [],
    is_template: true,
    archived: false,
    fork: false,
  }
  assert.equal(validateRepository(minimal), minimal)

  const nullable = {
    ...minimal,
    description: null,
    homepage: null,
    default_branch: null,
    license: null,
    parent: null,
  }
  assert.equal(validateRepository(nullable), nullable)
  assert.deepEqual(VISIBILITIES, ['public', 'private', 'internal'])
  assert.ok(REPOSITORY.test('acme/rocket'))
})

test('validateRepository distinguishes missing topics from an empty array and rejects invalid types', () => {
  const withoutTopics = baseRepo()
  delete withoutTopics.topics
  assert.throws(
    () => validateRepository(withoutTopics, 'repo'),
    (err) => err instanceof EventInputError && err.name === 'EventInputError' && /topics is required/.test(err.message),
  )

  const badCases = [
    [null, /expected a JSON object/],
    [[], /expected a JSON object/],
    [{ ...baseRepo(), id: 0 }, /id must be a positive safe integer/],
    [{ ...baseRepo(), id: -5 }, /id must be a positive safe integer/],
    [{ ...baseRepo(), id: 1.5 }, /id must be a positive safe integer/],
    [{ ...baseRepo(), id: '42' }, /id must be a positive safe integer/],
    [{ ...baseRepo(), id: Number.MAX_SAFE_INTEGER + 1 }, /id must be a positive safe integer/],
    [{ ...baseRepo(), full_name: 'not-a-repo' }, /full_name must be owner\/name/],
    [{ ...baseRepo(), full_name: 'a/b/c' }, /full_name must be owner\/name/],
    [{ ...baseRepo(), topics: 'kind--cli' }, /topics must be an array of strings/],
    [{ ...baseRepo(), topics: ['kind--cli', 123] }, /topics must be an array of strings/],
    [{ ...baseRepo(), is_template: 'false' }, /is_template must be a boolean/],
    [{ ...baseRepo(), archived: 0 }, /archived must be a boolean/],
    [{ ...baseRepo(), fork: undefined }, /fork must be a boolean/],
    [{ ...baseRepo(), description: 42 }, /description must be a string or null/],
    [{ ...baseRepo(), homepage: true }, /homepage must be a string or null/],
    [{ ...baseRepo(), default_branch: 123 }, /default_branch must be a string or null/],
    [{ ...baseRepo(), private: 'false' }, /private must be a boolean/],
    [{ ...baseRepo(), license: 'MIT' }, /license must be an object or null/],
    [{ ...baseRepo(), license: [] }, /license must be an object or null/],
    [{ ...baseRepo(), license: { spdx_id: 123 } }, /license\.spdx_id must be a string or null/],
    [{ ...baseRepo(), parent: 'acme/parent' }, /parent must be an object or null/],
    [{ ...baseRepo(), parent: [] }, /parent must be an object or null/],
    [{ ...baseRepo(), parent: { full_name: 99 } }, /parent\.full_name must be a string or null/],
  ]

  for (const [input, pattern] of badCases) {
    assert.throws(
      () => validateRepository(input, 'fixture'),
      (err) => err instanceof EventInputError && pattern.test(err.message),
      `expected failure matching ${pattern}`,
    )
  }
})

test('validateRepository validates visibility optionally or as required', () => {
  for (const visibility of ['public', 'private', 'internal']) {
    const repo = { ...baseRepo(), visibility }
    assert.equal(validateRepository(repo, 'repo', { requireVisibility: true }), repo)
  }

  const noVis = baseRepo()
  delete noVis.visibility
  assert.equal(validateRepository(noVis), noVis)
  assert.throws(
    () => validateRepository(noVis, 'repo', { requireVisibility: true }),
    (err) => err instanceof EventInputError && /visibility is required/.test(err.message),
  )

  for (const bad of [null, '', 'secret', 123, true]) {
    assert.throws(
      () => validateRepository({ ...baseRepo(), visibility: bad }),
      (err) => err instanceof EventInputError && /visibility must be one of public, private, internal/.test(err.message),
    )
  }
})

test('repositoryFromEvent extracts .repository from PR, push, workflow_dispatch, and fork event payloads', () => {
  const prEvent = { action: 'opened', number: 12, pull_request: { head: { ref: 'feat/x' } }, repository: baseRepo() }
  assert.equal(repositoryFromEvent(prEvent), prEvent.repository)

  const pushEvent = { ref: 'refs/heads/main', before: '0'.repeat(40), after: 'a'.repeat(40), repository: baseRepo() }
  assert.equal(repositoryFromEvent(pushEvent), pushEvent.repository)

  const dispatchEvent = { inputs: { dry_run: 'true' }, ref: 'refs/heads/main', repository: baseRepo() }
  assert.equal(repositoryFromEvent(dispatchEvent), dispatchEvent.repository)

  const forkEvent = {
    action: 'synchronize',
    repository: { ...baseRepo(), fork: true, parent: { full_name: 'upstream/rocket' } },
  }
  assert.equal(repositoryFromEvent(forkEvent).parent.full_name, 'upstream/rocket')

  const noVisEvent = { ref: 'refs/heads/main', repository: { ...baseRepo(), visibility: undefined } }
  assert.throws(
    () => repositoryFromEvent(noVisEvent, 'event.json', { requireVisibility: true }),
    (err) => err instanceof EventInputError && /event\.json \(\.repository\): visibility is required/.test(err.message),
  )
})

test('repositoryFromEvent refuses schedule and other payloads missing .repository with guidance to repository-file', () => {
  const scheduleEvent = { schedule: '0 0 * * *' }
  assert.throws(
    () => repositoryFromEvent(scheduleEvent, 'event-file schedule.json'),
    (err) => (
      err instanceof EventInputError
      && /no repository object/.test(err.message)
      && /schedule/.test(err.message)
      && /repository-file/.test(err.message)
    ),
  )

  for (const invalid of [null, [], { repository: null }, { repository: [] }]) {
    assert.throws(
      () => repositoryFromEvent(invalid),
      (err) => err instanceof EventInputError,
    )
  }
})

test('checkRepositoryIdentity matches case-insensitively and reports repository and id mismatches', () => {
  const repo = baseRepo()
  assert.deepEqual(checkRepositoryIdentity(repo), [])
  assert.deepEqual(checkRepositoryIdentity(repo, { repository: 'ACME/Rocket', repositoryId: '420123456' }), [])
  assert.deepEqual(checkRepositoryIdentity(repo, { repository: 'acme/rocket', repositoryId: 420123456 }), [])
  assert.deepEqual(checkRepositoryIdentity(repo, { repository: '', repositoryId: '' }), [])

  assert.deepEqual(
    checkRepositoryIdentity(repo, { repository: 'other/rocket' }),
    ['acme/rocket does not match repository other/rocket'],
  )
  assert.deepEqual(
    checkRepositoryIdentity(repo, { repositoryId: '999' }),
    ['acme/rocket has id 420123456, but the workflow runs in repository 999'],
  )
  assert.deepEqual(
    checkRepositoryIdentity(repo, { repositoryId: 'not-a-number' }),
    ['acme/rocket has id 420123456, but the workflow runs in repository not-a-number'],
  )
  assert.deepEqual(
    checkRepositoryIdentity(repo, { repository: 'other/rocket', repositoryId: '999' }),
    [
      'acme/rocket does not match repository other/rocket',
      'acme/rocket has id 420123456, but the workflow runs in repository 999',
    ],
  )
})

test('loadRepository reads event-file, repository-file, and stdin with strict validation', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hugs-event-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  const repo = baseRepo()
  writeFileSync(join(dir, 'event.json'), JSON.stringify({ action: 'opened', repository: repo }))
  writeFileSync(join(dir, 'repo.json'), JSON.stringify(repo))
  writeFileSync(join(dir, 'schedule.json'), JSON.stringify({ schedule: '0 0 * * *' }))
  writeFileSync(join(dir, 'broken.json'), '{not-json')
  writeFileSync(join(dir, 'array.json'), '[1, 2, 3]')
  mkdirSync(join(dir, 'subdir'))

  assert.deepEqual(loadRepository({ eventFile: 'event.json', cwd: dir }), repo)
  assert.deepEqual(loadRepository({ repositoryFile: 'repo.json', cwd: dir, requireVisibility: true }), repo)

  // stdin '-' support when allowStdin is enabled
  assert.deepEqual(
    loadRepository({ eventFile: '-', allowStdin: true, stdin: JSON.stringify({ repository: repo }) }),
    repo,
  )
  assert.deepEqual(
    loadRepository({ repositoryFile: '-', allowStdin: true, stdin: JSON.stringify(repo) }),
    repo,
  )
  // '-' is treated as a literal filename when allowStdin is false
  assert.throws(
    () => loadRepository({ repositoryFile: '-', cwd: dir, allowStdin: false }),
    (err) => err instanceof EventInputError && /no such file/.test(err.message),
  )

  // mutual exclusion & required input
  assert.throws(
    () => loadRepository({}),
    (err) => err instanceof EventInputError && /one of event-file or repository-file is required/.test(err.message),
  )
  assert.throws(
    () => loadRepository({ eventFile: 'event.json', repositoryFile: 'repo.json', cwd: dir }),
    (err) => err instanceof EventInputError && /exclude each other/.test(err.message),
  )

  // schedule event file, broken JSON, non-object JSON, missing file, directory
  assert.throws(
    () => loadRepository({ eventFile: 'schedule.json', cwd: dir }),
    (err) => err instanceof EventInputError && /no repository object/.test(err.message) && /repository-file/.test(err.message),
  )
  assert.throws(
    () => loadRepository({ repositoryFile: 'broken.json', cwd: dir }),
    (err) => err instanceof EventInputError && /not valid JSON/.test(err.message),
  )
  assert.throws(
    () => loadRepository({ repositoryFile: 'array.json', cwd: dir }),
    (err) => err instanceof EventInputError && /expected a JSON object/.test(err.message),
  )
  assert.throws(
    () => loadRepository({ repositoryFile: 'missing.json', cwd: dir }),
    (err) => err instanceof EventInputError && /no such file/.test(err.message),
  )
  assert.throws(
    () => loadRepository({ repositoryFile: 'subdir', cwd: dir }),
    (err) => err instanceof EventInputError && /not a file/.test(err.message),
  )
})
