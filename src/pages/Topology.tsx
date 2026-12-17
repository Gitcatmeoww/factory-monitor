import { Box, Container, Heading, HStack, SimpleGrid, Text, Tooltip } from "@chakra-ui/react";
import { DataState } from "../components/DataState";
import { HealthBadge } from "../components/HealthBadge";
import type { ZoneSummary } from "../lib/model";
import type { Machine } from "../types";
import { useFactoryData } from "../state/FactoryData";

const MACHINE_LOOK: Record<Machine["status"], { symbol: string; word: string; bg: string; border: string }> = {
  error: { symbol: "✖", word: "Error", bg: "red.50", border: "red.500" },
  maintenance: { symbol: "🔧", word: "Maintenance", bg: "orange.50", border: "orange.400" },
  idle: { symbol: "⏸", word: "Idle", bg: "gray.100", border: "gray.400" },
  running: { symbol: "✔", word: "Running", bg: "white", border: "green.400" },
};

/**
 * Floor map: zones as panels, machines as tiles. Built from the machine list (the source the
 * rest of the app trusts), so it grows with new zones or machines and agrees with the dashboard.
 */
export function Topology() {
  const data = useFactoryData();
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
                          <Box bg={look.bg} borderWidth="2px" borderColor={look.border} borderRadius="md" p={2}>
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
    </Container>
  );
}
