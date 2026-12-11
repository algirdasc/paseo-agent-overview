import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

/** Chats only, or chats beside / above the workspaces-by-label view. */
export const LAYOUTS = ["chats", "side-by-side", "stacked"] as const;
export type Layout = (typeof LAYOUTS)[number];

export const overviewSettings = defineSettings({
  id: "overview",
  scope: "host",
  version: 1,
  schema: z.object({
    layout: z.enum(LAYOUTS).catch("chats"),
  }),
});
