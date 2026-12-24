import { createTheme } from "@mantine/core";

export const theme = createTheme({
  primaryColor: "violet",
  primaryShade: 6,
  defaultRadius: "md",
  fontFamily:
    '"Inter", "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif',
  fontFamilyMonospace: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
  headings: {
    fontFamily:
      '"Inter", "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif',
    fontWeight: "800",
  },
  colors: {
    brand: [
      "#f1edff",
      "#e0d8ff",
      "#c1aeff",
      "#9f81ff",
      "#8259ff",
      "#6c3df5",
      "#5a2fdb",
      "#4624ac",
      "#32197d",
      "#221152",
    ],
  },
});

export const SURFACE = "#0d1322";
export const SURFACE_BORDER = "rgba(255,255,255,0.08)";
export const PAGE_BG = "#070b14";
export const PANEL_BG = "rgba(255,255,255,0.035)";
export const GRADIENT_TEXT = (from: string, to: string) => ({
  backgroundImage: `linear-gradient(90deg, ${from}, #ffffff 55%, ${to})`,
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
});
