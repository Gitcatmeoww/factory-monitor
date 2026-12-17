import { extendTheme, type ThemeConfig } from "@chakra-ui/react";

// Dark control-room theme following high-performance HMI practice (ISA-101):
// grey means normal, colour appears only when something is abnormal, so a fault is the
// brightest thing on the screen. Components use these semantic tokens, never raw colours.

const config: ThemeConfig = { initialColorMode: "dark", useSystemColorMode: false };

export const theme = extendTheme({
  config,
  fonts: {
    heading: `Inter, "SF Pro Text", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif`,
    body: `Inter, "SF Pro Text", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif`,
    mono: `"JetBrains Mono", "SF Mono", Menlo, Consolas, monospace`,
  },
  semanticTokens: {
    colors: {
      // Surfaces
      "bg.canvas": "#0d1117",
      "bg.panel": "#151b23",
      "bg.raised": "#1c232c",
      "bg.hover": "#232b35",
      "border.subtle": "#252e38",
      "border.strong": "#36414d",
      // Text
      "fg.primary": "#f0f4f8",
      "fg.secondary": "#c9d1d9",
      "fg.muted": "#a3aeb9",
      // Normal equipment (deliberately grey)
      "equip.normal": "#8b96a2",
      "equip.normalFill": "#1f2730",
      // Abnormal states: the only saturated colours on screen
      "alarm.critical": "#ff5f56",
      "alarm.criticalBg": "rgba(255, 95, 86, 0.12)",
      "alarm.warning": "#f0b429",
      "alarm.warningBg": "rgba(240, 180, 41, 0.12)",
      "alarm.info": "#58a6ff",
      "alarm.infoBg": "rgba(88, 166, 255, 0.10)",
      "state.maintenance": "#a5b4fc",
      "state.maintenanceBg": "rgba(165, 180, 252, 0.10)",
      "state.idle": "#a3aeb9",
      "state.ok": "#3fb950", // running: Live indicator, status lamps, history timeline
      "accent": "#58a6ff", // selection and focus
      "accent.tint": "rgba(88, 166, 255, 0.05)", // selected area fill
      "overlay.faint": "rgba(255, 255, 255, 0.018)", // hover wash on large areas
      "overlay.hatch": "rgba(255, 255, 255, 0.06)", // "no data" hatching
    },
  },
  styles: {
    global: {
      "html, body": {
        bg: "bg.canvas",
        color: "fg.primary",
        fontFeatureSettings: `"tnum" 1, "cv11" 1`, // tabular numbers: values don't jiggle as they update
        WebkitFontSmoothing: "antialiased",
      },
    },
  },
  components: {
    Button: {
      baseStyle: { fontWeight: 600, borderRadius: "md" },
      variants: {
        // Quiet secondary action, e.g. Acknowledge: present but not louder than the alarm itself
        ack: {
          bg: "transparent",
          color: "fg.primary",
          border: "1px solid",
          borderColor: "border.strong",
          _hover: { bg: "bg.hover", borderColor: "fg.muted" },
          _disabled: { opacity: 0.5 },
        },
        chip: {
          bg: "bg.raised",
          color: "fg.secondary",
          border: "1px solid",
          borderColor: "border.subtle",
          fontWeight: 500,
          _hover: { bg: "bg.hover", color: "fg.primary" },
          _active: { bg: "bg.hover", color: "fg.primary", borderColor: "accent" },
        },
      },
    },
    Drawer: {
      baseStyle: {
        dialog: { bg: "bg.panel", color: "fg.primary", borderLeft: "1px solid", borderColor: "border.subtle" },
        header: { borderBottom: "1px solid", borderColor: "border.subtle" },
      },
    },
  },
});
