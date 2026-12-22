import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const text = (s) => typeof s === 'string' && s.trim().length > 0
const check = (v, why) => {
  if (!v) throw new Error(why)
}
const list = (v, f) => Array.isArray(v) && v.every(f) && new Set(v).size === v.length
const hostsOf = (p) => p.hosts ?? [{ id: 'local', slots: 1 }]
const readOnly = (t) => ['review', 'decision'].includes(t.kind)
const key = (s) => s.normalize('NFC').toLowerCase()
const conflict = (a, b) =>
  (a.writes ?? []).some((x) =>
    (b.writes ?? []).some(
      (y) =>
        x === '.' ||
        y === '.' ||
        (key(x) + '/').startsWith(key(y) + '/') ||
        (key(y) + '/').startsWith(key(x) + '/'),
    ),
  )
const canRun = (t, h) => (t.requires ?? []).every((c) => h.capabilities?.includes(c))
const active = (t) => t.status === 'active'
const done = (t) => t.status === 'done'
const pathOK = (x) =>
  text(x) &&
  x.trim() === x &&
  !/[\\*?[\]{}:\x00-\x1f]/.test(x) &&
  (x === '.' || x.split('/').every((part) => text(part) && !['.', '..'].includes(part)))

// Visits prerequisites first, then returns the reverse order for computing downstream depth. No commands from the plan are executed.
function graph(p) {
  check(text(p?.id) && slug.test(p.id) && text(p.outcome), 'Set a lowercase project id and an outcome')
  check(
    p.repo === 'local' ||
      (text(p.repo) && /^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(p.repo) && !/\/\.{1,2}$/.test(p.repo)),
    'Expected repo OWNER/REPO or local',
  )
  const hosts = hostsOf(p)
  check(
    Array.isArray(hosts) &&
      hosts.length &&
      list(
        hosts.map((h) => h.id),
        (v) => text(v) && slug.test(v),
      ),
    'Expected distinct host ids',
  )
  for (const h of hosts) {
    check(
      Number.isSafeInteger(h.slots) && h.slots >= 0 && list(h.capabilities ?? [], text),
      'Check slots and capabilities on ' + h.id,
    )
  }
  check(Array.isArray(p.tasks) && p.tasks.length, 'Expected one or more tasks')
  const tasks = new Map()
  for (const t of p.tasks) {
    const id = t.id
    check(text(id) && slug.test(id) && !tasks.has(id), 'Invalid or duplicate task id ' + id)
    for (const k of ['title', 'milestone', 'accept']) check(text(t[k]), id + ' needs ' + k)
    check(
      list(t.needs ?? [], text) && list(t.requires ?? [], text),
      id + ' has invalid needs or requires',
    )
    check(['work', 'verify', 'review', 'decision'].includes(t.kind ?? 'work'), id + ' has unknown kind')
    check(['todo', 'active', 'done', 'blocked'].includes(t.status ?? 'todo'), id + ' has unknown status')
    check(list(t.writes ?? [], pathOK), id + ' needs literal repository-relative paths')
    if ((t.kind ?? 'work') === 'work') check(t.writes?.length, id + ' needs write paths')
    else check(!t.writes?.length, id + ' cannot edit shared source')
    if (active(t) || t.status === 'blocked') {
      check(
        text(t.next) &&
          text(t.checkAt) &&
          /(?:Z|[+-]\d\d:\d\d)$/.test(t.checkAt) &&
          Number.isFinite(Date.parse(t.checkAt)),
        id + ' needs next and an ISO checkAt with timezone',
      )
      if (active(t))
        check(text(t.owner) && hosts.some((h) => h.id === t.host), id + ' needs owner and known host')
      else check(text(t.reason), id + ' needs reason')
    }
    if (done(t)) check(text(t.evidence), id + ' needs evidence')
    tasks.set(id, t)
  }
  const visiting = new Set(),
    ordered = new Set()
  function visit(id) {
    check(tasks.has(id), 'Missing dependency ' + id)
    if (ordered.has(id)) return
    check(!visiting.has(id), 'Dependency cycle at ' + id)
    visiting.add(id)
    const t = tasks.get(id)
    for (const parent of t.needs ?? []) {
      visit(parent)
      check(!done(t) || done(tasks.get(parent)), id + ' depends on unfinished ' + parent)
    }
    visiting.delete(id)
    ordered.add(id)
  }
  if (p.finish !== undefined) {
    visit(p.finish)
    check(ordered.size === tasks.size, 'The finish task must depend on every planned outcome')
  }
  for (const id of tasks.keys()) visit(id)
  if (p.nextProof !== undefined) check(tasks.has(p.nextProof), 'Set nextProof to an existing task id')
  const running = p.tasks.filter(active)
  for (const [i, t] of running.entries())
    for (const u of running.slice(i + 1))
      check(!conflict(t, u), 'Concurrent writes overlap for ' + t.id + ' and ' + u.id)
  return { hosts, tasks, order: [...ordered].reverse() }
}
export function validate(plan) {
  graph(plan)
}

