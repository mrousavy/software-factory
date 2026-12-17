import { test } from 'node:test'
import assert from 'node:assert/strict'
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
