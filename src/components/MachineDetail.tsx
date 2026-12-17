import { Box, Heading, List, ListItem, SimpleGrid, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { outOfRange, readingsFor } from "../lib/telemetry";
import { formatAgo, formatClock } from "../lib/time";
import { useEvents } from "../hooks/useEvents";
import { useFactoryData } from "../state/FactoryData";
import { ReadingsTable } from "./ReadingsTable";

const STATUS_TEXT = { running: "Running", idle: "Idle", error: "Stopped (error)", maintenance: "In maintenance" } as const;

/** The "why" behind a problem: live readings against normal ranges, and what happened recently. */
export function MachineDetail({ machineId, now, children }: { machineId: string; now: number; children?: ReactNode }) {
  const { lookup } = useFactoryData();
  const events = useEvents();
  const machine = lookup?.machines.get(machineId);

  if (!machine) {
    return <Text color="gray.700">No machine data for “{machineId}”. Check the machine on the floor.</Text>;
  }

  const readings = readingsFor(machine.type, machine.telemetry, machine.status);
  const flagged = outOfRange(readings);
  const recent = (events.data ?? [])
    .filter((e) => e.machineId === machine.id)
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, 5);

  return (
    <SimpleGrid columns={{ base: 1, md: 2 }} spacing={6}>
      <Box>
        <Heading size="sm" mb={1}>
          {machine.name} — {STATUS_TEXT[machine.status]}
        </Heading>
        <Text fontSize="sm" color="gray.700" mb={2}>
          {flagged.length === 0
            ? "All readings in normal range."
            : `${flagged.length} reading${flagged.length > 1 ? "s" : ""} out of normal range: ${flagged.map((r) => r.label.toLowerCase()).join(", ")}.`}{" "}
          Readings from {formatClock(Date.parse(machine.lastUpdated))}.
        </Text>
        <ReadingsTable readings={readings} />
      </Box>
      {children && <Box gridColumn={{ md: "1 / -1" }}>{children}</Box>}
      <Box>
        <Heading size="sm" mb={2}>
          Recent events
        </Heading>
        {events.isLoading && <Text fontSize="sm">Loading events…</Text>}
        {events.isError && <Text fontSize="sm">Couldn't load events.</Text>}
        {events.data && recent.length === 0 && <Text fontSize="sm">No recent events for this machine.</Text>}
        <List spacing={2}>
          {recent.map((e) => (
            <ListItem key={e.id} fontSize="sm">
              <Text as="span" color="gray.600">
                {formatAgo(Date.parse(e.timestamp), now)}:{" "}
              </Text>
              {e.message}
            </ListItem>
          ))}
        </List>
      </Box>
    </SimpleGrid>
  );
}
