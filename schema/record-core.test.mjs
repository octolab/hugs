import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { axes, DeclarationError, describe, homepage, projectCard, resolveGuides } from '@octolab/hugs'

function comparable({ diagnostics, ...fields }) {
  return { ...fields, diagnostics: diagnostics.map(({ field, class: kind }) => [field, kind]).sort() }
}

const rules = {
  topics: ({ topics, is_template }) => axes(topics, is_template),
  description: (input) => describe(input.description),
  homepage: (input) => homepage(input.homepage),
}

for (const [rule, apply] of Object.entries(rules)) {
  const fixture = JSON.parse(readFileSync(new URL(import.meta.resolve(`@octolab/hugs/fixtures/${rule}.json`)), 'utf8'))
  for (const { name, input, expected } of fixture.cases) {
    test(`${rule}: ${name}`, () => assert.deepEqual(comparable(apply(input)), comparable(expected)))
  }
}

test('a template supplies its README, family series and relative guides', () => {
  const { project, diagnostics } = projectCard({
    topics: ['theme--go-toolkit', 'family--octolab', 'series--typical-go'],
    description: '📦 Build Go tools.',
    homepage: 'https://example.com/site',
    is_template: true,
    license: { spdx_id: 'MIT' },
  }, {
    readme: Buffer.from('# Go Tool\r\n\r\nStart a command-line project.\r\n'),
    guideFile: Buffer.from('{"guides":{"human":"docs/","agent":"docs/agents/"}}'),
  })
  assert.deepEqual(project, {
    kind: 'template', theme: 'go-toolkit', family: 'octolab', status: 'active',
    emoji: '📦', about: 'Build Go tools.', title: 'Go Tool', description: 'Start a command-line project.',
    url: 'https://example.com/site', license: 'MIT', series: 'typical-go',
    guides: { human: 'docs/', agent: 'docs/agents/' },
  })
  assert.deepEqual(diagnostics, [])
  assert.deepEqual(resolveGuides(project), {
    human: 'https://example.com/site/docs/', agent: 'https://example.com/site/docs/agents/',
  })
})

test('the package exports the contract used by builders', () => {
  for (const name of ['core', 'schema', 'brew', 'changelog', 'install', 'skills', 'vanity']) {
    const spec = import.meta.resolve(`@octolab/hugs/schema/${name}.cue`)
    assert.match(readFileSync(new URL(spec), 'utf8'), /^package hugs$/m)
  }
})

test('README text and decoded Git bytes carry the same fields', () => {
  const repo = { topics: ['kind--app', 'theme--productivity'], fork: true, parent: { full_name: 'acme/parent' } }
  const text = '# Controller\n\nRun the workflow.\n'
  const fromText = projectCard(repo, { readme: text })
  const fromGit = projectCard(repo, { readme: Buffer.from('\ufeff' + text.replaceAll('\n', '\r\n')) })
  assert.deepEqual(fromText, fromGit)
  assert.equal(fromText.project.title, 'Controller')
  assert.equal(fromText.project.description, 'Run the workflow.')
  assert.ok(!Object.hasOwn(fromText.project, 'fork'))
  const absent = projectCard(repo)
  assert.equal(absent.project.title, null)
  assert.equal(absent.project.description, null)
  assert.deepEqual(absent.diagnostics.slice(-2).map(({ field, code }) => [field, code]), [
    ['project.title', 'no-readme'], ['project.description', 'no-readme'],
  ])
})

test('kind and topic conflicts have distinct diagnostics even when CUE would accept their null values', () => {
  const template = projectCard({ is_template: true, topics: ['theme--platform'] })
  assert.equal(template.project.kind, 'template')
  assert.ok(!template.diagnostics.some(({ field }) => field === 'project.kind'))

  const conflicted = projectCard({ is_template: true, topics: ['kind--service', 'theme--platform', 'family--lab', 'family--other'] })
  assert.equal(conflicted.project.kind, null)
  assert.equal(conflicted.project.family, null)
  assert.deepEqual(conflicted.diagnostics.slice(0, 2), [
    { field: 'project.kind', class: 'form-error', code: 'kind-against-template-flag', detail: 'service' },
    { field: 'project.family', class: 'form-error', code: 'multiple-values', detail: 'lab, other' },
  ])
})

test('a preview reports a guide declaration error and a publish refuses the same data', () => {
  const guideFile = Buffer.from('{"guides":{"human":"../private"}}')
  const repo = { topics: ['theme--platform', 'family--lab', 'series--starters'], homepage: 'https://example.org/' }
  const preview = projectCard(repo, { previewGuide: () => guideFile })
  assert.ok(!Object.hasOwn(preview.project, 'series'))
  assert.ok(!Object.hasOwn(preview.project, 'guides'))
  assert.deepEqual(preview.diagnostics.at(-1), {
    field: 'project.guides', class: 'form-error', code: 'invalid-declaration',
    detail: '.github/hugs.json: expected simple relative human and/or agent guide paths',
  })
  assert.throws(() => projectCard(repo, { guideFile }), {
    name: 'DeclarationError', field: 'project.guides', message: /expected simple relative/,
  })

  const noFamily = { ...repo, topics: ['series--starters'] }
  assert.equal(projectCard(noFamily, { previewGuide: () => undefined }).diagnostics.at(-1).field, 'project.series')
  assert.throws(() => projectCard(noFamily), {
    name: 'DeclarationError', field: 'project.series', message: /project.series needs one/,
  })
})

test('a preview propagates reader failures and rejects conflicting guide inputs', () => {
  for (const error of [new Error('cannot read guide'), new TypeError('failed'), 'no guide reader']) {
    assert.throws(() => projectCard({}, { previewGuide: () => { throw error } }), (thrown) => thrown === error)
  }
  assert.throws(() => projectCard({}, { previewGuide: () => null }), { name: 'TypeError', message: /must contain bytes/ })
  assert.throws(() => projectCard({}, { previewGuide: null }), { name: 'TypeError', message: /must be a function/ })
  assert.throws(() => projectCard({}, {
    guideFile: Buffer.alloc(0), previewGuide: () => assert.fail('conflicting input should stop before reading'),
  }), { name: 'TypeError', message: /pass either guideFile or previewGuide/ })
})

test('malformed UTF-8 and oversized guide bytes are declaration errors', () => {
  for (const guideFile of [Uint8Array.of(0xff), new ArrayBuffer(4097)]) {
    assert.throws(() => projectCard({}, { guideFile }), (error) => (
      error instanceof DeclarationError && error.field === 'project.guides'
    ))
  }
})
