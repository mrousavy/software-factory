import { randomUUID } from 'node:crypto'
import { linkSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { schedule } from './plan.mjs'

const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const stale = 'Another checkpoint exists. Read the latest plan and reconcile before dispatch.'
function preserveReservations(previous, plan) {
  const tasks = new Map(plan.tasks.map((t) => [t.id, t]))
  for (const old of previous.tasks.filter((t) => t.status === 'active')) {
    const next = tasks.get(old.id)
    if (!next) throw new Error('Release active task before removing ' + old.id)
    if (
      next.status === 'active' &&
      (next.host !== old.host ||
        next.owner !== old.owner ||
        old.writes?.some((path) => !next.writes?.includes(path)))
    ) {
      throw new Error('Verify exit and reset before transferring ' + old.id)
    }
    if (next.status === 'done' && previous._checkpoint.quarantine.some((q) => q.id === old.id)) {
      throw new Error('Cannot accept quarantined attempt ' + old.id)
    }
  }
}

function checkpoint(args) {
  const [dir, candidate, base, event] = args
  if (!(args.length === 1 || (args.length === 4 && /^\d+$/.test(base) && event.trim()))) {
    throw new Error('Usage: node checkpoint.mjs DIRECTORY [CANDIDATE.json PREVIOUS_NUMBER "event"]')
  }
  const root = resolve(dir)
  if (candidate) mkdirSync(root, { recursive: true, mode: 0o700 })
  const entries = readdirSync(root)
    .filter((name) => /^\d{8}\.json$/.test(name))
    .sort()
  const n = entries.length
  const path = (num) => join(root, String(num).padStart(8, '0') + '.json')
  if (entries.some((name, i) => join(root, name) !== path(i + 1)))
    throw new Error('Incomplete checkpoint history. Verify the backup.')
  const previous = n ? read(path(n)) : undefined
  if (n && (previous?._checkpoint?.number !== n || !previous._checkpoint.id))
    throw new Error('Checkpoint number mismatch')
  if (!candidate) {
    if (!n) throw new Error('No existing checkpoint')
    return { file: path(n), ...previous._checkpoint, ...schedule(previous) }
  }
  if (Number(base) !== n) throw new Error(stale)
  const plan = read(candidate)
  if (n && (plan.id !== previous.id || plan.repo !== previous.repo))
    throw new Error('Wrong project for this checkpoint history')
  if (n && (plan._checkpoint?.number !== n || plan._checkpoint?.id !== previous._checkpoint.id))
    throw new Error('Edit a copy of the latest numbered plan')
  plan._checkpoint = previous?._checkpoint
  const next = schedule(plan)
  if (previous) preserveReservations(previous, plan)
  plan._checkpoint = {
    number: n + 1,
    id: randomUUID(),
    at: new Date().toISOString(),
    event,
    quarantine: next.quarantine,
  }
  // A hard link publishes a fully written file, and fails if a concurrent wake already claimed this number.
  const temp = join(root, '.' + randomUUID() + '.tmp')
  writeFileSync(temp, JSON.stringify(plan, null, 2) + '\n', { mode: 0o600, flag: 'wx', flush: true })
  try {
    linkSync(temp, path(n + 1))
  } catch (e) {
    if (e.code === 'EEXIST') throw new Error(stale)
    throw e
  } finally {
    unlinkSync(temp)
  }
  return { file: path(n + 1), ...plan._checkpoint, ...next }
}
try {
  console.log(JSON.stringify(checkpoint(process.argv.slice(2)), null, 2))
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
