import { Box, Flex, Heading, HStack, Text } from "@chakra-ui/react";
import { Fragment } from "react";
import type { LayoutZone } from "../lib/layout";
import type { Machine } from "../types";
import { HEALTH_STYLE } from "./HealthBadge";

export interface OpenCounts {
  critical: number;
  warning: number;
  info: number;
}

export interface FloorLayoutProps {
  zones: LayoutZone[];
  openByMachine: Map<string, OpenCounts>;
  selectedZoneId?: string | null;
  selectedMachineId?: string | null;
  /** Click a zone header to filter to it; click the selected zone again to clear (null). */
  onSelectZone: (zoneId: string | null) => void;
  onSelectMachine: (machineId: string) => void;
}

export const MACHINE_LOOK: Record<Machine["status"], { symbol: string; word: string; bg: string; border: string }> = {
  error: { symbol: "✖", word: "Error", bg: "red.50", border: "red.500" },
  maintenance: { symbol: "🔧", word: "Maintenance", bg: "orange.50", border: "orange.400" },
  idle: { symbol: "⏸", word: "Idle", bg: "gray.100", border: "gray.400" },
  running: { symbol: "✔", word: "Running", bg: "green.50", border: "green.400" },
};

const LEGEND_ORDER: Machine["status"][] = ["running", "error", "maintenance", "idle"];

/** "1 critical, 2 warning" for the non-zero severities, or "" when nothing is open. */
export function openSummary(counts: OpenCounts | undefined): string {
  if (!counts) return "";
  return (["critical", "warning", "info"] as const)
    .filter((s) => counts[s] > 0)
    .map((s) => `${counts[s]} ${s}`)
    .join(", ");
}

const totalOpen = (c: OpenCounts | undefined) => (c ? c.critical + c.warning + c.info : 0);

/**
 * Live floor layout for supervisors and the plant manager: zones left to right in line order
 * with flow arrows, machines inside in station order. Data comes only via props, so it agrees
 * with the problem list; zones and machines the layout config doesn't know are still shown.
 */
export function FloorLayout({
  zones,
  openByMachine,
  selectedZoneId = null,
  selectedMachineId = null,
  onSelectZone,
  onSelectMachine,
}: FloorLayoutProps) {
  return (
    <Box as="section" aria-labelledby="floor-layout-heading">
      <Flex justify="space-between" align="center" wrap="wrap" gap={2} mb={3}>
        <Heading id="floor-layout-heading" size="md">
          Floor layout (live)
        </Heading>
        <HStack spacing={4} fontSize="sm" aria-label="Legend" role="list">
          {LEGEND_ORDER.map((s) => (
            <HStack key={s} spacing={1} role="listitem">
              <Box as="span" aria-hidden="true" w={3} h={3} borderRadius="sm" borderWidth="2px" borderColor={MACHINE_LOOK[s].border} bg={MACHINE_LOOK[s].bg} />
              <span aria-hidden="true">{MACHINE_LOOK[s].symbol}</span>
              <span>{MACHINE_LOOK[s].word}</span>
            </HStack>
          ))}
        </HStack>
      </Flex>

      {zones.length === 0 ? (
        <Text color="gray.600">No zones to show.</Text>
      ) : (
        <Flex wrap={{ base: "wrap", md: "nowrap" }} align="stretch" gap={2}>
          {zones.map((lz, i) => (
            <Fragment key={lz.zone.id}>
              {i > 0 && (
                <Flex aria-hidden="true" data-testid="flow-arrow" align="center" fontSize="2xl" color="gray.500" px={1}>
                  →
                </Flex>
              )}
              <ZonePanel
                layoutZone={lz}
                openByMachine={openByMachine}
                selected={lz.zone.id === selectedZoneId}
                selectedMachineId={selectedMachineId}
                onToggle={() => onSelectZone(lz.zone.id === selectedZoneId ? null : lz.zone.id)}
                onSelectMachine={onSelectMachine}
              />
            </Fragment>
          ))}
        </Flex>
      )}
    </Box>
  );
}

