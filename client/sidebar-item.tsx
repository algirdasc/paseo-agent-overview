import type { PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import { SCREEN_ID } from "./screen";
import { useOverview } from "./use-overview";

const POLL_MS = 15_000;

/** "Overview" in the sidebar header, with how many chats need you. */
export function OverviewSidebarItem({ currentScreen, openScreen, theme }: PluginSidebarItemProps) {
  const { data } = useOverview(POLL_MS);
  const count = data?.rows.filter((row) => row.group === "needs-you").length ?? 0;
  return (
    <SidebarRow
      icon="LayoutList"
      label="Overview"
      active={currentScreen?.screenId === SCREEN_ID}
      onPress={() => openScreen({ screenId: SCREEN_ID })}
      trailing={
        count > 0 ? (
          <View
            style={{
              minWidth: 18,
              height: 18,
              paddingHorizontal: 5,
              borderRadius: 9,
              backgroundColor: theme.colors.statusDanger,
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel={`${count} chats need you`}
          >
            <Text style={{ color: "#ffffff", fontSize: 11, fontWeight: "600" }}>{count}</Text>
          </View>
        ) : null
      }
    />
  );
}
