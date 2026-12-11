import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createChatLinks } from "./server/chat-links";
import { createPullRequestLookup } from "./server/github";
import { readOverview, workspaceDirectory } from "./server/overview";
import { overviewRpc } from "./shared/overview";
import { overviewSettings } from "./shared/settings";

export default function contribute(server: PluginServerContext) {
  server.registerSettings(overviewSettings);
  const prs = createPullRequestLookup();
  const links = createChatLinks();

  server.handle(overviewRpc, (_input, { paseo }) => readOverview(paseo, prs, links));

  // A finished turn often pushed or opened a PR: look its PR up again on the next read.
  server.on("agent.turn_ended", async (event, { paseo }) => {
    const known = links.known(event.agent.id);
    if (known) prs.invalidate(known);
    const workspaceId = event.agent.workspaceId;
    if (!workspaceId) return;
    const { entries } = await paseo.workspaces.list({ page: { limit: 200 } });
    const workspace = entries.find((entry) => entry.id === workspaceId);
    if (workspace) prs.invalidate(workspaceDirectory(workspace));
  });

  return () => {};
}
