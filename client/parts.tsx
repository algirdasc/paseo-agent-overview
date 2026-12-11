import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import type { Group } from "../shared/overview";

export type Theme = PluginScreenProps["theme"];

export function groupColor(group: Group, theme: Theme): string {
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

export const PANE_CONTENT = { paddingHorizontal: 16, paddingBottom: 16, gap: 16, maxWidth: 960, width: "100%", alignSelf: "center" } as const;

export function SectionHeader({
  theme,
  title,
  color,
  count,
  collapsed,
  onPress,
}: {
  theme: Theme;
  title: string;
  color: string;
  count: number;
  collapsed: boolean;
  onPress: () => void;
}) {
  const { colors } = theme;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${count}, ${collapsed ? "collapsed" : "expanded"}`}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4 }}
    >
      <Icon name={collapsed ? "ChevronRight" : "ChevronDown"} size={14} color={colors.foregroundMuted} />
      <Text style={{ color, fontSize: 13, fontWeight: "600" }}>{title}</Text>
      <Text style={{ color: colors.foregroundMuted, fontSize: 13 }}>{count}</Text>
    </Pressable>
  );
}

export function Banner({ theme, text }: { theme: Theme; text: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center", padding: 10, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.statusWarning }}>
      <Icon name="TriangleAlert" size={14} color={theme.colors.statusWarning} />
      <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: 13 }}>{text}</Text>
    </View>
  );
}

