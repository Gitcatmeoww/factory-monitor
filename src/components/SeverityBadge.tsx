import { Box } from "@chakra-ui/react";
import type { Severity } from "../lib/model";

/** Semantic theme tokens per severity, shared by badges and row severity bars. */
export const SEVERITY_STYLE: Record<Severity, { fg: string; bg: string; symbol: string; label: string }> = {
  critical: { fg: "alarm.critical", bg: "alarm.criticalBg", symbol: "◆", label: "Critical" },
  warning: { fg: "alarm.warning", bg: "alarm.warningBg", symbol: "▲", label: "Warning" },
  info: { fg: "alarm.info", bg: "alarm.infoBg", symbol: "●", label: "Info" },
};

/** Severity as symbol + word + colour, never colour alone. */
export function SeverityBadge({ severity }: { severity: Severity }) {
  const { fg, bg, symbol, label } = SEVERITY_STYLE[severity];
  return (
    <Box
      as="span"
      display="inline-flex"
      alignItems="center"
      gap="4px"
      h="20px"
      px="6px"
      bg={bg}
      color={fg}
      borderRadius="4px"
      fontSize="11px"
      fontWeight={700}
      letterSpacing="0.06em"
      textTransform="uppercase"
      whiteSpace="nowrap"
      flexShrink={0}
    >
      <span aria-hidden="true" style={{ fontSize: "9px" }}>
        {symbol}
      </span>
      {label}
    </Box>
  );
}
