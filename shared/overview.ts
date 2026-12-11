import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** Display order. Each chat sits in exactly one group. */
export const GROUPS = ["needs-you", "working", "waiting-ci", "waiting-review", "ready", "idle", "done"] as const;
export type Group = (typeof GROUPS)[number];

export const GROUP_TITLES: Record<Group, string> = {
  "needs-you": "Needs you",
  working: "Working",
  "waiting-ci": "Waiting for CI",
  "waiting-review": "Waiting for review",
  ready: "Ready to merge",
  idle: "Idle",
  done: "Done",
};

const prSchema = z.object({
  number: z.number(),
  url: z.string(),
  title: z.string(),
  state: z.enum(["OPEN", "MERGED", "CLOSED"]),
  draft: z.boolean(),
  /** null: the repository requires no review. */
  review: z.enum(["APPROVED", "CHANGES_REQUESTED", "REVIEW_REQUIRED"]).nullable(),
  conflicting: z.boolean(),
  checks: z.object({ total: z.number(), pending: z.number(), failed: z.number() }),
});
export type PullRequest = z.infer<typeof prSchema>;

const rowSchema = z.object({
  agentId: z.string(),
  workspaceId: z.string().nullable(),
  /** The workspace's title, as in Paseo's sidebar; the chat's title when it has no workspace. */
  title: z.string(),
  /** The chat's own title, set only when its workspace has several chats to tell apart. */
  chatTitle: z.string().nullable(),
  project: z.string(),
  branch: z.string().nullable(),
  group: z.enum(GROUPS),
  reason: z.string(),
  /** The agent finished a turn nobody has looked at yet. */
  unread: z.boolean(),
  /** ISO time the chat entered its current state, as near as Paseo knows. */
  since: z.string(),
  pr: prSchema.nullable(),
});
export type OverviewRow = z.infer<typeof rowSchema>;

/** Paseo's label palette (workspace-labels.json). */
export const LABEL_COLORS = ["violet", "sky", "emerald", "orange", "pink", "indigo", "teal", "red", "amber", "blue"] as const;

const workspaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  project: z.string(),
  branch: z.string().nullable(),
  labels: z.array(z.string()),
  /** Its visible chats per group; groups with none are absent. */
  chats: z.partialRecord(z.enum(GROUPS), z.number()),
  activityAt: z.string().nullable(),
});
export type OverviewWorkspace = z.infer<typeof workspaceSchema>;

const labelSchema = z.object({ name: z.string(), color: z.enum(LABEL_COLORS).nullable() });
export type LabelDefinition = z.infer<typeof labelSchema>;

export const overviewRpc = defineRpc({
  name: "agent-overview.list",
  input: z.object({}),
  output: z.object({
    rows: z.array(rowSchema),
    workspaces: z.array(workspaceSchema),
    /** Label names and colours in the user's order; null colour when unknown. */
    labels: z.array(labelSchema),
    /** Set when PR lookups failed, e.g. gh missing or signed out; rows then carry no PRs. */
    githubError: z.string().nullable(),
  }),
});
export type Overview = z.output<typeof overviewRpc.output>;
