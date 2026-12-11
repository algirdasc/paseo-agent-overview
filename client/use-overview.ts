import { useRpc } from "@getpaseo/plugin/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { overviewRpc, type Overview } from "../shared/overview";

export interface OverviewState {
  data: Overview | null;
  error: string | null;
  refresh(): void;
}

/** Reads the overview now and every `intervalMs` while mounted; PRs are cached on the daemon. */
export function useOverview(intervalMs: number): OverviewState {
  const read = useRpc(overviewRpc);
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const kick = useRef<() => void>(() => {});

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      clearTimeout(timer);
      try {
        const next = await read({});
        if (!stopped) {
          setData(next);
          setError(null);
        }
      } catch (cause) {
        if (!stopped) setError(cause instanceof Error ? cause.message : String(cause));
      }
      if (!stopped) timer = setTimeout(tick, intervalMs);
    };
    kick.current = () => void tick();
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [intervalMs, read]);

  const refresh = useCallback(() => kick.current(), []);
  return { data, error, refresh };
}
