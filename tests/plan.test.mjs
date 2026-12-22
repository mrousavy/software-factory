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

// The manual is required at release. The next thing a user needs to see is a saved board.
function delivery() {
  const plan = make(
    task('copy'),
    task('translate', { needs: ['copy'] }),
    task('typeset', { needs: ['translate'] }),
    task('book', { needs: ['typeset'] }),
    task('board'),
    task('save', { needs: ['board'] }),
    task('resume', { kind: 'verify', writes: [], needs: ['save'] }),
    task('install', { kind: 'verify', writes: [], needs: ['book', 'resume'] }),
  )
  return { ...plan, finish: 'install', nextProof: 'resume' }
}

test('the next user check gets the only slot ahead of a longer chain', () => {
  const p = delivery()
  assert.equal(schedule(p).proposals[0].id, 'board')
  assert.deepEqual(schedule(p).proof, { id: 'resume', state: 'ready' })
  delete p.nextProof
  assert.equal(schedule(p).proposals[0].id, 'copy')
  assert.equal('proof' in schedule(p), false)
})

test('prioritize a proof without dropping unrelated reviews or work on another host', () => {
  const p = delivery()
  p.hosts = [{ id: 'mac', slots: 1 }, { id: 'pc', slots: 1 }]
  p.tasks[1].needs = []
  p.tasks[1].kind = 'review'
  p.tasks[1].writes = []
  p.tasks.at(-1).needs.push('copy')
  p.tasks[4].requires = ['play']
  p.hosts[1].capabilities = ['play']
  const r = schedule(p)
  assert.deepEqual(r.proposals.map((t) => t.id), ['board', 'translate', 'copy'])
  assert.equal(r.proposals[0].host, 'pc')
  assert.equal(r.proposals[2].host, 'mac')
})

test('unrelated work cannot mask a blocked proof or displace its live owner', () => {
  const p = delivery()
  Object.assign(p.tasks[4], blocked)
  const r = schedule(p, 0)
  assert.equal(r.state, 'ready')
  assert.deepEqual(r.proof, { id: 'resume', state: 'waiting', on: ['board'] })
  Object.assign(p.tasks[0], live)
  const busy = schedule(p, 0)
  assert.equal(busy.state, 'active')
  assert.deepEqual(busy.proof, r.proof)
  p.tasks[4] = task('board')
  const occupied = schedule(p, 0)
  assert.deepEqual(occupied.proof, r.proof)
  assert.deepEqual(occupied.active, ['copy'])
  assert.equal(occupied.waiting.find((t) => t.id === 'board').reason, 'build slots occupied')
})

test('the proof distinguishes healthy work, due inspection and a passed check from final delivery', () => {
  const p = delivery()
  Object.assign(p.tasks[4], live)
  const when = Date.parse(live.checkAt)
  assert.equal(schedule(p, when - 1).proof.state, 'active')
  assert.equal(schedule(p, when).proof.state, 'inspect')
  Object.assign(p.tasks[4], passed)
  Object.assign(p.tasks[5], passed)
  Object.assign(p.tasks[6], passed)
  const r = schedule(p)
  assert.equal(r.proof.state, 'done')
  assert.equal(r.state, 'ready')
  assert.equal(r.proposals[0].id, 'copy')
})

test('a quarantined proof requires inspection even before its next scheduled check', () => {
  const p = delivery()
  Object.assign(p.tasks[5], live)
  const r = schedule(p, 0)
  assert.equal(r.proof.state, 'inspect')
  assert.deepEqual(r.quarantine, [{ id: 'save', needs: ['board'] }])
})

test('a proof must exist and cannot hide a disconnected final check', () => {
  const p = delivery()
  assert.throws(() => validate({ ...p, nextProof: 'ghost' }), /nextProof/)
  p.tasks.at(-1).needs = ['book']
  assert.throws(() => validate(p), /every planned/)
})
