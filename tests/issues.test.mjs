import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../skills/software-factory/scripts/issues.mjs', import.meta.url))
const repo = 'acme/site'
const apply = ['--apply', repo]
const task = (id) => ({
  id,
  title: 'Build ' + id,
  milestone: 'Pilot',
  accept: 'Tests pass',
  writes: ['src/' + id],
})
const marker = '<!-- software-factory:site/home -->'

// Only this executable is on the child's PATH. Simulate a remote that persists between runs.
function fixture(t, tasks, remote = {}, plan = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'issues-'))
  t.after(() => rmSync(cwd, { force: true, recursive: true }))
  writeFileSync(
    join(cwd, 'plan.json'),
    JSON.stringify({ repo, id: 'site', outcome: 'Launch site', tasks, ...plan }),
  )
  writeFileSync(
    join(cwd, 'db'),
    JSON.stringify({ full_name: repo, issues: [], milestones: [], calls: [], ...remote }),
  )
  writeFileSync(
    join(cwd, 'gh'),
    `#!${process.execPath}
const fs = require('node:fs')
const db = JSON.parse(fs.readFileSync('db'))
const [api, host, domain, methodFlag, method, path, ...flags] = process.argv.slice(2)
const root = 'repos/acme/site'
if (api !== 'api' || host !== '--hostname' || domain !== 'github.com' || methodFlag !== '--method') process.exit(1)
db.calls.push(method + ' ' + path)
const resource = path.split('/').pop().split('?')[0]
let result
if (method === 'GET') {
  if (path === root) result = {full_name: db.full_name}
  else if (path === root + '/' + resource + '?state=all&per_page=100' && flags.join(' ') === '--paginate --slurp')
    result = [[], db[resource]]
} else if (method === 'POST' && path === root + '/' + resource && flags.join(' ') === '--input -') {
  const payload = JSON.parse(fs.readFileSync(0))
  result = {...payload, state: 'open', number: db[resource].length + 1}
  if (resource === 'issues') result.milestone = db.milestones.find(m => m.number === payload.milestone)
  db[resource].push(result)
}
fs.writeFileSync('db', JSON.stringify(db))
if (db.fail === method + ' ' + resource) process.exit(1)
console.log(JSON.stringify(result))
`,
    { mode: 0o755 },
  )
  return {
    cwd,
    db: () => JSON.parse(readFileSync(join(cwd, 'db'))),
    run: (...args) =>
      spawnSync(process.execPath, [cli, 'plan.json', ...args], {
        encoding: 'utf8',
        cwd,
        env: { PATH: cwd },
      }),
  }
}

test('preview reads all pages and caps the batch at ten creations', (t) => {
  const f = fixture(
    t,
    Array.from({ length: 11 }, (_, i) => task('page-' + i)),
  )
  const result = f.run()
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout.match(/Would create/g).length, 10)
  assert.match(result.stdout, /2 more changes/)
  assert.deepEqual(
    f.db().calls.map((call) => call.split(' ')[0]),
    ['GET', 'GET', 'GET'],
  )
})

test('apply reuses open milestones, preserves edited issues and links dependencies across batches', (t) => {
  const title = '@file $(touch injected) {owner} --input'
  const f = fixture(t, [
    { ...task('home'), title },
    { ...task('about'), needs: ['home'] },
  ])
  const first = f.run(...apply, '--limit', '2')
  assert.equal(first.status, 0, first.stderr)
  assert.match(first.stdout, /home https:\/\/github.com\/acme\/site\/issues\/1/)
  assert.equal(f.db().issues.length, 1)
  assert.equal(f.db().issues[0].title, title)
  assert.ok(f.db().issues[0].body.includes(marker))
  assert.equal(existsSync(join(f.cwd, 'injected')), false)
  const edited = { ...f.db().issues[0], body: 'Human edits\n' + marker }
  writeFileSync(join(f.cwd, 'db'), JSON.stringify({ ...f.db(), issues: [edited] }))
  for (let i = 0; i < 2; i++) {
    const run = f.run(...apply)
    assert.equal(run.status, 0, run.stderr)
  }
  assert.equal(f.db().milestones.length, 1)
  assert.deepEqual(f.db().issues[0], edited)
  assert.match(f.db().issues[1].body, /Depends on #1/)
  assert.equal(f.db().issues.length, 2)
})

test('closed work and done tasks stay closed, PRs do not count as issues', (t) => {
  const f = fixture(
    t,
    [
      task('home'),
      task('blog'),
      { ...task('docs'), status: 'done', evidence: 'tests passed', milestone: 'Last' },
    ],
    {
      milestones: [{ title: 'Pilot', state: 'closed', number: 12 }],
      issues: [
        { number: 2, state: 'closed', body: marker },
        { number: 3, state: 'open', body: marker, pull_request: {} },
      ],
    },
  )
  const result = f.run(...apply)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /home closed .*issues\/2/)
  assert.match(result.stdout, /blog skipped, check closed milestone .*milestone\/12/)
  assert.equal(f.db().calls.length, 3)
})

test('invalid plans and arguments stop before invoking gh', (t) => {
  const f = fixture(t, [task('home')])
  assert.equal(f.run('--apply', 'wrong/repo').status, 1)
  assert.equal(f.run(...apply, '--limit', '0').status, 1)
  assert.equal(f.db().calls.length, 0)
  for (const plan of [{ repo: 'local' }, { outcome: marker }, { tasks: [task('home'), task('home')] }]) {
    const invalid = fixture(t, [task('home')], {}, plan)
    assert.equal(invalid.run().status, 1)
    assert.equal(invalid.db().calls.length, 0)
  }
})

test('redirects, failed reads and conflicting markers block every write', (t) => {
  const issue = { number: 1, state: 'open', body: marker }
  for (const remote of [
    { full_name: 'other/site' },
    { fail: 'GET issues' },
    { issues: [issue, { ...issue, number: 2 }] },
    { issues: [{ ...issue, body: marker + '\n' + marker.replace('home', 'blog') }] },
  ]) {
    const f = fixture(t, [task('blog'), task('home')], remote)
    assert.equal(f.run(...apply).status, 1)
    assert.ok(f.db().calls.every((call) => call.startsWith('GET ')))
  }
})

test('uncertain write stops the batch without retrying', (t) => {
  const f = fixture(t, [task('home'), task('blog')], {
    fail: 'POST issues',
    milestones: [{ title: 'Pilot', state: 'open', number: 23 }],
  })
  const result = f.run(...apply)
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Inspect GitHub/)
  assert.equal(f.db().calls.length, 4)
  assert.equal(f.db().issues.length, 1)
})
