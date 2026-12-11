// PR lookups through the GitHub CLI on the daemon host, by workspace branch or PR URL, cached.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { summarizeChecks, type RollupEntry } from "../shared/classify";
import type { PullRequest } from "../shared/overview";

const execFileAsync = promisify(execFile);

/** A fresh entry is served as is; a stale one is served while a refresh runs. */
const FRESH_MS = 60_000;
/** gh calls in flight at once, so a first load over many workspaces stays polite. */
const MAX_CONCURRENT = 4;
const FIELDS = "number,url,title,state,isDraft,reviewDecision,mergeable,statusCheckRollup";

interface Entry {
  value: PullRequest | null;
  fetchedAt: number;
  refresh: Promise<PullRequest | null> | null;
}

interface GhPullRequest {
  number: number;
  url: string;
  title: string;
  state: "OPEN" | "MERGED" | "CLOSED";
  isDraft: boolean;
  reviewDecision: string | null;
  mergeable: string;
  statusCheckRollup: RollupEntry[] | null;
}

export interface PullRequestLookup {
  /** The newest PR whose head is `branch`, or null (also when gh fails; see lastError). */
  get(directory: string, branch: string): Promise<PullRequest | null>;
  /** A PR by its GitHub URL, e.g. one an agent printed in its chat; null if gh can't read it. */
  getByUrl(url: string): Promise<PullRequest | null>;
  /** Mark a directory's branch PRs, or one PR URL, stale so the next read asks GitHub again. */
  invalidate(directoryOrUrl: string): void;
  /** The last gh failure, cleared by the next success. */
  lastError(): string | null;
}

export function createPullRequestLookup(): PullRequestLookup {
  const cache = new Map<string, Entry>();
  let running = 0;
  const queue: (() => void)[] = [];
  let error: string | null = null;

  const slot = async <T>(work: () => Promise<T>): Promise<T> => {
    if (running >= MAX_CONCURRENT) await new Promise<void>((resolve) => queue.push(resolve));
    running++;
    try {
      return await work();
    } finally {
      running--;
      queue.shift()?.();
    }
  };

  /** Runs gh; its JSON is one PR (`pr view`) or a list of at most one (`pr list`). */
  const fetch = (args: readonly string[], cwd: string | undefined): Promise<PullRequest | null> =>
    slot(async () => {
      try {
        const { stdout } = await execFileAsync("gh", [...args, "--json", FIELDS], {
          cwd,
          timeout: 20_000,
          maxBuffer: 4 * 1024 * 1024,
        });
        error = null;
        const parsed = JSON.parse(stdout) as GhPullRequest | GhPullRequest[];
        const pr = Array.isArray(parsed) ? parsed[0] : parsed;
        return pr ? toPullRequest(pr) : null;
      } catch (cause) {
        // A repository with no GitHub remote simply has no PRs.
        if (/known GitHub host|no git remotes/i.test(stderrOf(cause))) return null;
        error = describeFailure(cause);
        return null;
      }
    });

  const refresh = (entry: Entry, args: readonly string[], cwd: string | undefined) => {
    entry.refresh ??= fetch(args, cwd)
      .then((value) => {
        entry.value = value;
        entry.fetchedAt = Date.now();
        return value;
      })
      .finally(() => {
        entry.refresh = null;
      });
    return entry.refresh;
  };

  const cached = async (key: string, args: readonly string[], cwd?: string): Promise<PullRequest | null> => {
    let entry = cache.get(key);
    if (!entry) {
      entry = { value: null, fetchedAt: 0, refresh: null };
      cache.set(key, entry);
      return refresh(entry, args, cwd);
    }
    // Still on its first lookup: wait for it rather than answer "no PR".
    if (entry.fetchedAt === 0 && entry.refresh) return entry.refresh;
    if (Date.now() - entry.fetchedAt > FRESH_MS) void refresh(entry, args, cwd);
    return entry.value;
  };

  return {
    get: (directory, branch) =>
      cached(`${directory}\0${branch}`, ["pr", "list", "--head", branch, "--state", "all", "--limit", "1"], directory),
    getByUrl: (url) => cached(url, ["pr", "view", url]),
    invalidate(directoryOrUrl) {
      for (const [key, entry] of cache) {
        if (key === directoryOrUrl || key.startsWith(`${directoryOrUrl}\0`)) entry.fetchedAt = 0;
      }
    },
    lastError: () => error,
  };
}

function toPullRequest(pr: GhPullRequest): PullRequest {
  const review =
    pr.reviewDecision === "APPROVED" || pr.reviewDecision === "CHANGES_REQUESTED" || pr.reviewDecision === "REVIEW_REQUIRED"
      ? pr.reviewDecision
      : null;
  return {
    number: pr.number,
    url: pr.url,
    title: pr.title,
    state: pr.state,
    draft: pr.isDraft,
    review,
    conflicting: pr.mergeable === "CONFLICTING",
    checks: summarizeChecks(pr.statusCheckRollup),
  };
}

function stderrOf(cause: unknown): string {
  const stderr = (cause as { stderr?: unknown }).stderr;
  return typeof stderr === "string" ? stderr.trim() : "";
}

function describeFailure(cause: unknown): string {
  const failure = cause as { code?: unknown; message?: unknown };
  if (failure.code === "ENOENT") return "GitHub CLI (gh) is not installed or not on the daemon's PATH.";
  const stderr = stderrOf(cause);
  if (/auth login|not logged in/i.test(stderr)) return "GitHub CLI is not signed in: run gh auth login on the daemon host.";
  return stderr.split("\n")[0] || (typeof failure.message === "string" ? failure.message : "gh failed");
}
