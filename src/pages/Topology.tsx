import {
  Box,
  Container,
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerHeader,
  DrawerOverlay,
  Heading,
  HStack,
  SimpleGrid,
  Stack,
  Text,
  Tooltip,
} from "@chakra-ui/react";
import { useMemo, useState } from "react";
import { GroupDetail } from "../components/GroupDetail";
import { MachineDetail } from "../components/MachineDetail";
import { ProblemList } from "../components/ProblemList";
import { groupByMachine } from "../lib/groups";
import { formatProblemTime } from "../lib/time";
import { DataState } from "../components/DataState";
import { HealthBadge } from "../components/HealthBadge";
import type { ZoneSummary } from "../lib/model";
import type { Machine } from "../types";
import { useFactoryData, useNow } from "../state/FactoryData";

const MACHINE_LOOK: Record<Machine["status"], { symbol: string; word: string; bg: string; border: string }> = {
  error: { symbol: "✖", word: "Error", bg: "red.50", border: "red.500" },
  maintenance: { symbol: "🔧", word: "Maintenance", bg: "orange.50", border: "orange.400" },
  idle: { symbol: "⏸", word: "Idle", bg: "gray.100", border: "gray.400" },
  running: { symbol: "✔", word: "Running", bg: "white", border: "green.400" },
};

/**
 * Floor map: zones as panels, machines as tiles. Clicking a tile opens the same details the
 * Problems page shows, so the map is a way in, not a dead end. Built from the machine list (the source the
 * rest of the app trusts), so it grows with new zones or machines and agrees with the dashboard.
 */
export function Topology() {
  const data = useFactoryData();
  const now = useNow();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const groups = useMemo(() => {
    const { active, handled } = groupByMachine(data.problems);
    return new Map([...active, ...handled].map((g) => [g.machineId, g]));
  }, [data.problems]);
  const selected = selectedId ? data.lookup?.machines.get(selectedId) : undefined;
  const selectedGroup = selectedId ? groups.get(selectedId) : undefined;
  const selectedProblems = selectedGroup ? [...selectedGroup.open, ...selectedGroup.acknowledged] : [];
  const loading = data.zones.isLoading || data.machines.isLoading;
  const error = data.zones.error ?? data.machines.error;
  const openByMachine = new Map<string, number>();
  for (const p of data.problems) if (!p.acknowledged) openByMachine.set(p.machineId, (openByMachine.get(p.machineId) ?? 0) + 1);

  return (
    <Container maxW="container.xl" py={6}>
      <Heading size="lg" mb={4}>
        Floor map
      </Heading>
      <DataState<ZoneSummary[]>
        what="the floor map"
        isLoading={loading}
        error={error}
        data={loading || error ? undefined : data.zoneSummaries}
        isEmpty={(z) => z.length === 0}
        onRetry={() => {
          void data.zones.refetch();
          void data.machines.refetch();
        }}
      >
        {(zones) => (
          <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
            {zones.map((zone) => {
              const machines = (data.machines.data ?? []).filter((m) => m.zoneId === zone.id);
              return (
                <Box key={zone.id} bg="white" borderWidth="1px" borderRadius="md" p={4} data-testid="topology-zone">
                  <HStack justify="space-between" mb={3}>
                    <Heading size="sm">{zone.name}</Heading>
                    <HealthBadge health={zone.health} />
                  </HStack>
                  <SimpleGrid minChildWidth="140px" spacing={2}>
                    {machines.map((m) => {
                      const look = MACHINE_LOOK[m.status];
                      const openCount = openByMachine.get(m.id) ?? 0;
                      return (
                        <Tooltip key={m.id} label={`${m.name}: ${look.word}${openCount ? `, ${openCount} open problem(s)` : ""}`}>
                          <Box
                            as="button"
                            type="button"
                            textAlign="left"
                            w="100%"
                            onClick={() => setSelectedId(m.id)}
                            aria-label={`${m.name}: ${look.word}${openCount ? `, ${openCount} open problems` : ""}. Show details`}
                            bg={look.bg}
                            borderWidth="2px"
                            borderColor={look.border}
                            borderRadius="md"
                            p={2}
                            _hover={{ boxShadow: "md" }}
                            _focusVisible={{ outline: "2px solid", outlineColor: "blue.500" }}
                          >
                            <Text fontWeight="semibold" fontSize="sm" noOfLines={1}>
                              {m.name}
                            </Text>
                            <Text fontSize="xs">
                              <span aria-hidden>{look.symbol}</span> {look.word}
                              {openCount > 0 && ` · ${openCount} open`}
                            </Text>
                          </Box>
                        </Tooltip>
                      );
                    })}
                  </SimpleGrid>
                  {machines.length === 0 && <Text fontSize="sm">No machines reporting in this zone.</Text>}
                </Box>
              );
            })}
          </SimpleGrid>
        )}
      </DataState>

      <Drawer isOpen={!!selected} onClose={() => setSelectedId(null)} placement="right" size="lg">
        <DrawerOverlay />
        <DrawerContent>
          <DrawerCloseButton />
          <DrawerHeader>{selected?.name}</DrawerHeader>
          <DrawerBody>
            {selected && (
              <Stack spacing={5}>
                {selectedProblems.length > 0 ? (
                  <ProblemList
                    problems={selectedProblems}
                    now={now}
                    formatTime={formatProblemTime}
                    onAcknowledge={data.acknowledge}
                    pendingIds={data.pendingIds}
                    compact
                  />
                ) : (
                  <Text>✔ No problems reported for this machine.</Text>
                )}
                {selectedGroup ? (
                  <GroupDetail group={selectedGroup} now={now} />
                ) : (
                  <MachineDetail machineId={selected.id} now={now} />
                )}
              </Stack>
            )}
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </Container>
  );
}
