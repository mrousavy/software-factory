import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { validate } from './plan.mjs'

function api(path, body, ...flags) {
  const method = body ? 'POST' : 'GET'
  const args = ['api', '--hostname', 'github.com', '--method', method, path, ...flags]
  if (body) args.push('--input', '-')
  try {
    const data = execFileSync('gh', args, {
      input: JSON.stringify(body),
      encoding: 'utf8',
      maxBuffer: 128 * 1024 * 1024,
      stdio: 'pipe',
    })
    const result = JSON.parse(data)
    if (body && (!Number.isSafeInteger(result.number) || result.number <= 0)) throw new Error()
    return result
  } catch {
    const advice = body
      ? 'Creation uncertain. Inspect GitHub and preview again before applying.'
      : 'Check gh authentication and repository access.'
    throw new Error(`${method} ${path} failed. ${advice}`)
  }
}

function all(path) {
  const pages = api(`${path}?state=all&per_page=100`, undefined, '--paginate', '--slurp')
  if (!Array.isArray(pages) || !pages.length || !pages.every(Array.isArray)) {
    throw new Error(`Incomplete list for ${path}`)
  }
  const rows = pages.flat()
  if (
    rows.some(
      (row) =>
        !Number.isSafeInteger(row.number) || row.number < 1 || !['open', 'closed'].includes(row.state),
    )
  ) {
    throw new Error(`Invalid records for ${path}`)
  }
  return rows
}

function issueBody(plan, task, issues) {
  const needs = task.needs?.map((id) => (issues.has(id) ? `#${issues.get(id).number}` : `\`${id}\``))
  return [
    `<!-- software-factory:${plan.id}/${task.id} -->`,
    `## Outcome\n\n${plan.outcome}`,
    `## Acceptance\n\n${task.accept}`,
    needs?.length && `Depends on ${needs.join(', ')}`,
    task.writes?.length && `## Write scope\n\n${task.writes.map((path) => `- \`${path}\``).join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n\n')
}

async function main() {
  const [file, ...args] = process.argv.slice(2)
  const {
    values: { apply, limit = '10' },
  } = parseArgs({
    args,
    options: { apply: { type: 'string' }, limit: { type: 'string' } },
  })
  if (!file || !/^[1-9]\d*$/.test(limit) || !Number.isSafeInteger(+limit)) {
    throw new Error('Usage: issues.mjs PLAN.json [--apply OWNER/REPO] [--limit N]')
  }
  const plan = JSON.parse(readFileSync(file, 'utf8'))
  validate(plan)
  const repo = plan.repo
  if (repo === 'local') throw new Error('GitHub issues require an OWNER/REPO plan')
  if (apply !== undefined && apply !== repo) throw new Error('Target must match plan.repo')
  if (JSON.stringify(plan).includes('<!-- software-factory:'))
    throw new Error('Reserved task marker in plan')
  const base = `repos/${repo}`
  const url = `https://github.com/${repo}`
  if (api(base).full_name?.toLowerCase() !== repo.toLowerCase()) {
    throw new Error(`GitHub returned a different repository for ${repo}`)
  }

  const milestones = new Map()
  for (const milestone of all(`${base}/milestones`)) {
    if (milestones.has(milestone.title)) throw new Error('Duplicate milestone title on GitHub')
    milestones.set(milestone.title, milestone)
  }
  const issues = new Map()
  for (const issue of all(`${base}/issues`)) {
    if (issue.pull_request) continue
    const markers = [...(issue.body ?? '').matchAll(/<!-- software-factory:([^/\s]+)\/([^\s]+) -->/g)]
    if (!markers.some(([, project]) => project === plan.id)) continue
    if (markers.length > 1) throw new Error(`Multiple task markers in issue #${issue.number}`)
    const id = markers[0][2]
    if (issues.has(id))
      throw new Error(`Duplicate task marker in issues #${issues.get(id).number} and #${issue.number}`)
    issues.set(id, issue)
  }

  console.log(`${apply ? 'Apply' : 'Preview'} ${url}`)
  const queue = []
  for (const task of plan.tasks) {
    const issue = issues.get(task.id)
    if (issue) {
      console.log(`${task.id} ${issue.state} ${url}/issues/${issue.number}`)
      continue
    }
    if (task.status === 'done') continue
    const title = task.milestone
    if (!milestones.has(title)) {
      queue.push({ title })
      milestones.set(title, null)
    }
    const milestone = milestones.get(title)
    if (milestone?.state === 'closed') {
      console.log(`${task.id} skipped, check closed milestone ${url}/milestone/${milestone.number}`)
      continue
    }
    queue.push(task)
  }

  for (const [index, item] of queue.slice(0, +limit).entries()) {
    if (!apply) {
      console.log(`Would create ${item.id ?? 'milestone'} ${JSON.stringify(item.title)}`)
      continue
    }
    if (index) await sleep(1000)
    if (!item.id) {
      const created = api(`${base}/milestones`, item)
      milestones.set(item.title, created)
      console.log(`milestone ${url}/milestone/${created.number}`)
      continue
    }
    const milestone = milestones.get(item.milestone).number
    const created = api(`${base}/issues`, {
      title: item.title,
      body: issueBody(plan, item, issues),
      milestone,
    })
    console.log(`${item.id} ${url}/issues/${created.number}`)
    if (created.milestone?.number !== milestone)
      throw new Error('Check the new issue. GitHub omitted its milestone.')
    issues.set(item.id, created)
  }
  if (!queue.length) console.log('Nothing to create.')
  if (queue.length > +limit) console.log(`${queue.length - limit} more changes after this batch.`)
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
