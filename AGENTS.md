# AGENTS.md

Agent Overview — a [Paseo](https://paseo.sh) plugin (id `agent-overview`) that lists every chat on one screen, grouped by what it needs: needs you, working, waiting for CI, waiting for review, ready to merge, idle, done.

## Commands

```sh
npm install
npm run typecheck   # client tsconfig, then tsconfig.server.json (Node types)
npm test            # vitest: classification rules, Hermes no-class check
paseo plugin install "$PWD" && paseo plugin reload agent-overview
paseo plugin logs agent-overview
```

## Layout

| Path | Runtime | Role |
| --- | --- | --- |
| `shared/overview.ts` | Both | Groups, row/PR schema, `agent-overview.list` RPC |
| `shared/classify.ts` | Both | The rules: agent state + PR → one group and a reason. Pure; tested in `tests/classify.test.ts` |
| `server/overview.ts` | Daemon | Lists agents and workspaces, attaches PRs, classifies |
| `server/github.ts` | Daemon | `gh pr list --head` / `gh pr view <url>`, 60 s stale-while-revalidate cache, 4 concurrent |
| `server/chat-links.ts` | Daemon | Last PR URL in a chat's timeline tail, for workspaces without a branch |
| `shared/labels.ts` | Both | `groupByLabel`: workspaces per label, user's label order, unknown labels, then No label. Pure, tested |
| `shared/settings.ts` | Both | Host settings `overview`: `layout` = chats / side-by-side / stacked |
| `server/labels.ts` | Daemon | Label names + colours from `<PASEO_HOME>/projects/workspace-labels.json` (no plugin API; mtime-cached; empty on failure) |
| `client/screen.tsx` | App | Toolbar with layout switch, chats pane, split (polls 5 s) |
| `client/labels-pane.tsx` | App | Workspaces grouped by label |
| `client/parts.tsx` | App | Shared pieces: `groupColor`, `ago`, `SectionHeader`, `Banner`, pane padding |
| `client/sidebar-item.tsx`, `use-overview.ts` | App | Sidebar row with Needs-you badge (polls 15 s), polling hook |

## Rules worth keeping

- **Only plugin code under `client/`, `server/`, `shared/`.** Paseo refuses other module paths and fails the whole plugin.
- **No `class` in client or shared code** (Hermes); `tests/hermes-syntax.test.ts` enforces it.
- **Classification stays pure** in `shared/classify.ts`; add a test case for every rule change.
- **Hidden chats:** archived, background, internal, and subagents (label `paseo.parent-agent-id`).
- Background work (a dev server left running) is not "working"; only `status: running|initializing` is.
- Side by side falls back to stacked when `layout.compact`.
- One workspace's branch PR is looked up once per read and shared by its chats.
