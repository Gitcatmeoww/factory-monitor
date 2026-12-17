import { SimpleGrid, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";
import type { ShiftHistory } from "../../lib/history.types";
import { PanelSection, SectionLabel } from "../SectionLabel";

export type AvailabilityTone = "ok" | "warning" | "critical" | "none";

const TONE_COLOR: Record<AvailabilityTone, string> = {
  ok: "fg.primary",
  warning: "alarm.warning",
  critical: "alarm.critical",
  none: "fg.muted",
};

/** ≥85% reads as normal, 60–85% as a warning, below 60% as critical. */
export function availabilityTone(value: number | null): AvailabilityTone {
  if (value === null) return "none";
  if (value >= 0.85) return "ok";
  if (value >= 0.6) return "warning";
  return "critical";
}

export function formatPercent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

function Tile({ label, value, sub, color = "fg.primary", tone }: { label: string; value: ReactNode; sub?: string; color?: string; tone?: string }) {
  return (
    <PanelSection data-testid={`kpi-${label}`}>
      <SectionLabel as="h3">{label}</SectionLabel>
      <Text fontSize="32px" lineHeight="40px" fontWeight={600} color={color} data-tone={tone}>
        {value}
      </Text>
      {sub && (
        <Text fontSize="12px" color="fg.secondary" mt={1}>
          {sub}
        </Text>
      )}
    </PanelSection>
  );
}

export function KpiTiles({
  history,
  running,
  total,
}: {
  history: Pick<ShiftHistory, "availability" | "stops" | "faultStops" | "totalAlerts" | "skippedAlerts">;
  running: number;
  total: number;
}) {
  const tone = availabilityTone(history.availability);
  return (
    <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} spacing={4}>
      <Tile
        label="Availability"
        value={formatPercent(history.availability)}
        sub="share of machine-time running"
        color={TONE_COLOR[tone]}
        tone={tone}
      />
      <Tile label="Stops" value={history.stops} sub={`${history.faultStops} from faults`} />
      <Tile
        label="Alerts"
        value={history.totalAlerts}
        sub={history.skippedAlerts > 0 ? `${history.skippedAlerts} skipped: bad timestamp` : undefined}
      />
      <Tile label="Running now" value={`${running}/${total}`} sub="machines running" />
    </SimpleGrid>
  );
}
