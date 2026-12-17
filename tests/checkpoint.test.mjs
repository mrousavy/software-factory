import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const run = promisify(execFile)
const cli = fileURLToPath(new URL('../skills/software-factory/scripts/checkpoint.mjs', import.meta.url))
const example = fileURLToPath(new URL('../skills/software-factory/assets/example.json', import.meta.url))
function session(t) {
  const dir = mkdtempSync(join(tmpdir(), 'factory-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const save = async (...args) => JSON.parse((await run(process.execPath, [cli, dir, ...args])).stdout)
  return { dir, save }
}
test('duplicate wakeups cannot both publish a reservation, restart recovers the winner', async (t) => {
  const { dir, save } = session(t)
  const initial = await save(example, '0', 'Received brief')
  const a = JSON.parse(readFileSync(initial.file))
  const jobs = ['a', 'b'].map((owner) => {
    const file = join(dir, owner + '.json')
    Object.assign(a.tasks[0], {
      status: 'active',
      owner,
      host: 'worker',
      checkAt: '2026-03-05T00:00:00Z',
      next: 'check process',
    })
    writeFileSync(file, JSON.stringify(a))
    return save(file, '1', owner)
  })
  const results = await Promise.allSettled(jobs)
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  assert.match(results.find((r) => r.status === 'rejected').reason.stderr, /reconcile/)
  const recovered = await save()
  assert.equal(recovered.number, 2)
  assert.equal(JSON.parse(readFileSync(recovered.file)).tasks[0].owner, recovered.event)
  assert.deepEqual(recovered.active, ['play'])
  assert.deepEqual(
    recovered.proposals.map((r) => r.id),
    ['pack'],
  )
  assert.equal(JSON.parse(readFileSync(initial.file)).tasks[0].status, undefined)
})
test('invalid attempts, older input and a different project cannot replace a checkpoint', async (t) => {
  const { dir, save } = session(t)
  const initial = await save(example, '0', 'Create')
  const p = JSON.parse(readFileSync(initial.file))
  const file = join(dir, 'change.json')
  writeFileSync(file, JSON.stringify({ ...p, id: 'other' }))
  await assert.rejects(save(file, '1', 'Replace'), /Wrong project/)
  writeFileSync(file, JSON.stringify({ ...p, tasks: [] }))
  await assert.rejects(save(file, '1', 'Remove'), /Expected one/)
  await assert.rejects(save(example, '1', 'Stale'), /latest numbered/)
  assert.equal((await save()).number, 1)
})

test('a replaced checkpoint with a reused number rejects drafts from its predecessor', async (t) => {
  const { dir, save } = session(t)
  const one = await save(example, '0', 'Initial')
  const old = await save(one.file, '1', 'First run')
  const stale = join(dir, 'old-draft.json')
  writeFileSync(stale, readFileSync(old.file))
  rmSync(old.file)
  const restored = await save(one.file, '1', 'After restore')
  assert.notEqual(old.id, restored.id)
  await assert.rejects(save(stale, '2', 'Old wake'), /latest numbered/)
  assert.equal((await save()).id, restored.id)
})

test('repair cannot clear quarantine for a job still using the old input', async (t) => {
  const { dir, save } = session(t)
  const file = join(dir, 'draft.json')
  let state = JSON.parse(readFileSync(example))
  async function snapshot(note) {
    writeFileSync(file, JSON.stringify(state))
    const result = await save(file, String(state._checkpoint?.number ?? 0), note)
    state = JSON.parse(readFileSync(result.file))
    return result
  }
  Object.assign(state.tasks[0], { status: 'done', evidence: 'v1' })
  Object.assign(state.tasks[2], {
    status: 'active',
    owner: 'save-1',
    host: 'worker',
    next: 'check the run',
    checkAt: '2099-12-01T10:00:00Z',
  })
  await snapshot('Start save against v1')
  state.tasks[0].status = 'todo'
  await snapshot('Reopen board')
  Object.assign(state.tasks[0], { status: 'done', evidence: 'v2' })
  state._checkpoint.quarantine = []
  const repaired = await snapshot('Fresh board')
  assert.deepEqual(repaired.inspect, ['save'])
  assert.deepEqual((await save()).quarantine, [{ id: 'save', needs: ['play'] }])
  state.tasks[2].owner = 'save-2'
  await assert.rejects(snapshot('Change owner'), /reset before transferring/)
  Object.assign(state.tasks[2], { status: 'done', evidence: 'obsolete' })
  await assert.rejects(snapshot('Accept obsolete result'), /quarantined/)
  state.tasks[2].status = 'todo'
  const reset = await snapshot('Saved diff after process exited')
  assert.deepEqual(reset.quarantine, [])
  assert.ok(reset.proposals.some((t) => t.id === 'save'))
})
