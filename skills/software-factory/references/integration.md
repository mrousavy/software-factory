# When a dependency stalls the whole team

Start with one command that a user needs. Name the artifact it should produce, the input it consumed and the first place the result diverged. Keep an integration owner running that command through review, installation and the first real use.

## Test the dependency

Suppose the importer needs a decoder. The decoder owner has no caller to test against. Test each side independently, then put them back together.

| Question | Experiment | Owner |
| --- | --- | --- |
| Does the importer consume a correct result? | Feed it the output of the last working decoder on a real file. Try a corrupt file too. | Importer |
| Does the decoder produce that result? | Read the same file directly and compare records, offsets and errors with the working version. | Decoder |
| Do the two work together? | Remove the reference, install a fresh build and import a different file through the normal command. | Integrator |

Pin the reference version, input digest and handoff format. If the interface is undecided, settle one concrete example first. For an external dependency, verify the failing operation and what remains allowed. A reference can test an independent part. It cannot grant access or satisfy final delivery.

When every assignment hits the first error, use a diagnostic run to collect the first independent failure per input or function. Discard its output. Group failures by cause, retest a representative of each group after a fix, then rerun the real command with normal error handling. One missing declaration can generate hundreds of misleading downstream errors.

## Keep the join short

- Check the proposed approach against the owner's hard requirements before starting multiple workers. A proof that needs a forbidden runtime can answer a research question but cannot ship.
- Give each writer a disjoint change that reaches a consumer. Keep interacting edits in one file with one writer. Split reproduction, review, packaging and execution on a second machine when they can start independently.
- Send a working revision, input, result and next failure directly to whoever needs them. Confirm the recipient actually ran something against that revision. Update the tracker at a decision, handoff or accepted result. A new task for every helper forces the next worker to reconstruct the same context.
- Combine changes early in an isolated build. Check the interaction that neither worker tested alone. Keep a passing baseline and remove every reference substitution. A final link or install with no other workers running can be the most valuable work in the project.

## Check the next change

When merging a batch, list the behaviors each branch added or preserved. Identify shared code and generated outputs. Run the affected cases together on the combined revision, including the earliest branch's case after the last edit. Compare case IDs against the previous accepted build. Two green branches can still lose a fix during conflict resolution. If a case fails, preserve the input, locate the first bad combination and separate the repair from unrelated work.

For a compiler, distinguish two claims. Rebuilding the shipped source proves that the tool can reproduce itself. Building an **edited checkout** proves that it can develop its successor.

1. Freeze the installed seed and record its digest. Move it away from the build directory. Remove access to the old bootstrap and undeclared engines for every remaining step. Keep documented dependencies available.
2. Change behavior in a separate checkout. Change one visible command and one generated operation used by a real client. Keep the seed unchanged. An edit made before building the seed can also appear in a replay of embedded sources.
3. Use the seed to build the edited checkout. Move the result. Check both edits, an everyday client and an invalid input with its original location. A binary that prints the new version but dropped a required command fails.
4. Have the result repeat the build. Compare emitted files and executable behavior. Investigate binary differences with controlled paths and toolchains. Keep the original diff and document any normalization.

For a game, keep the installed client fixed, change a supported level pack and launch it through the ordinary menu. Verify the new level plays and that an older save still loads. Rebuilding the game with the level bundled would test a different promise.

## Measure the change

Compare similar intervals of the same project. Keep the last accepted example, first failing command and first passing replay for each interval. Include the wait for review, rework and installation. Show any periods when useful work was available but nobody owned it.

Separate work opened, work merged and behavior verified. A release queue can drain in an hour after several days of development. Identify work already in flight at each boundary, count grouped merges once per PR, and report any holds in both windows. Check when the team started the work before attributing the result to a prompt. Compare regressions over the same number of subsequent changes as well as over the same elapsed time.

For overlap, intersect each worker's active intervals with the measurement window, merge overlaps for the same worker, sum the durations and divide by the window length. Separate a running turn from a queued assignment. Tool waits can count as active time. Check actual outputs and handoffs before crediting useful parallelism.

Record which inputs, providers and project scope changed. Keep a change when it improves verified delivery without losing covered behavior. Avoid estimating a completion percentage from file counts or a speed multiplier from one successful sprint. For the studies behind these experiments see [research notes](evidence.md).