// Other work can keep the whole project active while the next user check has no owner.
function proofStatus(target, path, result) {
  const relevant = (t) => path.has(t.id)
  if (done(target)) return 'done'
  if (result.inspect.some((id) => path.has(id))) return 'inspect'
  if (result.proposals.some(relevant)) return 'ready'
  if (result.active.some((id) => path.has(id))) return 'active'
  return 'waiting'
}

export function schedule(plan, now = Date.now()) {
  const { hosts, tasks, order } = graph(plan)
  const running = plan.tasks.filter(active)
  const depth = new Map()
  const path = new Set(plan.nextProof ? [plan.nextProof] : [])
  const priority = (a, b) => Number(path.has(b.id)) - Number(path.has(a.id))
  for (const id of order) {
    const d = (depth.get(id) ?? 0) + 1
    for (const parent of tasks.get(id).needs ?? []) {
      if (path.has(id)) path.add(parent)
      depth.set(parent, Math.max(d, depth.get(parent) ?? 0))
    }
  }
  const eligible = (t) => hosts.filter((h) => h.slots && canRun(t, h))
  const slots = new Map(
    hosts.map((h) => [
      h,
      Math.max(0, h.slots - running.filter((t) => t.host === h.id && !readOnly(t)).length),
    ]),
  )
  // Rearrange only unissued suggestions. Active workers keep their exact assignments.
  const assignment = new Map()
  function place(t, visited = new Set()) {
    const free = (h) => slots.get(h) - [...assignment.values()].filter((v) => v === h).length
    const options = eligible(t)
      .filter((h) => !visited.has(h))
      .sort(
        (a, b) =>
          free(b) / b.slots - free(a) / a.slots ||
          (a.capabilities?.length ?? 0) - (b.capabilities?.length ?? 0),
      )
    for (const h of options) {
      if (visited.has(h)) continue
      visited.add(h)
      if (free(h) > 0 || [...assignment].some(([other, x]) => x === h && place(other, visited))) {
        assignment.set(t, h)
        return true
      }
    }
    return false
  }
  const proposals = [],
    waiting = [],
    inspect = [],
    blocked = [],
    quarantine = []
  const invalid = new Map((plan._checkpoint?.quarantine ?? []).map((q) => [q.id, q.needs]))
  const candidates = plan.tasks
    .filter((t) => {
      if (done(t)) return false
      const deps = (t.needs ?? []).filter((id) => !done(tasks.get(id)))
      if (active(t) || t.status === 'blocked') {
        // A reopened dependency invalidates results but does not stop a live process.
        const changed = active(t) ? [...new Set([...(invalid.get(t.id) ?? []), ...deps])] : []
        if (changed.length) quarantine.push({ id: t.id, needs: changed })
        if (
          changed.length ||
          Date.parse(t.checkAt) <= now ||
          (active(t) && !eligible(t).some((h) => h.id === t.host))
        )
          inspect.push(t.id)
        if (!active(t)) blocked.push({ id: t.id, reason: t.reason, next: t.next })
        return false
      }
      if (deps.length) waiting.push({ id: t.id, needs: deps })
      return !deps.length
    })
    .sort(
      (a, b) =>
        priority(a, b) ||
        (depth.get(b.id) ?? 0) - (depth.get(a.id) ?? 0) ||
        eligible(a).length - eligible(b).length,
    )
  for (const t of candidates) {
    const possible = eligible(t)
    const overlap = [...running, ...assignment.keys()].find((other) => conflict(t, other))
    if (!possible.length) waiting.push({ id: t.id, reason: 'no capable host online' })
    else if (readOnly(t)) proposals.push({ id: t.id, host: possible[0].id, kind: t.kind })
    else if (overlap) waiting.push({ id: t.id, conflictsWith: overlap.id })
    else if (!place(t)) waiting.push({ id: t.id, reason: 'build slots occupied' })
  }
  for (const [t, h] of assignment) proposals.push({ id: t.id, host: h.id, kind: t.kind ?? 'work' })
  const state = inspect.length
    ? 'inspect'
    : proposals.length
      ? 'ready'
      : running.length
        ? 'active'
        : blocked.length || waiting.length
          ? 'stalled'
          : 'verify-delivery'
  const result = { state, proposals, active: running.map((t) => t.id), inspect, quarantine, blocked, waiting }
  if (plan.nextProof) {
    // Keep the display order useful to a lead taking just the first suggestion.
    proposals.sort(priority)
    const id = plan.nextProof
    result.proof = { id, state: proofStatus(tasks.get(id), path, result) }
    if (result.proof.state === 'waiting') {
      result.proof.on = [...blocked, ...waiting].filter((t) => path.has(t.id) && !t.needs).map((t) => t.id)
    }
  }
  return result
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    check(process.argv.length === 3, 'Usage: node plan.mjs PLAN.json')
    const result = schedule(JSON.parse(readFileSync(process.argv[2], 'utf8')))
    console.log(JSON.stringify(result, null, 2))
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
