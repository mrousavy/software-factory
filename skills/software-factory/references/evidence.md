# Why these choices

Use these as evidence for experiments. Different projects need different worker counts and tools. Keep this note and internal links out of downstream projects.

## One failure hides the next

[Anthropic's C compiler](https://www.anthropic.com/research/building-c-compiler) made separate failing tests easy to divide. The Linux build initially sent multiple agents to the same bug. Compiling different subsets with GCC exposed independent failures. Some combinations failed even when their individual files worked. The project still needed external components and had code quality limits.

Try collecting all independent failures from a single real input, with file and reason. If a reference is available, swap just one stage at a time. Compare pairs and run the complete product without the reference. For a game, record input and swap the simulation or renderer under the same playback. A recorded win alone cannot validate live controls.

## A higher pass count can hide lost functionality

[Theo Browne's ts-rust](https://github.com/pingdotgg/ts-rust#how-did-this-go) describes a restart from a different implementation and model. The [earlier reset plan](https://github.com/pingdotgg/ts-rust/blob/main/docs/typechecker-reset-plan.md) records 6,284 total passes on a candidate that broke 325 prior passes and lost another 14 cases. Keep case identities and a last accepted build. Treat a restart as an isolated experiment with the same consumers. That history cannot rank providers for a different workload.

## Keep a single record of ownership

[OpenAI's Symphony specification](https://github.com/openai/symphony/blob/main/SPEC.md) separates reconciliation, retries, isolated workspaces and repository workflow. [The team's account](https://openai.com/index/open-source-codex-orchestration-symphony/) describes scaling independent work through dependency tracking. Two independent schedulers reading the same board could claim the same ticket. In this skill one lead issues attempts across machines. The planner is advisory. It provides no distributed lock.

[Anthropic's always-on agent guide](https://claude.com/resources/articles/building-always-on-agents) distinguishes wakeups, persisted context and delivery. A queued instruction may still be waiting when the user comes back. Confirm the next useful action and keep compact recovery state. [Matt Pocock's interview and ticket skills](https://github.com/mattpocock/skills) informed the questions about product decisions and the emphasis on runnable slices. No external skill installation is required.

## TypeScript Native field notes, private

| What we observed | What to do next time |
| --- | --- |
| [An earlier stop persisted after its relevance changed](https://github.com/margelo/typescript-native/issues/568#issuecomment-7800479499). A missing caller was treated as a reason to idle. | Re-evaluate the exact operation. Build the caller and its dependencies in parallel on a reference. Before a full stop ask a separate reviewer which user-visible test could advance. |
| [An interrupted suite had no terminal result](https://github.com/margelo/typescript-native/issues/568#issuecomment-7426912150). [Concurrent compilation](https://github.com/margelo/typescript-native/issues/568#issuecomment-7296219814) timed out while the compiled program took under a second. | Save terminal evidence outside the worker. Measure queue, compile and execution separately. Reduce competing builds or move one to a capable peer before adding more. |
| [The independent native rebuild](https://github.com/margelo/typescript-native/issues/917#issuecomment-7801646747) needed the checker's adjacent declarations. [The optimized build](https://github.com/margelo/typescript-native/issues/917#issuecomment-7801841986) tested changed inputs. | Test an extracted archive on a clean host. Relocate the tool, hide the old engine, alter a source and compare generated behavior. Verify both a negative case and a positive case. |
| [The compiler could rebuild itself](https://github.com/margelo/typescript-native/pull/2251) before [ordinary build and check landed](https://github.com/margelo/typescript-native/issues/917#issuecomment-7803107229). Application checks continued. | Track compiler reproduction, ordinary applications, installed behavior and distribution independently. Preserve the earlier success while working down the remaining list. |

For a different product, keep the pattern and replace every example. Never transfer private project permissions, names, thresholds or release targets into another project.
