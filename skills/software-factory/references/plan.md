# Plan and dispatch

Create a private control directory per project, outside the user's working files. On a single Mac a directory under the common Git directory works across worktrees. For multiple machines choose one authoritative host and a protected durable backup accessible for takeover. Give workers only their assignment. Keep the approved product spec, tests and non-sensitive workflow in the product repo. If GitHub is the agreed shared tracker, link the current charter and last accepted revision in a single tracking issue. Keep private operational data separate.

## Durable handoff

Write `charter.md` beside a `history` directory. The lead alone writes numbered plan snapshots. Pin the absolute charter and history paths in the private lead handoff and wake configuration. Save on meaningful changes such as a reservation, confirmed launch, test, review, integration, recovery or release. Use one snapshot per batch. For live tasks include the attempt, host, actual model, session and run IDs, branch, revision, result link and next action. Use extra JSON fields as needed. Keep logs elsewhere.

```sh
# First save. Use your own project and paths.
node "$skill/scripts/checkpoint.mjs" "$history" "$draft" 0 "Adopted project brief"
# Restart or new wake. Read file and number from the result.
node "$skill/scripts/checkpoint.mjs" "$history"
# Edit a separate copy of the latest file. Preserve _checkpoint.
node "$skill/scripts/checkpoint.mjs" "$history" "$edited" "$number" "Reserved play-1 and pack-1"
```

`file` is the authoritative plan after a successful save. `number` is the revision to use for the next update. Never edit a numbered file. Save `active` reservations with owner, host, next and checkAt **before** dispatch. Verify the same attempt still owns the task on receipt. If a save fails, do not send the proposed assignment. Read the winner and reconcile. A crash between reservation and launch calls for a search by attempt before retry.

The draft must retain the previous checkpoint number and unique ID. This also rejects a stale draft when a restored backup reused a number. The helper writes a temporary file then links it exclusively at the next number. One shared local history prevents two simultaneous saves with the same base. Different copies on two hosts cannot coordinate. Use one writer on a filesystem with hard links. Back up the private directory at milestones. Where unsupported, use the project's versioned single-writer record with the same compare-before-advance rule. Avoid duplicating state in several trackers.

## Plan contract

Start from [the example](../assets/example.json). Replace the contents. Never run the example's signing or release instructions. Prefer stable identifiers, literal paths, and short acceptance statements.

| Field | Meaning |
| --- | --- |
| `id`, `repo`, `outcome` | Stable lowercase slug, `owner/repo` or `local`, observable user outcome. |
| `hosts` | List of `{id, slots, capabilities}`. Default one local slot. Zero means offline. Slots are safe concurrent writers or heavy jobs. Check real free memory, disk, target SDKs, provider access and existing work. |
| `tasks` | Array. Every task has `id`, `title`, `milestone` and `accept`. `needs` lists only hard predecessors by ID. `requires` lists capabilities that must coexist on a host. |
| `kind` | `work` by default, with `writes` listing files or directories relative to the repo, or `.` for exclusive ownership. `verify` uses isolated output and a slot. `review` and `decision` use no build slots. These three leave shared sources untouched. |
| `finish` | Set this to the ID of the final clean consumer check. If set, it must transitively depend on every task. Keep optional backlog outside this plan. |
| `nextProof` | ID of the next task whose result a user can try. Give it and its prerequisites first choice of available slots. |
| `status` | `todo` by default. `active` needs `owner`, `host`, `next`, and `checkAt`. `blocked` needs `reason`, `next` and `checkAt`. `done` needs `evidence` linked to verified acceptance for this task. |

`checkAt` is the next inspection time, ISO 8601 with timezone. It never expires a writer's rights by itself. A reserved but unconfirmed launch stays active with an early inspection. Include the attempt in `owner`, e.g. `save-2`. Track a still-running blocked writer as active. Once the writer has actually stopped, release the claim. Use full relative paths, including generated files, manifests and test fixtures. Resolve symlinks before comparing. The path check is lexical. Model hidden contract dependencies explicitly. Separate branches do not prevent incompatible edits.

## Choose the next check

In the game example, start with `nextProof: "play"`. Once a real board works, move to `"save"`. Keep `finish: "install"` for the whole release. Pointing both at the final task gives every branch equal priority.

Run `node <skill>/scripts/plan.mjs <plan.json>` to preview assignments. Within each priority group the planner favors longer chains and scarce capabilities. Omit `nextProof` for a plan with no preferred outcome. Only proposed assignments can move. Independent reviews and decisions remain available. Schedule heavy tests as `verify`. Before assigning a long job to the only builder, check when the next review will free work for that builder.

Read `proof.state` alongside the overall `state`. The manual can be progressing while the save check waits.

| Proof state | Action |
| --- | --- |
| `ready` | Reserve and send the proposed work. |
| `active` | Confirm a real attempt is running. Look for its next result. |
| `inspect` | Reconcile due checks, unavailable hosts or invalidated inputs. Keep independent work moving. |
| `waiting` | Look up the IDs in `proof.on` under `waiting` or `blocked`. Check the specific file owner, capacity or dependency. A short wait for a healthy build is normal. |
| `done` | Verify the evidence and choose the next check within the mandate. |

The planner never launches anything. Overall `stalled` means nothing is running or dispatchable in this snapshot. `verify-delivery` means inspect the actual artifact.

## Hand off

Reserve and log the attempt before sending. Reconcile again if the branch, base or owner changed. A written brief can be six lines.

```text
save-2 on worker, branch feature/save at <sha>. Report to <lead>.
Implement two-tap resume. Write game/save only. Consume board v1 at <sha>.
Run <exact replay> and the truncated-save case. Build under <unique scratch>.
Send the first failing input and first passing replay directly as soon as available.
Return revision, commands, results, log link, gaps and next consumer. No merge or release.
If blocked, preserve work, report the smallest dependency and a proposed independent check.
```

When a repair invalidates a prerequisite, reopen its affected successors together, preserving old receipts. Quarantine active work that depends on invalid data. Record a superseded attempt and check outstanding processes before redispatch. Never accept a late result blindly. Review its diff and reuse useful work against the current tree.

An active job whose prerequisite reopens appears in `quarantine` and `inspect`. Keep its paths and slot reserved. The checkpoint retains that invalidation even if the prerequisite passes again. A still-active attempt cannot change owner or host or release its files. Verify its exit and save the diff, then reset it to `todo` against the repaired input. Even if the parent turns green in the meantime, require fresh evidence before accepting that worker's result.
