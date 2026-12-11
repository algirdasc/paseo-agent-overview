import type { LabelDefinition, OverviewWorkspace } from "./overview";

export const NO_LABEL = "No label";

export interface LabelSection {
  label: LabelDefinition;
  workspaces: OverviewWorkspace[];
}

/**
 * Workspaces under each of their labels (a workspace with two labels shows in both), labels in
 * the user's order, labels Paseo did not list after them alphabetically, unlabelled last.
 * Labels with no workspace are left out.
 */
export function groupByLabel(workspaces: readonly OverviewWorkspace[], definitions: readonly LabelDefinition[]): LabelSection[] {
  const byName = new Map<string, OverviewWorkspace[]>();
  const unlabelled: OverviewWorkspace[] = [];
  for (const workspace of workspaces) {
    if (workspace.labels.length === 0) unlabelled.push(workspace);
    for (const name of workspace.labels) {
      const list = byName.get(name) ?? [];
      list.push(workspace);
      byName.set(name, list);
    }
  }
  const known = definitions.filter((label) => byName.has(label.name));
  const knownNames = new Set(known.map((label) => label.name));
  const extra = [...byName.keys()]
    .filter((name) => !knownNames.has(name))
    .sort((a, b) => a.localeCompare(b))
    .map((name): LabelDefinition => ({ name, color: null }));
  const sections = [...known, ...extra].map((label) => ({ label, workspaces: byName.get(label.name) ?? [] }));
  if (unlabelled.length > 0) sections.push({ label: { name: NO_LABEL, color: null }, workspaces: unlabelled });
  return sections;
}
