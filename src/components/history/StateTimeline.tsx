import { Box, Flex, Text } from "@chakra-ui/react";
import { Fragment } from "react";
import type { HistoryState, MachineTimeline, StateSegment } from "../../lib/history.types";
import { zoneCode } from "../../lib/layout";
import { PanelSection, SectionLabel } from "../SectionLabel";
import { formatUtcClock, formatUtcHour } from "../../lib/time";
import { STATE_LABEL } from "./format";

const HATCH = "repeating-linear-gradient(135deg, transparent 0 4px, var(--chakra-colors-overlay-hatch) 4px 8px)";

const STATE_STYLE: Record<HistoryState, { bg: string; bgImage?: string }> = {
  running: { bg: "state.ok" },
  fault: { bg: "alarm.critical" },
  maintenance: { bg: "state.maintenance" },
  idle: { bg: "state.idle" },
  unknown: { bg: "bg.raised", bgImage: HATCH },
};

const LEGEND: HistoryState[] = ["running", "fault", "maintenance", "idle", "unknown"];
const HOUR = 3_600_000;
const NAME_COL = "170px";

export function segmentTitle(s: StateSegment): string {
  const base = `${STATE_LABEL[s.state]} ${formatUtcClock(s.from)}–${formatUtcClock(s.to)} UTC`;
  return s.reason ? `${base} · ${s.reason}` : base;
}

function rowLabel(t: MachineTimeline): string {
  const parts = t.segments.map((s) => `${STATE_LABEL[s.state].toLowerCase()} ${formatUtcClock(s.from)}–${formatUtcClock(s.to)}`);
  return `${t.machineName}: ${parts.join(", ")}`;
}

/** Top-of-hour marks strictly inside the window. */
export function hourTicks(from: number, to: number): number[] {
  const ticks: number[] = [];
  for (let t = Math.ceil(from / HOUR) * HOUR; t < to; t += HOUR) if (t > from) ticks.push(t);
  return ticks;
}

function groupByZone(timelines: MachineTimeline[]): { zoneId: string; rows: MachineTimeline[] }[] {
  const groups: { zoneId: string; rows: MachineTimeline[] }[] = [];
  for (const t of timelines) {
    const last = groups[groups.length - 1];
    if (last && last.zoneId === t.zoneId) last.rows.push(t);
    else groups.push({ zoneId: t.zoneId, rows: [t] });
  }
  return groups;
}

export function StateTimeline({
  window,
  timelines,
  zoneName,
}: {
  window: { from: number; to: number };
  timelines: MachineTimeline[];
  zoneName: (zoneId: string) => string;
}) {
  const span = Math.max(window.to - window.from, 1);
  const pct = (ms: number) => `${(((ms - window.from) / span) * 100).toFixed(3)}%`;
  const widthPct = (s: StateSegment) => `${(((s.to - s.from) / span) * 100).toFixed(3)}%`;
  const ticks = hourTicks(window.from, window.to);
  const groups = groupByZone(timelines);

  const Grid = () => (
    <>
      {ticks.map((t) => (
        <Box key={t} position="absolute" top={0} bottom={0} left={pct(t)} w="1px" bg="border.strong" opacity={0.6} aria-hidden="true" />
      ))}
    </>
  );

  return (
    <PanelSection>
      <SectionLabel>Machine state over the shift</SectionLabel>
      {timelines.length === 0 ? (
        <Text fontSize="13px" color="fg.secondary">No machines in this window.</Text>
      ) : (
        <Box>
          {groups.map((g, gi) => (
            <Fragment key={g.zoneId}>
              <Flex align="baseline" gap={2} mt={gi === 0 ? 1 : 4} mb={1} data-testid="zone-header">
                <Text fontFamily="mono" fontSize="11px" color="fg.muted">{zoneCode(gi)}</Text>
                <Text fontSize="12px" fontWeight={600} color="fg.secondary">{zoneName(g.zoneId)}</Text>
              </Flex>
              {g.rows.map((t) => (
                <Flex key={t.machineId} align="center" h="24px" mb="4px" role="img" aria-label={rowLabel(t)} data-testid="timeline-row">
                  <Text w={NAME_COL} flexShrink={0} pr={3} fontSize="13px" color="fg.primary" noOfLines={1} aria-hidden="true">
                    {t.machineName}
                  </Text>
                  <Box position="relative" flex="1" h="18px" bg="bg.raised" borderRadius="3px" overflow="hidden">
                    {t.segments.map((s) => (
                      <Box
                        key={`${s.from}-${s.state}`}
                        data-testid="segment"
                        data-state={s.state}
                        title={segmentTitle(s)}
                        position="absolute"
                        top={0}
                        bottom={0}
                        left={pct(s.from)}
                        style={{ width: widthPct(s) }}
                        minW={s.to > s.from ? "2px" : undefined}
                        {...STATE_STYLE[s.state]}
                      />
                    ))}
                    <Grid />
                  </Box>
                </Flex>
              ))}
            </Fragment>
          ))}
          {/* Hour axis, aligned with the bars */}
          <Flex mt={1} aria-hidden="true">
            <Box w={NAME_COL} flexShrink={0} />
            <Box position="relative" flex="1" h="16px">
              {ticks.map((t) => (
                <Text key={t} data-testid="hour-tick-label" position="absolute" left={pct(t)} transform="translateX(-50%)" fontFamily="mono" fontSize="11px" color="fg.muted" whiteSpace="nowrap">
                  {formatUtcHour(t)}
                </Text>
              ))}
            </Box>
          </Flex>
          <Flex mt={3} gap={4} wrap="wrap" fontSize="12px" color="fg.secondary">
            {LEGEND.map((s) => (
              <Flex key={s} align="center" gap="6px">
                <Box w="10px" h="10px" borderRadius="2px" border="1px solid" borderColor="border.strong" {...STATE_STYLE[s]} aria-hidden="true" />
                {STATE_LABEL[s]}
              </Flex>
            ))}
            <Text color="fg.muted">Times in UTC</Text>
          </Flex>
        </Box>
      )}
    </PanelSection>
  );
}
