// The last GitHub PR link in a chat, for chats whose workspace has no branch to look a PR up by
// (e.g. a workspace on a folder that holds several repos). Agents print the link after
// `gh pr create` or `gh pr view`, so the latest one is usually the PR the chat is about.
import type { PluginHandlerContext } from "@getpaseo/plugin/server";

type PaseoApi = PluginHandlerContext["paseo"];

const PR_URL = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+/g;
/** Timeline items read from the tail; older links are rarely the current PR. */
const TAIL_ITEMS = 300;
/** A running chat changes constantly; read it again at most this often. */
const RUNNING_REREAD_MS = 30_000;

interface Entry {
  updatedAt: string;
  readAt: number;
  url: string | null;
}

export interface ChatLinks {
  /** The last PR URL in the agent's chat; re-read only when the agent changed. */
  lastPullRequest(paseo: PaseoApi, agent: { id: string; updatedAt: string; status: string }): Promise<string | null>;
  forget(agentId: string): void;
  /** The URL last found for an agent, without reading anything. */
  known(agentId: string): string | null;
}

export function lastPullRequestUrl(text: string): string | null {
  const matches = text.match(PR_URL);
  return matches ? matches[matches.length - 1]! : null;
}

export function createChatLinks(): ChatLinks {
  const cache = new Map<string, Entry>();
  const reading = new Map<string, Promise<string | null>>();

  const read = async (paseo: PaseoApi, agentId: string, updatedAt: string): Promise<string | null> => {
    const page = await paseo.agents.ref(agentId).timeline.refetch({ direction: "tail", limit: TAIL_ITEMS });
    const previous = cache.get(agentId)?.url ?? null;
    if (page.error) return previous;
    // Newest last; JSON covers tool output and messages alike.
    let url: string | null = null;
    for (let i = page.entries.length - 1; i >= 0 && url === null; i--) {
      url = lastPullRequestUrl(JSON.stringify(page.entries[i]!.item));
    }
    url ??= previous;
    cache.set(agentId, { updatedAt, readAt: Date.now(), url });
    return url;
  };

  return {
    async lastPullRequest(paseo, agent) {
      const entry = cache.get(agent.id);
      const unchanged = entry?.updatedAt === agent.updatedAt;
      const recentEnough = entry && agent.status === "running" && Date.now() - entry.readAt < RUNNING_REREAD_MS;
      if (entry && (unchanged || recentEnough)) return entry.url;
      let pending = reading.get(agent.id);
      if (!pending) {
        pending = read(paseo, agent.id, agent.updatedAt)
          .catch(() => entry?.url ?? null)
          .finally(() => reading.delete(agent.id));
        reading.set(agent.id, pending);
      }
      return pending;
    },
    forget(agentId) {
      cache.delete(agentId);
    },
    known: (agentId) => cache.get(agentId)?.url ?? null,
  };
}
