# Software Factory

Give Codex a rough brief and tell it what you want to receive. It can interview you about the product, split implementation across available agents and machines, and keep checking the result through installation.

[Read the skill](skills/software-factory/SKILL.md) · [See a game plan](skills/software-factory/assets/example.json) · [Get an integration unstuck](skills/software-factory/references/integration.md) · [Research](skills/software-factory/references/evidence.md)

## Start a project

Open a chat in the **product's** workspace. Once the skill is installed, dictate something like this.

> Use $software-factory. Build an offline puzzle game for our Macs. I want to send a private ZIP to a friend on Friday. They should be able to unzip it, play a board and resume it tomorrow without installing developer tools. Ask me about decisions that change what ships. You can use my private GitHub repo, both Macs and the configured providers. Run unattended until a clean install passes. Keep distribution private.

The first useful result is a short playthrough against an actual build. The lead can start packaging on a second Mac while another worker implements the board. If you later change the target to a browser, the lead revises the acceptance check and reconciles work in flight.

You can leave out the date. On a running project, a follow-up can be as short as “Make saves work offline.” The lead gives the first available builder to the [next check](skills/software-factory/references/plan.md#choose-the-next-check), sets its own inspection time and follows the result through integration. For saves, that means making two moves, quitting and reopening the same board offline.

For a compiler, try keeping the installed tool fixed while changing its source in another checkout. Can it build the next version, and can that version still compile a real app? For a library, install the package in a clean consumer for every supported platform. Tell the lead which registries and release actions you authorize.

If you want the team to keep improving the product after delivery, say what counts as worthwhile work. For example, add this to the game brief.

> Once the game ships privately, keep the same install and resume checks passing. Fix reproducible problems that lose progress or block ordinary play. Leave new game modes for later. Stop when a second review finds only minor polish left.

## How it keeps working

The lead keeps a [private project history](skills/software-factory/references/plan.md). Each checkpoint records the work in flight and the next check. On restart a fresh lead can use the history and actual job results to recover. [T3](skills/software-factory/references/t3.md) is optional. With one available host, the same plan works locally.

When you request unattended work, the lead sets up a [scheduled follow-up](skills/software-factory/references/continuity.md) on a supported host. Check the first wake before leaving it unattended. The skill itself has no background service. An offline host, exhausted provider allowance or missing permission can still interrupt work. Installing this skill starts no jobs.

## Install on another Mac

Pick a stable checkout location. These commands create a user skill linked to the checkout.

```sh
git clone https://github.com/mrousavy/software-factory.git "$HOME/Projects/software-factory"
mkdir -p "$HOME/.agents/skills"
ln -s "$HOME/Projects/software-factory/skills/software-factory" "$HOME/.agents/skills/software-factory"
```

Start a fresh Codex chat and select `$software-factory`. Pull reviewed updates here to update the linked skill. For a separate install, copy the complete `skills/software-factory` directory instead. Avoid duplicate installations.

## Try it without starting workers

The helpers use Node 22 or newer and have no npm dependencies. From the repository root, run

```sh
node --test
node skills/software-factory/scripts/plan.mjs skills/software-factory/assets/example.json
```

The example offers two independent tasks and holds the installer test until its prerequisites pass. The lead records ownership before dispatching any work. The [GitHub helper](skills/software-factory/references/github.md) requires an authenticated `gh` and previews changes by default. The [delivery guide](skills/software-factory/references/delivery.md) explains how to check for regressions and verify a release.
