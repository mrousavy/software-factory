import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compare } from '../skills/software-factory/scripts/compare.mjs'

test('more total passes do not hide missing cases, skips or breakage', () => {
  const report = compare(
    { revision: 'one', cases: { launch: 'pass', save: 'pass', resume: 'pass', ios: 'skip' } },
    {
      revision: 'two',
      cases: { launch: 'fail', save: 'skip', a: 'pass', b: 'pass', c: 'pass', d: 'pass', ios: 'skip' },
    },
  )
  assert.deepEqual(report.lost, [
    { id: 'launch', status: 'fail' },
    { id: 'save', status: 'skip' },
    { id: 'resume', status: 'missing' },
  ])
  assert.deepEqual(report.gained, ['a', 'b', 'c', 'd'])
  assert.deepEqual(report.unresolved, [{ id: 'ios', status: 'skip' }])
})
test('command failures and empty reports cannot be counted as successful comparisons', () => {
  const good = { revision: 'a', cases: { build: 'pass' } }
  for (const cases of [{}, { test: 'typo' }, ['pass'], null]) {
    assert.throws(() => compare(good, { revision: 'b', cases }))
  }
  assert.deepEqual(compare(good, good).lost, [])
})

test('a release needs every required consumer, even one missing from both reports', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'factory-compare-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const script = fileURLToPath(new URL('../skills/software-factory/scripts/compare.mjs', import.meta.url))
  const save = (file, value) => writeFileSync(join(dir, file), JSON.stringify(value))
  save('before', { revision: 'v1', cases: { cli: 'pass', install: 'fail', offline: 'skip' } })
  save('after', { revision: 'v2', cases: { cli: 'pass', new: 'pass', install: 'skip', offline: 'fail' } })
  save('required', ['install', 'offline', 'ios'])
  const run = (...args) =>
    spawnSync(process.execPath, [script, 'before', 'after', ...args], { cwd: dir, encoding: 'utf8' })
  assert.equal(run().status, 0)
  const result = run('--require', 'required')
  assert.equal(result.status, 1, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout).unmet, [
    { id: 'install', status: 'skip' },
    { id: 'offline', status: 'fail' },
    { id: 'ios', status: 'missing' },
  ])
  save('after', { revision: 'v3', cases: { cli: 'pass', install: 'pass', offline: 'pass', ios: 'pass', other: 'fail' } })
  assert.equal(run('--require', 'required').status, 0)
  save('after', { revision: 'v4', cases: { install: 'pass', offline: 'pass', ios: 'pass' } })
  const regression = run('--require', 'required')
  assert.equal(regression.status, 1)
  assert.deepEqual(JSON.parse(regression.stdout).lost, [{ id: 'cli', status: 'missing' }])
  assert.equal(run('--require').status, 2)
  assert.equal(run('--unknown', 'required').status, 2)
})

test('a malformed required list cannot silently turn release checks off', () => {
  const report = { revision: 'v1', cases: { cli: 'pass' } }
  for (const ids of [null, {}, [], ['cli', 'cli'], ['cli', '  '], [1]]) {
    assert.throws(() => compare(report, report, ids), /required/i)
  }
})
