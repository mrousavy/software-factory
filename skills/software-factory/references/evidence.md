# Why these choices

Use these as evidence for experiments. Different projects need different worker counts and tools.

## One failure hides the next

[Anthropic's C compiler](https://www.anthropic.com/research/building-c-compiler) made separate failing tests easy to divide. The Linux build initially sent multiple agents to the same bug. Compiling different subsets with GCC exposed independent failures. Some combinations failed even when their individual files worked. The project still needed external components and had code quality limits.

Try collecting all independent failures from a single real input, with file and reason. If a reference is available, swap just one stage at a time. Compare pairs and run the complete product without the reference. For a game, record input and swap the simulation or renderer under the same playback. A recorded win alone cannot validate live controls.

## A higher pass count can hide lost functionality

[Theo Browne's ts-rust](https://github.com/pingdotgg/ts-rust#how-did-this-go) describes a restart from a different implementation and model. The [earlier reset plan](https://github.com/pingdotgg/ts-rust/blob/main/docs/typechecker-reset-plan.md) records 6,284 total passes on a candidate that broke 325 prior passes and lost another 14 cases. Keep case identities and a last accepted build. Treat a restart as an isolated experiment with the same consumers. That history cannot rank providers for a different workload.

## Keep a single record of ownership

[OpenAI's Symphony specification](https://github.com/openai/symphony/blob/main/SPEC.md) separates reconciliation, retries, isolated workspaces and repository workflow. [The team's account](https://openai.com/index/open-source-codex-orchestration-symphony/) describes scaling independent work through dependency tracking. Two independent schedulers reading the same board could claim the same ticket. In this skill one lead issues attempts across machines. The planner is advisory. It provides no distributed lock.

[Anthropic's always-on agent guide](https://claude.com/resources/articles/building-always-on-agents) distinguishes wakeups, persisted context and delivery. A queued instruction may still be waiting when the user comes back. Confirm the next useful action and keep compact recovery state. [Matt Pocock's interview and ticket skills](https://github.com/mattpocock/skills) informed the questions about product decisions and the emphasis on runnable slices. No external skill installation is required.

## Apply these lessons

The [integration guide](integration.md) shows how to test a suspected dependency, deliver a working revision between machines and verify a change against a fixed installation. Keep internal issue links, team measurements and provider preferences in the private project record. Check repository visibility before sharing a reusable playbook.
