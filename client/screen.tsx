import { useSettings, type PluginScreenProps } from "@getpaseo/plugin/client";
import { ExternalLink, Icon, Loading, ScrollView } from "@getpaseo/plugin/client/ui";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { GROUP_TITLES, GROUPS, type Group, type OverviewRow } from "../shared/overview";
import { overviewSettings, type Layout } from "../shared/settings";
import { LabelsPane } from "./labels-pane";
import { ago, Banner, groupColor, PANE_CONTENT, SectionHeader, type Theme } from "./parts";
import { useOverview } from "./use-overview";

export const SCREEN_ID = "overview";
const POLL_MS = 5_000;

export function OverviewScreen({ theme, navigation, layout }: PluginScreenProps) {
  const { data, error, refresh } = useOverview(POLL_MS);
  const settings = useSettings(overviewSettings);
  const { colors } = theme;

  const saved: Layout = settings.status === "ready" ? settings.values.layout : "chats";
  // Two columns need room; on a phone, side by side becomes stacked.
  const effective: Layout = saved === "side-by-side" && layout.compact ? "stacked" : saved;
  const setLayout = (next: Layout) => {
    if (settings.status === "ready" && next !== saved) void settings.save({ ...settings.values, layout: next }, settings.revision);
  };

  if (!data && !error) return <Loading />;

  const openAgent = navigation ? (agentId: string) => navigation.openAgent({ agentId }) : undefined;
  const openWorkspace = navigation ? (workspaceId: string) => navigation.openWorkspace({ workspaceId }) : undefined;
  const chats = <ChatsPane theme={theme} rows={data?.rows ?? []} onOpen={openAgent} />;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <LayoutSwitch theme={theme} value={saved} onChange={setLayout} />
          <View style={{ flexGrow: 1 }} />
          <Pressable accessibilityRole="button" accessibilityLabel="Refresh" onPress={refresh} hitSlop={8} style={{ padding: 4 }}>
            <Icon name="RotateCw" size={16} color={colors.foregroundMuted} />
          </Pressable>
        </View>
        {error ? <Banner theme={theme} text={`Could not load the overview: ${error}`} /> : null}
        {data?.githubError ? <Banner theme={theme} text={`PR status unavailable: ${data.githubError}`} /> : null}
      </View>
      {effective === "chats" ? (
        chats
      ) : (
        <View style={{ flex: 1, flexDirection: effective === "side-by-side" ? "row" : "column" }}>
          <View style={{ flex: 1, minWidth: 0, minHeight: 0 }}>{chats}</View>
          <View
            style={
              effective === "side-by-side"
                ? { width: 1, backgroundColor: colors.border }
                : { height: 1, backgroundColor: colors.border }
            }
          />
          <View style={{ flex: 1, minWidth: 0, minHeight: 0 }}>
            <LabelsPane
              theme={theme}
              workspaces={data?.workspaces ?? []}
              labels={data?.labels ?? []}
              onOpen={openWorkspace}
            />
          </View>
        </View>
      )}
    </View>
  );
}

const LAYOUT_OPTIONS: readonly { value: Layout; label: string; icon: string }[] = [
  { value: "chats", label: "Chats", icon: "LayoutList" },
  { value: "side-by-side", label: "Side by side", icon: "Columns2" },
  { value: "stacked", label: "Stacked", icon: "Rows2" },
];

function LayoutSwitch({ theme, value, onChange }: { theme: Theme; value: Layout; onChange: (layout: Layout) => void }) {
  const { colors } = theme;
  return (
    <View style={{ flexDirection: "row", padding: 2, gap: 2, borderRadius: 10, backgroundColor: colors.surface1 }}>
      {LAYOUT_OPTIONS.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`Layout: ${option.label}`}
            onPress={() => onChange(option.value)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 8,
              backgroundColor: selected ? colors.surface2 : "transparent",
            }}
          >
            <Icon name={option.icon} size={14} color={selected ? colors.foreground : colors.foregroundMuted} />
            <Text style={{ fontSize: 13, color: selected ? colors.foreground : colors.foregroundMuted }}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ChatsPane({ theme, rows, onOpen }: { theme: Theme; rows: readonly OverviewRow[]; onOpen?: (agentId: string) => void }) {
  // Every group starts expanded; tapping a header collapses it.
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<Group>>(new Set());
  const { colors } = theme;

  const groups = useMemo(() => {
    const byGroup = new Map<Group, OverviewRow[]>(GROUPS.map((group) => [group, []]));
    for (const row of rows) byGroup.get(row.group)?.push(row);
    return GROUPS.map((group) => ({ group, rows: byGroup.get(group) ?? [] })).filter((entry) => entry.rows.length > 0);
  }, [rows]);

  const toggle = (group: Group) =>
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={PANE_CONTENT}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        {groups.map((entry) => (
          <View
            key={entry.group}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: colors.surface1 }}
          >
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: groupColor(entry.group, theme) }} />
            <Text style={{ color: colors.foreground, fontSize: 13 }}>
              {GROUP_TITLES[entry.group]} {entry.rows.length}
            </Text>
          </View>
        ))}
      </View>
      {rows.length === 0 ? <Text style={{ color: colors.foregroundMuted, fontSize: 14 }}>No chats yet.</Text> : null}
      {groups.map((entry) => {
        const collapsed = collapsedGroups.has(entry.group);
        return (
          <View key={entry.group} style={{ gap: 4 }}>
            <SectionHeader
              theme={theme}
              title={GROUP_TITLES[entry.group]}
              color={groupColor(entry.group, theme)}
              count={entry.rows.length}
              collapsed={collapsed}
              onPress={() => toggle(entry.group)}
            />
            {collapsed
              ? null
              : entry.rows.map((row) => (
                  <Row key={row.agentId} row={row} theme={theme} onOpen={onOpen ? () => onOpen(row.agentId) : undefined} />
                ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

function Row({ row, theme, onOpen }: { row: OverviewRow; theme: Theme; onOpen?: () => void }) {
  const { colors } = theme;
  const [hovered, setHovered] = useState(false);
  const where = [row.project, row.branch].filter(Boolean).join(" · ");
  return (
    <View onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${row.title}: ${row.reason}`}
        disabled={!onOpen}
        onPress={onOpen}
      >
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
            <View
              style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: row.unread ? colors.accent : "transparent" }}
              accessibilityLabel={row.unread ? "Unread" : undefined}
            />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 14, fontWeight: row.unread ? "600" : "400" }}>
                {row.title}
              </Text>
              {row.chatTitle ? (
                <Text numberOfLines={1} style={{ color: colors.foreground, opacity: 0.75, fontSize: 13 }}>
                  {row.chatTitle}
                </Text>
              ) : null}
              <Text numberOfLines={1} style={{ color: colors.foregroundMuted, fontSize: 12 }}>
                <Text style={{ color: groupColor(row.group, theme) }}>{row.reason}</Text>
                {where ? ` · ${where}` : ""}
              </Text>
            </View>
            {row.pr ? (
              <ExternalLink href={row.pr.url} accessibilityLabel={`Open PR #${row.pr.number} on GitHub`}>
                <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>#{row.pr.number}</Text>
              </ExternalLink>
            ) : null}
            <Text style={{ color: colors.foregroundMuted, fontSize: 12, minWidth: 28, textAlign: "right" }}>{ago(row.since)}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}
