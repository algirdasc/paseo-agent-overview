# Agent Overview for Paseo

A [Paseo](https://paseo.sh) plugin: one screen of every chat, grouped by what it needs.

| Group | When |
| --- | --- |
| **Needs you** | Waiting for a permission, stopped with an error, a finished turn you haven't read (with no open PR), or an open PR with merge conflicts, failed checks, requested changes, or still a draft |
| **Working** | The agent is running a turn |
| **Waiting for CI** | Open PR with checks still running |
| **Waiting for review** | Open PR, checks green, review required |
| **Ready to merge** | Open PR, checks green, approved or no review required |
| **Idle** | Nothing to do and no PR |
| **Done** | The PR merged or closed |

Rules are checked in that order, first match wins (`shared/classify.ts`). Every group starts expanded; tap a group header to collapse it. Open it from **Overview** in the sidebar header; the badge counts chats that need you. Tap a chat to open it, the PR number to open it on GitHub.

## Where PRs come from

- A workspace on a git branch (a worktree or checkout): the newest PR whose head is that branch.
- Otherwise (a workspace on a folder of repos, or on the trunk): the last GitHub PR link in the chat, which agents print after `gh pr create`.

Lookups run `gh` on the daemon host, are cached for a minute, and refresh when an agent finishes a turn.

## Requirements

- Paseo 0.20.3 or later.
- The [GitHub CLI](https://cli.github.com) signed in on the daemon host for PR status. Without it the screen still groups chats by agent state and shows a notice.

## Install

```sh
paseo plugin install git:algirdasc/paseo-agent-overview
```

## Development

```sh
npm install
npm run typecheck
npm test
paseo plugin install "$PWD"      # then: paseo plugin reload agent-overview
```
