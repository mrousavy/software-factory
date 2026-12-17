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

export function compare(previous, candidate, required) {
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
  const report = { from: previous.revision, to: candidate.revision, lost, gained, unresolved }
  if (required !== undefined) {
    if (
      !Array.isArray(required) ||
      !required.length ||
      !required.every((id) => typeof id === 'string' && id.trim()) ||
      new Set(required).size !== required.length
    )
      throw new Error('Expected a nonempty array of distinct required case IDs')
    report.unmet = required
      .filter((id) => after.get(id) !== 'pass')
      .map((id) => ({ id, status: after.get(id) ?? 'missing' }))
  }
  return report
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2)
    if (args.length !== 2 && !(args.length === 4 && args[2] === '--require'))
      throw new Error('Usage: node compare.mjs previous.json candidate.json [--require required.json]')
    const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
    const report = compare(read(args[0]), read(args[1]), args.length === 4 ? read(args[3]) : undefined)
    console.log(JSON.stringify(report, null, 2))
    if (report.lost.length || report.unmet?.length) process.exitCode = 1
  } catch (e) {
    console.error(e.message)
    process.exitCode = 2
  }
}
