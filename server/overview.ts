import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { classify } from "../shared/classify";
import type { Overview, OverviewRow, OverviewWorkspace, PullRequest } from "../shared/overview";
import type { ChatLinks } from "./chat-links";
import type { PullRequestLookup } from "./github";
import { readLabelDefinitions } from "./labels";

type PaseoApi = PluginHandlerContext["paseo"];
type Workspace = Awaited<ReturnType<PaseoApi["workspaces"]["list"]>>["entries"][number];

const PARENT_AGENT_LABEL = "paseo.parent-agent-id";
const TRUNK_BRANCHES = new Set(["main", "master", "develop", "trunk"]);
/** Paseo's page ceiling; more chats than this are not listed. */
const PAGE_LIMIT = 200;

export function workspaceDirectory(workspace: Workspace): string {
  return workspace.workspaceDirectory ?? workspace.projectRootPath;
}

/** The branch to look a PR up for, or null where a PR cannot belong (not git, detached, the trunk). */
function prBranch(workspace: Workspace): string | null {
  const branch = workspace.branch ?? null;
  if (workspace.projectKind !== "git" || !branch) return null;
  if (branch === workspace.baseBranch || TRUNK_BRANCHES.has(branch)) return null;
  return branch;
}

export async function readOverview(paseo: PaseoApi, prs: PullRequestLookup, links: ChatLinks): Promise<Overview> {
  const [agents, workspaces, labels] = await Promise.all([
    paseo.agents.list({ scope: "active", page: { limit: PAGE_LIMIT } }),
    paseo.workspaces.list({ page: { limit: PAGE_LIMIT } }),
    readLabelDefinitions(),
  ]);
  const byId = new Map(workspaces.entries.map((workspace) => [workspace.id, workspace]));

  const visible = agents.entries
    .map((entry) => entry.agent)
    .filter((agent) => !agent.archivedAt && !agent.background && !agent.internal && !agent.labels[PARENT_AGENT_LABEL]);

  const chatsPerWorkspace = new Map<string, number>();
  for (const agent of visible) {
    if (agent.workspaceId) chatsPerWorkspace.set(agent.workspaceId, (chatsPerWorkspace.get(agent.workspaceId) ?? 0) + 1);
  }

  // A workspace's branch PR is shared by its chats, so it is looked up once.
  const branchPrs = new Map<string, Promise<PullRequest | null>>();
  const pullRequestOf = async (agent: (typeof visible)[number], workspace: Workspace | undefined) => {
    const branch = workspace ? prBranch(workspace) : null;
    if (workspace && branch) {
      let lookup = branchPrs.get(workspace.id);
      if (!lookup) {
        lookup = prs.get(workspaceDirectory(workspace), branch);
        branchPrs.set(workspace.id, lookup);
      }
      return lookup;
    }
    // No branch (a folder of repos, the trunk): the last PR the chat linked to.
    const url = await links.lastPullRequest(paseo, agent);
    return url ? prs.getByUrl(url) : null;
  };

  const rows = await Promise.all(
    visible.map(async (agent): Promise<OverviewRow> => {
      const workspace = agent.workspaceId ? byId.get(agent.workspaceId) : undefined;
      const pr = await pullRequestOf(agent, workspace);
      const requiresAttention = agent.requiresAttention ?? false;
      const chatTitle = agent.title?.trim() || "Untitled chat";
      const { group, reason } = classify(
        {
          status: agent.status,
          pendingPermissions: agent.pendingPermissions.length,
          requiresAttention,
          attentionReason: agent.attentionReason ?? null,
        },
        pr,
      );
      return {
        agentId: agent.id,
        workspaceId: workspace?.id ?? null,
        title: workspace?.name || chatTitle,
        chatTitle: workspace && (chatsPerWorkspace.get(workspace.id) ?? 0) > 1 ? chatTitle : null,
        project: workspace?.projectDisplayName ?? "",
        branch: workspace?.branch ?? null,
        group,
        reason,
        unread: requiresAttention && agent.attentionReason === "finished",
        since: agent.attentionTimestamp ?? agent.updatedAt,
        pr,
      };
    }),
  );

  rows.sort((a, b) => b.since.localeCompare(a.since));

  const chatsByWorkspace = new Map<string, OverviewWorkspace["chats"]>();
  for (const row of rows) {
    if (!row.workspaceId) continue;
    const chats = chatsByWorkspace.get(row.workspaceId) ?? {};
    chats[row.group] = (chats[row.group] ?? 0) + 1;
    chatsByWorkspace.set(row.workspaceId, chats);
  }
  const overviewWorkspaces = workspaces.entries
    .filter((workspace) => !workspace.archivingAt && !workspace.background && !workspace.internal)
    .map(
      (workspace): OverviewWorkspace => ({
        id: workspace.id,
        name: workspace.name,
        project: workspace.projectDisplayName,
        branch: workspace.branch ?? null,
        labels: workspace.labels ?? [],
        chats: chatsByWorkspace.get(workspace.id) ?? {},
        activityAt: workspace.activityAt,
      }),
    )
    .sort((a, b) => (b.activityAt ?? "").localeCompare(a.activityAt ?? ""));

  return { rows, workspaces: overviewWorkspaces, labels, githubError: prs.lastError() };
}
