import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { axes, describe, homepage, projectCard, resolveGuides } from '@octolab/hugs'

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
