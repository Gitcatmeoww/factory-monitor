import { Badge } from "@chakra-ui/react";
import type { Health } from "../lib/model";

export const HEALTH_STYLE: Record<Health, { colorScheme: string; symbol: string; label: string }> = {
  faulted: { colorScheme: "red", symbol: "✖", label: "Faulted" },
  degraded: { colorScheme: "orange", symbol: "▲", label: "Degraded" },
  healthy: { colorScheme: "green", symbol: "✔", label: "Healthy" },
};

/** Zone health as symbol + word + colour, never colour alone. */
export function HealthBadge({ health }: { health: Health }) {
  const { colorScheme, symbol, label } = HEALTH_STYLE[health];
  return (
    <Badge colorScheme={colorScheme} variant="subtle" fontSize="sm" px={2} py={0.5} textTransform="none">
      <span aria-hidden="true">{symbol} </span>
      {label}
    </Badge>
  );
}
