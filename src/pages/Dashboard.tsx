import { Box, Button, Container, Flex, Heading, SimpleGrid, Stat, StatHelpText, StatLabel, StatNumber, Text } from "@chakra-ui/react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { DataState } from "../components/DataState";
import { MachineDetail } from "../components/MachineDetail";
import { ProblemList } from "../components/ProblemList";
import { ZoneCard } from "../components/ZoneCard";
import { countBySeverity } from "../lib/alerts";
import type { ZoneSummary } from "../lib/model";
import { formatProblemTime } from "../lib/time";
import { useFactoryData, useNow } from "../state/FactoryData";

const TOP_PROBLEMS = 5;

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
  const open = data.problems.filter((p) => !p.acknowledged);
  const openCounts = countBySeverity(data.problems, { openOnly: true });
  const loading = data.zones.isLoading || data.machines.isLoading || data.alerts.isLoading;
  const error = data.zones.error ?? data.machines.error ?? data.alerts.error;
  const retry = () => {
    void data.zones.refetch();
    void data.machines.refetch();
    void data.alerts.refetch();
  };

  return (
    <Container maxW="container.xl" py={6}>
      <DataState<ZoneSummary[]>
        what="the factory floor"
        isLoading={loading}
        error={error}
        data={loading || error ? undefined : data.zoneSummaries}
        isEmpty={(z) => z.length === 0}
        emptyMessage="No zones are configured."
        emptyHint="Ask a supervisor to check the factory setup."
        onRetry={retry}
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

            <Flex justify="space-between" align="baseline" mb={3}>
              <Heading size="md">Needs attention now</Heading>
              <Button as={RouterLink} to="/alerts" size="sm" variant="link">
                All problems ({data.problems.length}) →
              </Button>
            </Flex>
            {open.length === 0 ? (
              <Box borderWidth="1px" borderRadius="md" bg="white" p={4}>
                <Text>✔ Nothing needs attention. New problems appear here automatically.</Text>
              </Box>
            ) : (
              <>
                <ProblemList
                  problems={open.slice(0, TOP_PROBLEMS)}
                  now={now}
                  formatTime={formatProblemTime}
                  onAcknowledge={data.acknowledge}
                  pendingIds={data.pendingIds}
                  renderDetail={(p) => <MachineDetail problem={p} now={now} />}
                />
                {open.length > TOP_PROBLEMS && (
                  <Text mt={2} fontSize="sm" color="gray.700">
                    + {open.length - TOP_PROBLEMS} more on the Problems page.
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
