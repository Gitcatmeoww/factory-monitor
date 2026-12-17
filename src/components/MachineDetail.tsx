import { Box, Flex, Stack, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { outOfRange, readingsFor } from "../lib/telemetry";
import { formatClock, formatWhen } from "../lib/time";
import { useEvents } from "../hooks/useEvents";
import { useFactoryData } from "../state/FactoryData";
import type { Machine } from "../types";
import { ReadingGauges } from "./ReadingGauges";
import { PanelSection, SectionLabel } from "./SectionLabel";

// Running gets a green dot (the "OK" operators expect); abnormal states get their alarm colour.
const STATUS_STYLE: Record<Machine["status"], { label: string; color: string; bg: string }> = {
  running: { label: "Running", color: "state.ok", bg: "bg.raised" },
  idle: { label: "Idle", color: "state.idle", bg: "bg.raised" },
  error: { label: "Stopped (error)", color: "alarm.critical", bg: "alarm.criticalBg" },
  maintenance: { label: "In maintenance", color: "state.maintenance", bg: "state.maintenanceBg" },
};

/** Machine status as a small pill: dot + word, never colour alone. */
export function MachineStatusPill({ status }: { status: Machine["status"] }) {
  const s = STATUS_STYLE[status];
  return (
    <Flex
      as="span"
      display="inline-flex"
      align="center"
      gap="6px"
      h="22px"
      px={2}
      borderRadius="full"
      border="1px solid"
      borderColor="border.subtle"
      bg={s.bg}
      color={s.color}
      fontSize="12px"
      fontWeight={600}
      whiteSpace="nowrap"
    >
      <Box as="span" aria-hidden="true" w="6px" h="6px" borderRadius="full" bg="currentColor" />
      {s.label}
    </Flex>
  );
}

const mutedSmall = { fontSize: "13px", color: "fg.muted" } as const;

/** The "why" behind a problem: live readings against normal ranges, and what happened recently. */
export function MachineDetail({ machineId, now, children }: { machineId: string; now: number; children?: ReactNode }) {
  const { lookup } = useFactoryData();
  const events = useEvents();
  const machine = lookup?.machines.get(machineId);

  if (!machine) {
    return (
      <Text {...mutedSmall} color="fg.secondary">
        No machine data for “{machineId}”. Check the machine on the floor.
      </Text>
    );
  }

  const readings = readingsFor(machine.type, machine.telemetry, machine.status);
  const flagged = outOfRange(readings);
  const recent = (events.data ?? [])
    .filter((e) => e.machineId === machine.id)
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, 5);

  return (
    <Stack spacing={4}>
      <PanelSection>
        <SectionLabel
          aside={
            <Text as="span" fontSize="11px" color="fg.muted" sx={{ fontVariantNumeric: "tabular-nums" }}>
              as of {formatClock(Date.parse(machine.lastUpdated))}
            </Text>
          }
        >
          Live readings
        </SectionLabel>
        <Text fontSize="13px" mb={2} color={flagged.length === 0 ? "fg.muted" : "fg.secondary"}>
          {flagged.length === 0
            ? "All readings in normal range."
            : `${flagged.length} reading${flagged.length > 1 ? "s" : ""} out of normal range: ${flagged.map((r) => r.label.toLowerCase()).join(", ")}.`}
        </Text>
        <ReadingGauges readings={readings} />
      </PanelSection>
      {children}
      <PanelSection>
        <SectionLabel>Recent events</SectionLabel>
        {events.isLoading && <Text {...mutedSmall}>Loading events…</Text>}
        {events.isError && <Text {...mutedSmall}>Couldn't load events.</Text>}
        {events.data && recent.length === 0 && <Text {...mutedSmall}>No recent events for this machine.</Text>}
        {recent.length > 0 && (
          <Box as="ul" listStyleType="none" m={0} p={0}>
            {recent.map((e) => (
              <Flex
                as="li"
                key={e.id}
                gap={3}
                py={1.5}
                fontSize="13px"
                borderTop="1px solid"
                borderTopColor="border.subtle"
                _first={{ borderTop: "none" }}
              >
                <Text
                  as="span"
                  flexShrink={0}
                  w="88px"
                  color="fg.muted"
                  sx={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {formatWhen(Date.parse(e.timestamp), now)}
                </Text>
                <Text as="span" color="fg.secondary">
                  {e.message}
                </Text>
              </Flex>
            ))}
          </Box>
        )}
      </PanelSection>
    </Stack>
  );
}