function ZonePanel({
  layoutZone: { zone, machines, placed },
  openByMachine,
  selected,
  selectedMachineId,
  onToggle,
  onSelectMachine,
}: {
  layoutZone: LayoutZone;
  openByMachine: Map<string, OpenCounts>;
  selected: boolean;
  selectedMachineId: string | null;
  onToggle: () => void;
  onSelectMachine: (machineId: string) => void;
}) {
  const health = HEALTH_STYLE[zone.health];
  return (
    <Box
      flex={{ base: "1 1 220px", md: "1 1 0" }}
      minW={{ base: "220px", md: "150px" }}
      borderWidth={selected ? "4px" : "2px"}
      borderColor={`${health.colorScheme}.${selected ? 600 : 400}`}
      borderRadius="lg"
      bg="white"
      p={2}
    >
      <Box
        as="button"
        type="button"
        w="100%"
        textAlign="left"
        onClick={onToggle}
        aria-pressed={selected}
        aria-label={`Filter list to ${zone.name}`}
        borderRadius="md"
        px={2}
        py={1}
        mb={2}
        bg={selected ? `${health.colorScheme}.100` : "transparent"}
        _hover={{ bg: `${health.colorScheme}.50` }}
      >
        <Text fontWeight="bold" fontSize="lg">
          {zone.name}
        </Text>
        <HStack spacing={2} fontSize="sm">
          <Text as="span" color={`${health.colorScheme}.700`} fontWeight="semibold">
            <span aria-hidden="true">{health.symbol} </span>
            {health.label}
          </Text>
          <Text as="span" color="gray.700">
            {zone.running}/{zone.machineCount} running
          </Text>
        </HStack>
        {placed === "auto" && (
          <Text fontSize="xs" color="gray.600">
            (position not configured)
          </Text>
        )}
      </Box>

      {machines.length === 0 ? (
        <Text fontSize="sm" color="gray.600" px={2}>
          No machines reported
        </Text>
      ) : (
        <Flex direction="column" gap={2}>
          {machines.map((m) => (
            <MachineTile
              key={m.id}
              machine={m}
              open={openByMachine.get(m.id)}
              selected={m.id === selectedMachineId}
              onSelect={() => onSelectMachine(m.id)}
            />
          ))}
        </Flex>
      )}
    </Box>
  );
}

function MachineTile({
  machine,
  open,
  selected,
  onSelect,
}: {
  machine: Machine;
  open: OpenCounts | undefined;
  selected: boolean;
  onSelect: () => void;
}) {
  const look = MACHINE_LOOK[machine.status];
  const count = totalOpen(open);
  const hasCritical = (open?.critical ?? 0) > 0;
  const summary = openSummary(open);
  return (
    <Box
      as="button"
      type="button"
      textAlign="left"
      w="100%"
      onClick={onSelect}
      aria-label={`${machine.name}: ${look.word}${count ? `, ${count} open problem${count === 1 ? "" : "s"}` : ""}. Show details`}
      aria-current={selected ? "true" : undefined}
      data-critical={hasCritical || undefined}
      bg={selected ? "blue.50" : look.bg}
      borderWidth="2px"
      borderColor={selected ? "blue.600" : look.border}
      outline={hasCritical ? "3px solid" : undefined}
      outlineColor={hasCritical ? "red.500" : undefined}
      outlineOffset="1px"
      boxShadow={selected ? "0 0 0 3px var(--chakra-colors-blue-300)" : undefined}
      borderRadius="md"
      px={2}
      py={1.5}
      _hover={{ filter: "brightness(0.97)" }}
    >
      <HStack spacing={2} fontSize="sm" fontWeight="semibold">
        <span aria-hidden="true">{look.symbol}</span>
        <span>{look.word}</span>
      </HStack>
      <Text fontWeight="bold">{machine.name}</Text>
      {summary && (
        <Text fontSize="sm" color={hasCritical ? "red.700" : "orange.700"}>
          {summary}
        </Text>
      )}
    </Box>
  );
}
