# From a voice note to something people can use

## Interview

First read the brief for intent and later corrections. Keep the original in its approved private location. Preserve examples and contradictions. Avoid putting a transcript in a public repo. Inspect the existing product, docs, consumers, tests and published packages before asking. Write `charter.md` with these sections.

- **Promise.** Name the user, the starting situation and the action they can complete. Include the exact input, output and platform.
- **Delivery.** Name the owner, repository, visibility, install surface, version and desired release audience. Which artifact must exist and where will the recipient get it?
- **Scope.** List required behaviors, explicit exclusions, success and failure examples, deadline with timezone, acceptable compromises and constraints on implementations. Map each requirement to an acceptance check and task ID.
- **Authority.** Record who can decide, merge, spend, use hosts/providers, publish or roll back. Mark unresolved grants as unknown. Record what can happen independently.
- **Decisions.** Preserve alternatives, counterexamples and rationale. Identify which earlier decisions each correction supersedes. Distinguish the user's requirements from defaults and open questions.

If the endpoint is unclear, begin with a concrete choice. “For the first delivery, should a teammate install a private build, or should anyone be able to download it? I recommend a private build while we verify upgrades.” Continue down the branch that answer changes. Ask one high-impact question or a short group of independent ones. Include the default, tradeoff and a concrete example. Probe ambiguous words such as “works”, “fast”, “offline”, “all” and “native”. Ask until each consequential ambiguity has an answer or a named unresolved dependency. Research facts and choose reversible defaults yourself. If the owner is away, proceed outside the affected decision. Don't interrupt for a naming preference that can change tomorrow.

Ask an independent agent to find the cheapest fake implementation that would satisfy the current checks. Add the test that distinguishes it. For architectural uncertainty, ask a strong available model for a counterexample and smaller option. Prefer an executable experiment. Keep explicitly delegated decisions with the lead. A technical vote never changes owner boundaries.

## Decompose

Write a tiny real end-to-end example and run it on the target. For a compiler this might be an installed CLI building a two-file app. For a game, open the distribution, play a short round and relaunch. Separate user outcomes from suggested solutions. Derive a dependency graph of runnable increments. Create enough tickets to make real parallelism and acceptance visible. Avoid inventing work to fill slots.

For each blocked consumer, find a stable fixture, stub or known-good reference for developing its next stage. Label substitute evidence and rerun with the actual producer before acceptance. Keep an integration owner running the shortest real path while others implement. Assign disjoint writes, shared contracts to one owner, isolated worktrees and build directories. Run independent read-only review and technical decisions on demand. Add machines for useful work only. Compare model and hardware choices by time to a verified result, including rework.

## Review and release

- Challenge risky designs before building them. Review a concrete commit separately from its author. Reproduce findings against the actual acceptance inputs. Prioritize breakage of the agreed behavior, silent miscompilation, corrupt output, data loss, privacy, safety and release integrity. When the mandate allows, record bounded unrelated defects with evidence and a follow-up. Never count failures as passes.
- On integration rerun changed and interacting paths. Keep a full integrated run for meaningful risk, milestones and release qualification. Keep its process observable after the launch session ends. Test clean installation and upgrade in isolation from the development checkout and undeclared engines. For self-hosting or other migrations, [hold the starting tool fixed](integration.md#check-the-next-change).
- Finish the repository with useful setup instructions, a minimal runnable example, compatibility and known limits, test commands, versioned artifacts, supportable CI and a recovery path. Resolve licensing and signing authority before public release. Apply only relevant destinations. A CLI might require npm and direct downloads. A native library might need Maven Central, SwiftPM tags and a clean Gradle or Xcode consumer. A game might require a signed installer, store package or playable web build.
- For each requested channel record destination, identity, version, tested source tree, artifact digest and qualifications. Produce a private candidate and exercise the real install before publication. Verify authority and credentials separately. Check for an existing version before mutating a registry. After an uncertain response, read the registry before any retry. Verify the published version with a new consumer and record rollback or forward-fix instructions. If only private staging is authorized, report that state and keep any required publication open.

## Protect the baseline

List the required checks from the charter **before** reading the test output. If a runner skips an entire platform in both builds, comparing the two reports alone can look clean. Give different IDs to a simulator launch, a physical device run and a desktop simulation. Keep results from different builds or routes separate. Pin artifact, suite, inputs and environment with each report. Reuse evidence only when the relevant inputs match.

Run this example from the skill folder in a scratch copy. Two reports omit the same required test.

```sh
printf '%s\n' '["launch","offline-resume"]' > required.json
printf '%s\n' '{"revision":"one","cases":{"launch":"pass"}}' > previous.json
printf '%s\n' '{"revision":"two","cases":{"launch":"pass","sound":"pass"}}' > candidate.json
node scripts/compare.mjs previous.json candidate.json --require required.json
```

Expect exit 1 and `offline-resume` marked `missing` in `unmet`. Supply a nonempty JSON array of distinct case IDs. The candidate must pass each one. The tool also reports any previous pass that failed, was skipped or disappeared in `lost`, even outside the list. Either finding exits 1. Invalid input exits 2.

For a focused regression run, omit `--require` and compare against a matching focused baseline. Exit 0 then means only that prior passes survived. Inspect `unresolved` for other failures and coverage gaps before accepting the build. Preserve the logs behind each reported result.
