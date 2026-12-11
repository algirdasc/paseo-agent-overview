import type { Group, PullRequest } from "./overview";

export interface AgentState {
  status: "initializing" | "idle" | "running" | "error" | "closed";
  pendingPermissions: number;
  requiresAttention: boolean;
  attentionReason: "finished" | "error" | "permission" | null;
}

export interface Classification {
  group: Group;
  reason: string;
}

/**
 * Puts a chat in one group. Checked top to bottom, the first match wins:
 * permission or error → running → an unread turn after its PR merged or closed → its PR (merged/closed, conflict, failed CI,
 * changes requested, pending CI, draft, approved or no review required, review required)
 * → no PR: an unread finished turn needs you, anything else is idle.
 * Background work (a dev server left running) does not count as working.
 */
export function classify(agent: AgentState, pr: PullRequest | null): Classification {
  if (agent.pendingPermissions > 0 || agent.attentionReason === "permission") {
    return { group: "needs-you", reason: "Waiting for permission" };
  }
  if (agent.status === "error" || agent.attentionReason === "error") {
    return { group: "needs-you", reason: "Stopped with an error" };
  }
  if (agent.status === "running" || agent.status === "initializing") {
    return { group: "working", reason: pr ? `PR #${pr.number}` : "Working" };
  }
  // A reply after the PR merged or closed is new work, not history.
  if (pr && pr.state !== "OPEN" && agent.requiresAttention) return { group: "needs-you", reason: "Finished, not read yet" };
  if (pr) return classifyPullRequest(pr);
  if (agent.requiresAttention) return { group: "needs-you", reason: "Finished, not read yet" };
  return { group: "idle", reason: "No open PR" };
}

function classifyPullRequest(pr: PullRequest): Classification {
  const label = `PR #${pr.number}`;
  if (pr.state === "MERGED") return { group: "done", reason: `${label} merged` };
  if (pr.state === "CLOSED") return { group: "done", reason: `${label} closed` };
  if (pr.conflicting) return { group: "needs-you", reason: `${label} has merge conflicts` };
  const { total, pending, failed } = pr.checks;
  if (failed > 0) return { group: "needs-you", reason: `${label}: ${failed} of ${total} checks failed` };
  if (pr.review === "CHANGES_REQUESTED") return { group: "needs-you", reason: `${label}: changes requested` };
  if (pending > 0) return { group: "waiting-ci", reason: `${label}: ${total - pending} of ${total} checks done` };
  if (pr.draft) return { group: "needs-you", reason: `${label} is a draft` };
  if (pr.review === "REVIEW_REQUIRED") return { group: "waiting-review", reason: `${label}: review required` };
  return { group: "ready", reason: pr.review === "APPROVED" ? `${label}: approved, checks green` : `${label}: checks green` };
}

/** gh's statusCheckRollup entries: CheckRun (status, conclusion) or StatusContext (state). */
export interface RollupEntry {
  status?: string | null;
  conclusion?: string | null;
  state?: string | null;
}

const FAILED = new Set(["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE"]);

export function summarizeChecks(rollup: readonly RollupEntry[] | null | undefined): PullRequest["checks"] {
  let pending = 0;
  let failed = 0;
  for (const entry of rollup ?? []) {
    if (entry.state != null) {
      // StatusContext
      if (entry.state === "PENDING" || entry.state === "EXPECTED") pending++;
      else if (FAILED.has(entry.state)) failed++;
    } else if (entry.status !== "COMPLETED") {
      pending++;
    } else if (entry.conclusion && FAILED.has(entry.conclusion)) {
      failed++;
    }
  }
  return { total: rollup?.length ?? 0, pending, failed };
}
