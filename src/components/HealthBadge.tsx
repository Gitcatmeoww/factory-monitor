import { Box } from "@chakra-ui/react";
import type { Health } from "../lib/model";

/**
 * Zone health as symbol + word + colour, never colour alone. Healthy is deliberately grey:
 * colour is reserved for abnormal states.
 */
export const HEALTH_STYLE: Record<Health, { fg: string; dot: string; symbol: string; label: string }> = {
  faulted: { fg: "alarm.critical", dot: "alarm.critical", symbol: "◆", label: "Faulted" },
  degraded: { fg: "alarm.warning", dot: "alarm.warning", symbol: "▲", label: "Degraded" },
  healthy: { fg: "fg.secondary", dot: "equip.normal", symbol: "●", label: "Healthy" },
};

export function HealthBadge({ health }: { health: Health }) {
  const { fg, dot, symbol, label } = HEALTH_STYLE[health];
  return (
    <Box
      as="span"
      display="inline-flex"
      alignItems="center"
      gap="6px"
      fontSize="12px"
      fontWeight={health === "healthy" ? 500 : 600}
      color={fg}
      whiteSpace="nowrap"
    >
      <Box as="span" aria-hidden="true" color={dot} fontSize="8px">
        {symbol}
      </Box>
      {label}
    </Box>
  );
}
