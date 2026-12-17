import { Button, Card, CardBody, Heading, HStack, Stack, Text } from "@chakra-ui/react";
import type { Health, ZoneSummary } from "../lib/model";
import { HealthBadge } from "./HealthBadge";

const BORDER_COLOR: Record<Health, string> = {
  faulted: "red.500",
  degraded: "orange.400",
  healthy: "green.500",
};

function openProblemsText(zone: ZoneSummary): string {
  const parts = [
    zone.openCritical > 0 && `${zone.openCritical} critical`,
    zone.openWarning > 0 && `${zone.openWarning} warning`,
    zone.openInfo > 0 && `${zone.openInfo} info`,
  ].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : "No open problems";
}

export function ZoneCard({
  zone,
  onViewProblems,
}: {
  zone: ZoneSummary;
  onViewProblems: (zoneId: string) => void;
}) {
  return (
    <Card borderLeftWidth="6px" borderLeftColor={BORDER_COLOR[zone.health]} data-testid="zone-card">
      <CardBody>
        <Stack spacing={2}>
          <HStack justify="space-between" align="flex-start">
            <Heading size="md">{zone.name}</Heading>
            <HealthBadge health={zone.health} />
          </HStack>
          <Text fontSize="lg">
            {zone.running} of {zone.machineCount} running
          </Text>
          <Text fontSize="md" fontWeight={zone.openCritical > 0 ? "bold" : "normal"}>
            {openProblemsText(zone)}
          </Text>
          {zone.machineCount !== zone.reportedMachineCount && (
            <Text fontSize="sm" color="gray.600">
              Config says {zone.reportedMachineCount} machines; {zone.machineCount} reporting
            </Text>
          )}
          <Button
            alignSelf="flex-start"
            variant="outline"
            onClick={() => onViewProblems(zone.id)}
            aria-label={`View problems in ${zone.name}`}
          >
            View problems
          </Button>
        </Stack>
      </CardBody>
    </Card>
  );
}
