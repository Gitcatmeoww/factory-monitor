import { Box, Button, Container, Flex, Heading, SimpleGrid, Stat, StatHelpText, StatLabel, StatNumber, Text } from "@chakra-ui/react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { DataState } from "../components/DataState";
import { GroupDetail } from "../components/GroupDetail";
import { MachineProblemList } from "../components/MachineProblemList";
import { NewProblemsChip } from "../components/NewProblemsChip";
import { useHoldNew } from "../hooks/useHoldNew";
import { groupByMachine } from "../lib/groups";
import { ZoneCard } from "../components/ZoneCard";
import { countBySeverity } from "../lib/alerts";
import type { ZoneSummary } from "../lib/model";
import { formatProblemTime } from "../lib/time";
import { isReady, useFactoryData, useNow } from "../state/FactoryData";
import { useMemo } from "react";

const TOP_MACHINES = 5;

/**
 * Start-of-shift screen, read top to bottom: how is the floor, which zone first, what exactly.
 * Every number is computed from machines and alerts, not from the zone config.
 */
export function Dashboard() {
  const data = useFactoryData();
  const now = useNow();
  const navigate = useNavigate();

  const machines = data.machines.data ?? [];
  const running = machines.filter((m) => m.status === "running").length;
  const openCounts = countBySeverity(data.problems, { openOnly: true });
  const ready = isReady(data);
  const { shown, fresh, reveal, recent } = useHoldNew(data.problems, ready);
  const { active } = useMemo(() => groupByMachine(shown), [shown]);

  return (
    <Container maxW="container.xl" py={6}>
      <DataState<ZoneSummary[]>
        what="the factory floor"
        isLoading={!ready && (data.zones.isLoading || data.machines.isLoading || data.alerts.isLoading)}
        error={ready ? null : (data.zones.error ?? data.machines.error ?? data.alerts.error)}
        data={ready ? data.zoneSummaries : undefined}
        isEmpty={(z) => z.length === 0}
        emptyMessage="No zones are configured."
        emptyHint="Ask a supervisor to check the factory setup."
        onRetry={data.refetchAll}
      >
        {(zones) => (
          <>
            <SimpleGrid columns={{ base: 2, md: 4 }} spacing={4} mb={6}>
              <Summary label="Critical, unacknowledged" value={openCounts.critical} tone={openCounts.critical > 0 ? "red.700" : undefined} />
              <Summary label="Warnings, unacknowledged" value={openCounts.warning} tone={openCounts.warning > 0 ? "orange.700" : undefined} />
              <Summary label="Machines running" value={`${running} / ${machines.length}`} help={`${machines.length - running} stopped`} />
              <Summary label="Zones" value={zones.length} help={`${zones.filter((z) => z.health !== "healthy").length} need attention`} />
            </SimpleGrid>

            <Heading size="md" mb={3}>
              Zones, worst first
            </Heading>
            <SimpleGrid columns={{ base: 1, md: 2, xl: 4 }} spacing={4} mb={8}>
              {zones.map((z) => (
                <ZoneCard key={z.id} zone={z} onViewProblems={(id) => navigate(`/alerts?zone=${encodeURIComponent(id)}`)} />
              ))}
            </SimpleGrid>

            <Flex justify="space-between" align="center" mb={3} wrap="wrap" gap={2}>
              <Heading size="md">Machines needing attention</Heading>
              <NewProblemsChip fresh={fresh} onShow={reveal} />
              <Button as={RouterLink} to="/alerts" size="sm" variant="link" ml="auto">
                All problems ({active.length} machines) →
              </Button>
            </Flex>
            {active.length === 0 ? (
              <Box borderWidth="1px" borderRadius="md" bg="white" p={4}>
                <Text fontSize="lg">✔ Nothing needs attention. New problems appear here automatically.</Text>
              </Box>
            ) : (
              <>
                <MachineProblemList
                  groups={active}
                  handled={[]}
                  limit={TOP_MACHINES}
                  now={now}
                  formatTime={formatProblemTime}
                  onAcknowledge={data.acknowledge}
                  pendingIds={data.pendingIds}
                  highlightIds={recent}
                  renderDetail={(g) => <GroupDetail group={g} now={now} />}
                />
                {active.length > TOP_MACHINES && (
                  <Text mt={2} color="gray.700">
                    + {active.length - TOP_MACHINES} more machines on the Problems page.
                  </Text>
                )}
              </>
            )}
          </>
        )}
      </DataState>
    </Container>
  );
}

function Summary({ label, value, help, tone }: { label: string; value: number | string; help?: string; tone?: string }) {
  return (
    <Stat bg="white" borderWidth="1px" borderRadius="md" p={4}>
      <StatLabel color="gray.700">{label}</StatLabel>
      <StatNumber fontSize="3xl" color={tone}>
        {value}
      </StatNumber>
      {help && <StatHelpText mb={0}>{help}</StatHelpText>}
    </Stat>
  );
}
