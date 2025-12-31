import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

// A publisher tests its checked-in workflow and composite together.
export function checkHugsWiring(root, { example, showcase, extra = [] }) {
  const read = path => readFileSync(new URL(path, root), 'utf8')
  const wrapper = read('.github/actions/hugs/action.yml')
  const workflow = read('.github/workflows/hugs.yml')
  const ci = read('.github/workflows/ci.yml')
  assert.equal([...wrapper.matchAll(/^    - uses: octolab\/hugs@[a-f0-9]{40} # v\d+\.\d+\.\d+$/gm)].length, 1)
  assert.equal([...wrapper.matchAll(/^    - uses: /gm)].length, 1)
  assert.ok(wrapper.includes('        root: ' + example + '\n'))
  assert.match(wrapper, /command:\n    description: .*\n    default: check/)
  assert.match(ci, /uses: \.\/\.github\/actions\/hugs\s*(?:\n|$)/)
  assert.match(workflow, /workflow_run:\n    workflows: \[ ci \]\n    types: \[ completed \]/)
  assert.ok(!existsSync(new URL('.github/scripts/hugs.mjs', root)))

  for (const input of ['command', 'phase', 'target', 'plan', 'artifact', 'candidate', 'created', 'showcase']) {
    assert.ok(wrapper.includes('        ' + input + ': ${{ inputs.' + input + ' }}\n'), input)
  }
  for (const output of ['target', 'changed', 'candidate', 'created']) {
    assert.ok(wrapper.includes('    value: ${{ steps.hugs.outputs.' + output + ' }}\n'), output)
  }

  const job = name => workflow.split('\n  ' + name + ':\n')[1].split(/\n  [a-z]+:\n/)[0]
  for (const [phase, name] of Object.entries({ inspect: 'prepare', build: 'prepare', sign: 'sign', attach: 'attach', clean: 'clean' })) {
    const body = job(name)
    assert.match(body, /ref: '\$\{\{ github\.sha \}\}', persist-credentials: false/)
    assert.match(body, new RegExp('uses: \\.\\/\\.github\\/actions\\/hugs[\\s\\S]*?command: sync\\n          phase: ' + phase + '\\n'))
    assert.equal(body.includes('contents: write'), name !== 'prepare')
  }
  const prepare = job('prepare')
  assert.ok(prepare.includes('          showcase: ' + showcase + '\n'))
  assert.match(prepare, /target: \$\{\{ steps\.inspect\.outputs\.target \}\}/)
  const build = prepare.match(/^          phase: build\n((?:^          .+\n)+)/m)?.[1]
  const upload = prepare.match(/^      - id: plan\n        uses: actions\/upload-artifact@[^\n]+\n((?:^        .+\n)+)/m)?.[1]
  const buildPlan = build?.match(/^          plan: (.+)$/m)?.[1]
  const uploadPath = upload?.match(/^          path: (.+)$/m)?.[1]
  assert.equal(buildPlan, '${{ runner.temp }}/plan.json')
  assert.equal(uploadPath, buildPlan)
  assert.match(prepare, /changed: \$\{\{ steps\.inspect\.outputs\.changed \}\}/)
  assert.match(prepare, /artifact: \$\{\{ steps\.plan\.outputs\.artifact-id \}\}/)
  if (extra.length) {
    assert.ok(wrapper.includes('        replay-extra: ${{ inputs.replay-extra }}\n'))
    assert.ok(prepare.includes('          replay-extra: |\n' + extra.map(path => '            ' + path + '\n').join('')))
  } else {
    assert.doesNotMatch(prepare, /replay-extra:/)
  }
  assert.match(job('sign'), /artifact: \$\{\{ needs\.prepare\.outputs\.artifact \}\}/)
  assert.match(job('verify'), /contents: read\n    uses: \.\/\.github\/workflows\/ci\.yml\n    with:\n      ref: \$\{\{ needs\.sign\.outputs\.candidate \}\}/)
  assert.doesNotMatch(workflow, /^  advance:|^ +phase: advance$/m)
  assert.match(prepare, /github\.event\.workflow_run\.actor\.login == 'dependabot\[bot\]'/)
  const attach = job('attach')
  assert.match(attach, /needs: \[ prepare, sign, verify \]/)
  assert.match(attach, /needs\.prepare\.outputs\.changed == 'true'/)
  assert.match(attach, /needs\.verify\.result == 'success'/)
  assert.match(attach, /candidate: \$\{\{ needs\.sign\.outputs\.candidate \}\}/)
  assert.match(attach, /created: \$\{\{ needs\.sign\.outputs\.created \}\}/)
  assert.match(job('clean'), /needs: \[ sign, attach \]/)
  assert.match(job('clean'), /always\(\) && needs\.sign\.outputs\.created != ''/)
}
