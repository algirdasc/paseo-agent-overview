import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { classify } from "../shared/classify";
import type { Overview, OverviewRow, PullRequest } from "../shared/overview";
import type { ChatLinks } from "./chat-links";
import type { PullRequestLookup } from "./github";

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
  const [agents, workspaces] = await Promise.all([
    paseo.agents.list({ scope: "active", page: { limit: PAGE_LIMIT } }),
    paseo.workspaces.list({ page: { limit: PAGE_LIMIT } }),
  ]);
  const byId = new Map(workspaces.entries.map((workspace) => [workspace.id, workspace]));

  const visible = agents.entries
    .map((entry) => entry.agent)
    .filter((agent) => !agent.archivedAt && !agent.background && !agent.internal && !agent.labels[PARENT_AGENT_LABEL]);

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
        title: agent.title?.trim() || "Untitled chat",
        project: workspace?.projectDisplayName ?? "",
        workspace: workspace?.name ?? "",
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
  return { rows, githubError: prs.lastError() };
}
