// Pure zero-network GitHub repository metadata validation, event envelope
// extraction, workflow identity cross-check, and local file / stdin loader.
// Shared across publisher check commands so every channel validates explicit
// local JSON inputs (event-file or repository-file) identically with zero
// network calls and no silent defaults for missing required fields.

import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

// #Repository of the contract: owner/name.
export const REPOSITORY = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/

// GitHub repository visibility values.
export const VISIBILITIES = ['public', 'private', 'internal']

export class EventInputError extends Error {
  constructor(message) {
    super(message)
    this.name = 'EventInputError'
  }
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

// validateRepository checks the required and optional fields of a GitHub
// repository JSON object strictly: no silent defaults for missing fields.
export function validateRepository(repo, label = 'repository', { requireVisibility = false } = {}) {
  if (!isPlainObject(repo)) throw new EventInputError(`${label}: expected a JSON object`)
  if (typeof repo.id !== 'number' || !Number.isSafeInteger(repo.id) || repo.id <= 0) {
    throw new EventInputError(`${label}: id must be a positive safe integer`)
  }
  if (typeof repo.full_name !== 'string' || !REPOSITORY.test(repo.full_name)) {
    throw new EventInputError(`${label}: full_name must be owner/name`)
  }
  if (repo.topics === undefined) {
    throw new EventInputError(`${label}: topics is required and must be an array of strings`)
  }
  if (!Array.isArray(repo.topics) || !repo.topics.every((t) => typeof t === 'string')) {
    throw new EventInputError(`${label}: topics must be an array of strings`)
  }
  for (const flag of ['is_template', 'archived', 'fork']) {
    if (typeof repo[flag] !== 'boolean') {
      throw new EventInputError(`${label}: ${flag} must be a boolean`)
    }
  }
  for (const field of ['description', 'homepage', 'default_branch']) {
    if (repo[field] !== undefined && repo[field] !== null && typeof repo[field] !== 'string') {
      throw new EventInputError(`${label}: ${field} must be a string or null`)
    }
  }
  if (repo.private !== undefined && typeof repo.private !== 'boolean') {
    throw new EventInputError(`${label}: private must be a boolean`)
  }
  if (repo.visibility === undefined) {
    if (requireVisibility) {
      throw new EventInputError(`${label}: visibility is required and must be one of ${VISIBILITIES.join(', ')}`)
    }
  } else if (typeof repo.visibility !== 'string' || !VISIBILITIES.includes(repo.visibility)) {
    throw new EventInputError(`${label}: visibility must be one of ${VISIBILITIES.join(', ')}`)
  }
  if (repo.license !== undefined && repo.license !== null) {
    if (!isPlainObject(repo.license)) throw new EventInputError(`${label}: license must be an object or null`)
    if (repo.license.spdx_id !== undefined && repo.license.spdx_id !== null && typeof repo.license.spdx_id !== 'string') {
      throw new EventInputError(`${label}: license.spdx_id must be a string or null`)
    }
  }
  if (repo.parent !== undefined && repo.parent !== null) {
    if (!isPlainObject(repo.parent)) throw new EventInputError(`${label}: parent must be an object or null`)
    if (repo.parent.full_name !== undefined && repo.parent.full_name !== null && typeof repo.parent.full_name !== 'string') {
      throw new EventInputError(`${label}: parent.full_name must be a string or null`)
    }
  }
  return repo
}

// repositoryFromEvent extracts and validates .repository from a GitHub Actions
// event payload. Events without .repository (such as schedule) fail clearly
// and point callers to repository-file as the explicit alternative.
export function repositoryFromEvent(payload, label = 'event-file', opts = {}) {
  if (!isPlainObject(payload)) throw new EventInputError(`${label}: expected a JSON object`)
  if (!isPlainObject(payload.repository)) {
    throw new EventInputError(`${label}: event payload has no repository object (events such as schedule omit .repository; pass repository-file instead)`)
  }
  return validateRepository(payload.repository, `${label} (.repository)`, opts)
}

// checkRepositoryIdentity cross-checks a validated repository object against
// workflow / CLI identity inputs (GITHUB_REPOSITORY and GITHUB_REPOSITORY_ID).
// Returns an array of refusal strings (empty when all provided checks pass).
export function checkRepositoryIdentity(repo, { repository, repositoryId } = {}) {
  const refusals = []
  if (repository !== undefined && repository !== null && repository !== '') {
    if (String(repository).toLowerCase() !== repo.full_name.toLowerCase()) {
      refusals.push(`${repo.full_name} does not match repository ${repository}`)
    }
  }
  if (repositoryId !== undefined && repositoryId !== null && repositoryId !== '') {
    const wantId = Number(repositoryId)
    if (!Number.isSafeInteger(wantId) || wantId <= 0 || wantId !== repo.id) {
      refusals.push(`${repo.full_name} has id ${repo.id}, but the workflow runs in repository ${repositoryId}`)
    }
  }
  return refusals
}

function readJsonInput(path, label, { cwd, allowStdin = false, stdin }) {
  let raw
  if (allowStdin && path === '-') {
    try {
      raw = stdin !== undefined ? String(stdin) : readFileSync(0, 'utf8')
    } catch (err) {
      throw new EventInputError(`${label} -: ${err.message}`)
    }
  } else {
    const resolved = resolve(cwd, path)
    try {
      if (!statSync(resolved).isFile()) throw new EventInputError(`${label} ${path}: not a file`)
      raw = readFileSync(resolved, 'utf8')
    } catch (err) {
      if (err instanceof EventInputError) throw err
      throw new EventInputError(`${label} ${path}: ${err.code === 'ENOENT' ? 'no such file' : err.message}`)
    }
  }
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new EventInputError(`${label} ${path}: not valid JSON`)
  }
  if (!isPlainObject(parsed)) throw new EventInputError(`${label} ${path}: expected a JSON object`)
  return parsed
}

// loadRepository loads and validates repository metadata from either
// eventFile (GitHub Actions event payload with .repository) or
// repositoryFile (bare GitHub repository JSON object).
export function loadRepository({
  eventFile = '',
  repositoryFile = '',
  cwd = process.cwd(),
  allowStdin = false,
  stdin,
  requireVisibility = false,
} = {}) {
  const hasEvent = Boolean(eventFile)
  const hasRepo = Boolean(repositoryFile)
  if (hasEvent && hasRepo) throw new EventInputError('event-file and repository-file exclude each other')
  if (!hasEvent && !hasRepo) throw new EventInputError('one of event-file or repository-file is required')
  if (hasEvent) {
    const payload = readJsonInput(eventFile, 'event-file', { cwd, allowStdin, stdin })
    return repositoryFromEvent(payload, `event-file ${eventFile}`, { requireVisibility })
  }
  const payload = readJsonInput(repositoryFile, 'repository-file', { cwd, allowStdin, stdin })
  return validateRepository(payload, `repository-file ${repositoryFile}`, { requireVisibility })
}
