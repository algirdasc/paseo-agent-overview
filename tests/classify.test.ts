import { describe, expect, it } from "vitest";
import { classify, summarizeChecks, type AgentState } from "../shared/classify";
import type { PullRequest } from "../shared/overview";

const idle: AgentState = { status: "idle", pendingPermissions: 0, requiresAttention: false, attentionReason: null };
const pr = (over: Partial<PullRequest> = {}): PullRequest => ({
  number: 7, url: "https://github.com/o/r/pull/7", title: "t", state: "OPEN", draft: false,
  review: "REVIEW_REQUIRED", conflicting: false, checks: { total: 3, pending: 0, failed: 0 }, ...over,
});
const group = (agent: Partial<AgentState>, p: PullRequest | null = null) => classify({ ...idle, ...agent }, p).group;

describe("classify", () => {
  it("puts permission and errors first, even while running or with a green PR", () => {
    expect(group({ status: "running", pendingPermissions: 1 })).toBe("needs-you");
    expect(group({ attentionReason: "permission" }, pr({ review: "APPROVED" }))).toBe("needs-you");
    expect(group({ status: "error" }, pr())).toBe("needs-you");
  });
  it("treats a running agent as working whatever its PR says", () => {
    expect(group({ status: "running" }, pr({ checks: { total: 2, pending: 0, failed: 2 } }))).toBe("working");
    expect(group({ status: "initializing" })).toBe("working");
  });
  it("follows the PR when idle", () => {
    expect(group({}, pr({ state: "MERGED" }))).toBe("done");
    expect(group({}, pr({ state: "CLOSED" }))).toBe("done");
    expect(group({}, pr({ conflicting: true }))).toBe("needs-you");
    expect(group({}, pr({ checks: { total: 3, pending: 1, failed: 1 } }))).toBe("needs-you");
    expect(group({}, pr({ review: "CHANGES_REQUESTED" }))).toBe("needs-you");
    expect(group({}, pr({ checks: { total: 3, pending: 2, failed: 0 } }))).toBe("waiting-ci");
    expect(group({}, pr({ draft: true }))).toBe("needs-you");
    expect(group({}, pr())).toBe("waiting-review");
    expect(group({}, pr({ review: "APPROVED" }))).toBe("ready");
    expect(group({}, pr({ review: null }))).toBe("ready");
  });
  it("without a PR: unread finished turns need you, the rest is idle", () => {
    expect(group({ requiresAttention: true, attentionReason: "finished" })).toBe("needs-you");
    expect(group({ requiresAttention: true, attentionReason: "finished" }, pr({ state: "MERGED" }))).toBe("needs-you");
    expect(group({ requiresAttention: true, attentionReason: "finished" }, pr({ checks: { total: 2, pending: 1, failed: 0 } }))).toBe("waiting-ci");
    expect(group({})).toBe("idle");
  });
  it("says why", () => {
    expect(classify(idle, pr({ checks: { total: 4, pending: 3, failed: 0 } })).reason).toBe("PR #7: 1 of 4 checks done");
  });
});

describe("summarizeChecks", () => {
  it("counts check runs and status contexts", () => {
    expect(
      summarizeChecks([
        { status: "COMPLETED", conclusion: "SUCCESS" },
        { status: "COMPLETED", conclusion: "SKIPPED" },
        { status: "IN_PROGRESS", conclusion: null },
        { status: "COMPLETED", conclusion: "FAILURE" },
        { state: "PENDING" },
        { state: "ERROR" },
        { state: "SUCCESS" },
      ]),
    ).toEqual({ total: 7, pending: 2, failed: 2 });
    expect(summarizeChecks(null)).toEqual({ total: 0, pending: 0, failed: 0 });
  });
});

import { lastPullRequestUrl } from "../server/chat-links";

describe("lastPullRequestUrl", () => {
  it("takes the last PR link in the text", () => {
    expect(lastPullRequestUrl("opened https://github.com/o/r/pull/3 then https://github.com/o/r-2/pull/41.")).toBe("https://github.com/o/r-2/pull/41");
    expect(lastPullRequestUrl("see https://github.com/o/r/issues/3")).toBeNull();
  });
});

import { groupByLabel, NO_LABEL } from "../shared/labels";
import type { OverviewWorkspace } from "../shared/overview";

describe("groupByLabel", () => {
  const ws = (id: string, labels: string[]): OverviewWorkspace => ({ id, name: id, project: "p", branch: null, labels, chats: {}, activityAt: null });
  it("follows the user's label order, then unknown labels, then unlabelled; skips empty labels", () => {
    const sections = groupByLabel(
      [ws("a", ["Todo", "Ideas"]), ws("b", []), ws("c", ["zeta"]), ws("d", ["Todo"])],
      [{ name: "Ideas", color: "violet" }, { name: "On hold", color: "red" }, { name: "Todo", color: "orange" }],
    );
    expect(sections.map((s) => [s.label.name, s.workspaces.map((w) => w.id)])).toEqual([
      ["Ideas", ["a"]],
      ["Todo", ["a", "d"]],
      ["zeta", ["c"]],
      [NO_LABEL, ["b"]],
    ]);
  });
});
