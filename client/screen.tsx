import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { ExternalLink, Icon, Loading, ScrollView } from "@getpaseo/plugin/client/ui";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { GROUP_TITLES, GROUPS, type Group, type OverviewRow } from "../shared/overview";
import { useOverview } from "./use-overview";

export const SCREEN_ID = "overview";
const POLL_MS = 5_000;

type Theme = PluginScreenProps["theme"];

function groupColor(group: Group, theme: Theme): string {
  const { colors } = theme;
  switch (group) {
    case "needs-you":
      return colors.statusDanger;
    case "working":
      return colors.accent;
    case "waiting-ci":
      return colors.statusWarning;
    case "ready":
      return colors.statusSuccess;
    default:
      return colors.foregroundMuted;
  }
}

/** "4m", "3h", "2d": how long a chat has been in its state. */
export function ago(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

export function OverviewScreen({ theme, navigation }: PluginScreenProps) {
  const { data, error, refresh } = useOverview(POLL_MS);
  // Every group starts expanded; tapping a header collapses it.
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<Group>>(new Set());
  const { colors } = theme;

  const groups = useMemo(() => {
    const byGroup = new Map<Group, OverviewRow[]>(GROUPS.map((group) => [group, []]));
    for (const row of data?.rows ?? []) byGroup.get(row.group)?.push(row);
    return GROUPS.map((group) => ({ group, rows: byGroup.get(group) ?? [] })).filter(({ rows }) => rows.length > 0);
  }, [data]);

  if (!data && !error) return <Loading />;

  const toggle = (group: Group) =>
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 16, maxWidth: 960, width: "100%", alignSelf: "center" }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        {groups.map(({ group, rows }) => (
          <View
            key={group}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: colors.surface1 }}
          >
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: groupColor(group, theme) }} />
            <Text style={{ color: colors.foreground, fontSize: 13 }}>
              {GROUP_TITLES[group]} {rows.length}
            </Text>
          </View>
        ))}
        <View style={{ flexGrow: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Refresh" onPress={refresh} hitSlop={8} style={{ padding: 4 }}>
          <Icon name="RotateCw" size={16} color={colors.foregroundMuted} />
        </Pressable>
      </View>

      {error ? <Banner theme={theme} text={`Could not load the overview: ${error}`} /> : null}
      {data?.githubError ? <Banner theme={theme} text={`PR status unavailable: ${data.githubError}`} /> : null}
      {data && data.rows.length === 0 ? (
        <Text style={{ color: colors.foregroundMuted, fontSize: 14 }}>No chats yet.</Text>
      ) : null}

      {groups.map(({ group, rows }) => {
        const collapsed = collapsedGroups.has(group);
        return (
          <View key={group} style={{ gap: 4 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${GROUP_TITLES[group]}, ${rows.length} chats, ${collapsed ? "collapsed" : "expanded"}`}
              onPress={() => toggle(group)}
              style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4 }}
            >
              <Icon name={collapsed ? "ChevronRight" : "ChevronDown"} size={14} color={colors.foregroundMuted} />
              <Text style={{ color: groupColor(group, theme), fontSize: 13, fontWeight: "600" }}>{GROUP_TITLES[group]}</Text>
              <Text style={{ color: colors.foregroundMuted, fontSize: 13 }}>{rows.length}</Text>
            </Pressable>
            {collapsed
              ? null
              : rows.map((row) => (
                  <Row
                    key={row.agentId}
                    row={row}
                    theme={theme}
                    onOpen={navigation ? () => navigation.openAgent({ agentId: row.agentId }) : undefined}
                  />
                ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

function Banner({ theme, text }: { theme: Theme; text: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center", padding: 10, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.statusWarning }}>
      <Icon name="TriangleAlert" size={14} color={theme.colors.statusWarning} />
      <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 13 }}>{text}</Text>
    </View>
  );
}

function Row({ row, theme, onOpen }: { row: OverviewRow; theme: Theme; onOpen?: () => void }) {
  const { colors } = theme;
  const [hovered, setHovered] = useState(false);
  const where = [row.project, row.branch ?? row.workspace].filter(Boolean).join(" · ");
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
