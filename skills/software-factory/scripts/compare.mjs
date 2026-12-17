import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

function checked(run) {
  if (
    typeof run?.revision !== 'string' ||
    !run.revision.trim() ||
    !run.cases ||
    Array.isArray(run.cases) ||
    typeof run.cases !== 'object' ||
    !Object.keys(run.cases).length
  )
    throw new Error('Expected revision and nonempty cases object')
  for (const [id, status] of Object.entries(run.cases)) {
    if (!id.trim() || !['pass', 'fail', 'skip'].includes(status))
      throw new Error('Invalid case id or status ' + JSON.stringify(id))
  }
  return new Map(Object.entries(run.cases))
}

export function compare(previous, candidate) {
  const before = checked(previous)
  const after = checked(candidate)
  const lost = [],
    gained = [],
    unresolved = []
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const current = after.get(id) ?? 'missing'
    if (current === 'pass') {
      if (before.get(id) !== 'pass') gained.push(id)
    } else {
      const row = { id, status: current }
      if (before.get(id) === 'pass') lost.push(row)
      else unresolved.push(row)
    }
  }
  return { from: previous.revision, to: candidate.revision, lost, gained, unresolved }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 4)
      throw new Error('Usage: node compare.mjs previous.json candidate.json')
    const report = compare(...process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8'))))
    console.log(JSON.stringify(report, null, 2))
    if (report.lost.length) process.exitCode = 1
  } catch (e) {
    console.error(e.message)
    process.exitCode = 2
  }
}
