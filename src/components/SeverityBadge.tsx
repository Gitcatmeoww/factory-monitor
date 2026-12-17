import { Badge } from "@chakra-ui/react";
import type { Severity } from "../lib/model";

const SEVERITY_STYLE: Record<Severity, { colorScheme: string; symbol: string; label: string }> = {
  critical: { colorScheme: "red", symbol: "⛔", label: "Critical" },
  warning: { colorScheme: "orange", symbol: "⚠", label: "Warning" },
  info: { colorScheme: "blue", symbol: "ℹ", label: "Info" },
};

/** Severity as symbol + word + colour, never colour alone. */
export function SeverityBadge({ severity }: { severity: Severity }) {
  const { colorScheme, symbol, label } = SEVERITY_STYLE[severity];
  return (
    <Badge colorScheme={colorScheme} variant="solid" fontSize="sm" px={2} py={0.5} textTransform="none">
      <span aria-hidden="true">{symbol} </span>
      {label}
    </Badge>
  );
}
