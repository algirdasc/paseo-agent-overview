import { ScrollView } from "@getpaseo/plugin/client/ui";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { groupByLabel } from "../shared/labels";
import { GROUP_TITLES, GROUPS, type LabelDefinition, type OverviewWorkspace } from "../shared/overview";
import { ago, groupColor, PANE_CONTENT, SectionHeader, type Theme } from "./parts";

/** Paseo's label palette, approximated (Tailwind 500 shades). */
const LABEL_HEX: Record<NonNullable<LabelDefinition["color"]>, string> = {
  violet: "#8b5cf6",
  sky: "#0ea5e9",
  emerald: "#10b981",
  orange: "#f97316",
  pink: "#ec4899",
  indigo: "#6366f1",
  teal: "#14b8a6",
  red: "#ef4444",
  amber: "#f59e0b",
  blue: "#3b82f6",
};

/** Workspaces under each of their labels; a workspace with two labels shows under both. */
export function LabelsPane({
  theme,
  workspaces,
  labels,
  onOpen,
}: {
  theme: Theme;
  workspaces: readonly OverviewWorkspace[];
  labels: readonly LabelDefinition[];
  onOpen?: (workspaceId: string) => void;
}) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const sections = useMemo(() => groupByLabel(workspaces, labels), [workspaces, labels]);
  const { colors } = theme;

  const toggle = (name: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ ...PANE_CONTENT, paddingTop: 12 }}>
      {sections.length === 0 ? <Text style={{ color: colors.foregroundMuted, fontSize: 14 }}>No workspaces.</Text> : null}
      {sections.map(({ label, workspaces: members }) => {
        const isCollapsed = collapsed.has(label.name);
        return (
          <View key={label.name} style={{ gap: 4 }}>
            <SectionHeader
              theme={theme}
              title={label.name}
              color={label.color ? LABEL_HEX[label.color] : colors.foregroundMuted}
              count={members.length}
              collapsed={isCollapsed}
              onPress={() => toggle(label.name)}
            />
            {isCollapsed
              ? null
              : members.map((workspace) => (
                  <WorkspaceRow
                    key={workspace.id}
                    theme={theme}
                    workspace={workspace}
                    onOpen={onOpen ? () => onOpen(workspace.id) : undefined}
                  />
                ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

function WorkspaceRow({ theme, workspace, onOpen }: { theme: Theme; workspace: OverviewWorkspace; onOpen?: () => void }) {
  const { colors } = theme;
  const [hovered, setHovered] = useState(false);
  const counts = GROUPS.flatMap((group) => {
    const count = workspace.chats[group] ?? 0;
    return count > 0 ? [{ group, count }] : [];
  });
  const where = [workspace.project, workspace.branch].filter(Boolean).join(" · ");
  return (
    <View onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open workspace ${workspace.name}`} disabled={!onOpen} onPress={onOpen}>
        {({ pressed }) => (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              paddingHorizontal: 10,
              paddingVertical: 8,
              borderRadius: 8,
              backgroundColor: hovered || pressed ? colors.surface2 : colors.surface1,
            }}
          >
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 14 }}>
                {workspace.name}
              </Text>
              {where ? (
                <Text numberOfLines={1} style={{ color: colors.foregroundMuted, fontSize: 12 }}>
                  {where}
                </Text>
              ) : null}
            </View>
            {/* Its chats by group: a coloured dot and count each. */}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {counts.map(({ group, count }) => (
                <View
                  key={group}
                  style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                  accessibilityLabel={`${count} ${GROUP_TITLES[group]}`}
                >
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: groupColor(group, theme) }} />
                  <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>{count}</Text>
                </View>
              ))}
            </View>
            {workspace.activityAt ? (
              <Text style={{ color: colors.foregroundMuted, fontSize: 12, minWidth: 28, textAlign: "right" }}>{ago(workspace.activityAt)}</Text>
            ) : null}
          </View>
        )}
      </Pressable>
    </View>
  );
}
