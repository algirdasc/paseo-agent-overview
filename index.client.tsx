import type { PluginClientContext } from "@getpaseo/plugin/client";
import { OverviewScreen, SCREEN_ID } from "./client/screen";
import { OverviewSidebarItem } from "./client/sidebar-item";

export default function contribute(client: PluginClientContext) {
  const removeScreen = client.addScreen({ id: SCREEN_ID, title: "Overview", Component: OverviewScreen });
  const removeItem = client.addSidebarHeaderItem({ id: "overview", title: "Overview", Component: OverviewSidebarItem });
  return () => {
    removeItem();
    removeScreen();
  };
}
