# GitHub issues and milestones

Verify the signed-in account, repository owner, remote, visibility and branch policy. For a new project with permission to create a repo, use a private repository unless the owner chose another audience. Write a short description, useful topics and a README with a tested first command. Keep unrelated user changes outside commits. Respect required checks and existing release rules.

Use one plan per GitHub.com repository and one person or agent to file work. Concurrent runs can both see the same missing issue. Keep project and task IDs stable across runs. Put prerequisites first so later tasks can link to their issue numbers.

From the skill directory, preview with Node 22+ and an authenticated `gh`. The preview reads open and closed issues and milestones. It makes no writes.

```sh
node scripts/issues.mjs /path/to/plan.json --limit 5
```

Check the proposed titles against existing work. The script matches milestones by exact title and issues by a hidden marker such as `<!-- software-factory:site/home -->`. An unmarked issue with the same title will look new. If an existing issue already covers the task, reconcile it before filing. Preserve the marker when editing an issue.

Apply only when the user has authorized creating issues and milestones in that repository. Check the titles, outcome, acceptance criteria, dependencies and write paths for sensitive details and unintended mentions. For a plan with `"repo": "acme/site"`, run

```sh
node scripts/issues.mjs /path/to/plan.json --apply acme/site --limit 5
```

Each creation counts toward the limit, including each new milestone. The default is ten, with a second between writes. Preview again before the next batch. The script skips completed tasks, existing issues and closed milestones. It never edits, reopens or closes anything.

After a failed write, inspect GitHub for a partial result before applying again. Compare issue links with merged changes and acceptance evidence. For each accepted change, link the integrated PR and exact test result, then update the issue and milestone under the project mandate. Keep open any issue with a missing acceptance check. Add existing items to a requested project board rather than copying them. Update the plan with verified progress, and investigate any closed issue that still lacks proof. Issue state alone cannot establish completion.
