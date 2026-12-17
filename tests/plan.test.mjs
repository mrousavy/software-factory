import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validate, schedule } from '../skills/software-factory/scripts/plan.mjs'

const game = () =>
  JSON.parse(readFileSync(new URL('../skills/software-factory/assets/example.json', import.meta.url)))
const task = (id, fields = {}) => ({
  id,
  title: id,
  milestone: 'One',
  accept: 'Run ' + id,
  writes: [id],
  ...fields,
})
const make = (...tasks) => ({ id: 'trial', repo: 'local', outcome: 'Play a game', tasks })
const live = {
  status: 'active',
  owner: 'team-1',
  host: 'local',
  checkAt: '2026-03-01T10:00:00Z',
  next: 'inspect result',
}
const passed = { status: 'done', evidence: 'rev1 result.txt' }
const blocked = {
  status: 'blocked',
  reason: 'signing pending',
  next: 'check account',
  checkAt: live.checkAt,
}

test('disjoint features start, later proofs open only on the correct inputs', () => {
  const p = game()
  assert.deepEqual(
    schedule(p).proposals.map((t) => t.id),
    ['play', 'pack'],
  )
  Object.assign(p.tasks[0], passed)
  Object.assign(p.tasks[1], passed)
  assert.deepEqual(
    schedule(p).proposals.map((t) => t.id),
    ['review', 'save'],
  )
  for (const t of p.tasks.slice(2, 4)) Object.assign(t, passed)
  assert.deepEqual(schedule(p).proposals, [{ id: 'candidate', host: 'builder', kind: 'work' }])
  for (const t of p.tasks.slice(4)) Object.assign(t, passed)
  assert.equal(schedule(p).state, 'verify-delivery')
})
test('cycles, stale evidence, unsafe paths and missing dependencies fail loudly', () => {
  assert.throws(() => validate(make(task('x', { needs: ['y'] }))), /Missing/)
  assert.throws(() => validate(make(task('x', { needs: ['y'] }), task('y', { needs: ['x'] }))), /cycle/)
  assert.throws(() => validate(make(task('x'), task('x'))), /duplicate/)
  assert.throws(() => validate(make(task('x', { status: 'done' }))), /evidence/)
  assert.throws(() => validate(make(task('x'), task('y', { needs: ['x'], ...passed }))), /unfinished/)
  assert.throws(() => validate({ ...make(task('x'), task('y')), finish: 'y' }), /every planned/)
  for (const a of ['/var', '../file', 'a//b', 'src/*', './test', './', 'src/../file', 'a/', 'C:/x']) {
    assert.throws(() => validate(make(task('x', { writes: [a] }))), /paths/)
  }
})
test('stale or offline owner stays assigned. An independent review can still start', () => {
  const p = make(task('job', live), task('check', { kind: 'review', writes: [] }), task('later'))
  const r = schedule(p, Date.parse(live.checkAt))
  assert.equal(r.state, 'inspect')
  assert.deepEqual(r.inspect, ['job'])
  assert.deepEqual(r.active, ['job'])
  assert.deepEqual(
    r.proposals.map((t) => t.id),
    ['check'],
  )
  assert.equal(r.waiting[0].reason, 'build slots occupied')
  p.hosts = [{ id: 'local', slots: 0 }]
  assert.equal(schedule(p, 0).state, 'inspect')
})
test('never run two writers for the same directory, including on another host', () => {
  const p = make(
    task('a', { ...live, writes: ['Src'] }),
    task('b', { writes: ['src/b'] }),
    task('c', { writes: ['src2'] }),
  )
  p.hosts = [
    { id: 'local', slots: 3 },
    { id: 'remote', slots: 1 },
  ]
  assert.deepEqual(
    schedule(p, 0).proposals.map((t) => t.id),
    ['c'],
  )
  assert.equal(schedule(p, 0).waiting[0].conflictsWith, 'a')
  Object.assign(p.tasks[1], live, { host: 'remote' })
  assert.throws(() => validate(p), /overlap/)
  const q = make(task('all', { writes: ['.'] }), task('file'))
  q.hosts = p.hosts
  assert.equal(schedule(q).proposals.length, 1)
})
test('preserves independent work and makes a total stop detectable', () => {
  const p = make(task('publish', blocked), task('offline'))
  assert.equal(schedule(p, 0).state, 'ready')
  Object.assign(p.tasks[1], passed)
  assert.equal(schedule(p, 0).state, 'stalled')
  assert.equal(schedule(p, Date.parse(live.checkAt)).state, 'inspect')
  assert.equal(schedule(make(task('mobile', { requires: ['ios'] }))).state, 'stalled')
})
test('move only unissued suggestions to keep a specialized host free', () => {
  const p = make(task('base'), task('next', { needs: ['base'] }), task('sign', { requires: ['sign'] }))
  p.hosts = [
    { id: 'mac', slots: 1, capabilities: ['sign'] },
    { id: 'pc', slots: 1, capabilities: ['other'] },
  ]
  assert.deepEqual(
    schedule(p).proposals.map((t) => t.host),
    ['pc', 'mac'],
  )
  assert.deepEqual(
    schedule(p).proposals.map((t) => t.id),
    ['base', 'sign'],
  )
})
test('a late task on a longer dependency chain wins an overlapping path', () => {
  const p = make(
    task('nice', { writes: ['ui'] }),
    task('must', { writes: ['ui/view'] }),
    task('run', { needs: ['must'] }),
  )
  assert.equal(schedule(p).proposals[0].id, 'must')
})
test('hundreds of independent tasks still respect measured host capacity', () => {
  const p = make(...Array.from({ length: 500 }, (_, i) => task('target-' + i)))
  p.hosts = [
    { id: 'a', slots: 6 },
    { id: 'b', slots: 3 },
  ]
  const r = schedule(p)
  assert.equal(r.proposals.filter((t) => t.host === 'a').length, 6)
  assert.equal(r.proposals.filter((t) => t.host === 'b').length, 3)
  assert.equal(r.waiting.length, 491)
})

test('a reopened prerequisite quarantines a live writer without releasing files or blocking unrelated work', () => {
  const p = make(
    task('core', passed),
    task('ui', { ...live, needs: ['core'] }),
    task('other', { writes: ['ui/styles'] }),
    task('ship'),
  )
  p.hosts = [{ id: 'local', slots: 3 }]
  assert.equal(schedule(p, 0).inspect.length, 0)
  p.tasks[0] = task('core')
  const result = schedule(p, 0)
  assert.deepEqual(result.inspect, ['ui'])
  assert.deepEqual(result.quarantine, [{ id: 'ui', needs: ['core'] }])
  assert.deepEqual(
    result.proposals.map((t) => t.id),
    ['core', 'ship'],
  )
  assert.deepEqual(result.waiting, [{ id: 'other', conflictsWith: 'ui' }])
})
