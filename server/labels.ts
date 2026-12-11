// Workspace label names and colours. Paseo keeps them in <PASEO_HOME>/projects/workspace-labels.json
// and plugins get no API for them; if the file moves or changes shape, labels show without colours.
import { readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { LABEL_COLORS, type LabelDefinition } from "../shared/overview";

const file = join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "projects", "workspace-labels.json");
let cached: { mtimeMs: number; labels: LabelDefinition[] } | null = null;

export async function readLabelDefinitions(): Promise<LabelDefinition[]> {
  try {
    const { mtimeMs } = await stat(file);
    if (cached?.mtimeMs === mtimeMs) return cached.labels;
    const parsed: unknown = JSON.parse(await readFile(file, "utf8"));
    const labels = (Array.isArray(parsed) ? parsed : []).flatMap((entry: unknown): LabelDefinition[] => {
      const { name, color } = (entry ?? {}) as { name?: unknown; color?: unknown };
      if (typeof name !== "string" || !name) return [];
      const known = LABEL_COLORS.find((value) => value === color) ?? null;
      return [{ name, color: known }];
    });
    cached = { mtimeMs, labels };
    return labels;
  } catch {
    return [];
  }
}
