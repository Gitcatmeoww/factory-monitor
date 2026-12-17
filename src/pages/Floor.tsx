import { Box, Button, Flex, Grid, Heading, Wrap, WrapItem } from "@chakra-ui/react";
import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { FLOOR_LAYOUT } from "../config/floorLayout";
import { DataState } from "../components/DataState";
import { FaultyMachineList } from "../components/FaultyMachineList";
import { FloorLayout } from "../components/FloorLayout";
import { MachinePanel } from "../components/MachinePanel";
import { NewProblemsChip } from "../components/NewProblemsChip";
import { useHoldNew } from "../hooks/useHoldNew";
import { bandMachines, countByZone, type Bands } from "../lib/bands";
import { layoutFloor, zoneCode } from "../lib/layout";
import type { Problem, Severity } from "../lib/model";
import { formatProblemTime } from "../lib/time";
import { isReady, useFactoryData, useNow } from "../state/FactoryData";

type OpenCounts = Record<Severity, number>;

const PANEL = { bg: "bg.panel", border: "1px solid", borderColor: "border.subtle", borderRadius: "8px", p: 4 } as const;
const PANEL_TITLE = {
  as: "h2",
  fontSize: "12px",
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "fg.secondary",
} as const;

function openCountsByMachine(problems: Problem[]): Map<string, OpenCounts> {
  const counts = new Map<string, OpenCounts>();
  for (const p of problems) {
    if (p.acknowledged) continue;
    const c = counts.get(p.machineId) ?? { critical: 0, warning: 0, info: 0 };
    c[p.severity] += 1;
    counts.set(p.machineId, c);
  }
  return counts;
}

function filterBands(bands: Bands, zoneId: string | null): Bands {
  if (!zoneId) return bands;
  const inZone = (list: Bands["now"]) => list.filter((f) => f.machine.zoneId === zoneId);
  return { now: inZone(bands.now), warnings: inZone(bands.warnings), handled: inZone(bands.handled) };
}

/**
 * The one screen. Top: the machines that need someone, worst first (operators, N3/N4).
 * Below (beside, on a wide wall screen): the live floor in line order (supervisors, N1/N9).
 * Both open the same machine panel. Zone and machine selection live in the URL, so a view can
 * be shared and survives a reload.
 */
export function Floor() {
  const data = useFactoryData();
  const now = useNow();
  const ready = isReady(data);
  const [params, setParams] = useSearchParams();
  const zoneId = params.get("zone");
  const machineId = params.get("machine");

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  // New problems wait behind a chip so the list doesn't move under the operator.
  const { shown, fresh, reveal, recent } = useHoldNew(data.problems, ready);
  const machines = data.machines.data ?? [];
  const bands = useMemo(() => bandMachines(machines, shown), [machines, shown]);
  const zoneCounts = useMemo(() => countByZone(bands), [bands]);
  const visible = useMemo(() => filterBands(bands, zoneId), [bands, zoneId]);
  const layout = useMemo(() => layoutFloor(data.zoneSummaries, machines, FLOOR_LAYOUT), [data.zoneSummaries, machines]);
  // The layout shows everything live, held-back problems included: it is the overview.
  const openByMachine = useMemo(() => openCountsByMachine(data.problems), [data.problems]);

  const zoneName = (id: string) => data.lookup?.zones.get(id)?.name ?? id;
  const faultyTotal = bands.now.length + bands.warnings.length;

  return (
    <Box px={{ base: 4, md: 6 }} py={5} maxW="2400px" mx="auto">
      <DataState
        what="the factory floor"
        isLoading={!ready && (data.zones.isLoading || data.machines.isLoading || data.alerts.isLoading)}
        error={ready ? null : (data.zones.error ?? data.machines.error ?? data.alerts.error)}
        data={ready ? visible : undefined}
        emptyMessage="No machines are reporting."
        isEmpty={() => machines.length === 0}
        emptyHint="Check the factory connection, or ask a supervisor to check the setup."
        onRetry={data.refetchAll}
      >
        {(list) => (
          <Grid templateColumns={{ base: "minmax(0, 1fr)", "2xl": "minmax(0, 1fr) minmax(0, 1fr)" }} gap={5} alignItems="start">
            <Box as="section" aria-labelledby="faulty-heading" {...PANEL}>
              <Flex align="center" justify="space-between" wrap="wrap" gap={3} mb={3}>
                <Heading id="faulty-heading" {...PANEL_TITLE}>
                  Machines needing attention
                </Heading>
                <NewProblemsChip fresh={fresh} onShow={reveal} />
              </Flex>
              <Wrap spacing={2} mb={4} aria-label="Filter by zone">
                <WrapItem>
                  <Button size="xs" variant="chip" isActive={!zoneId} onClick={() => setParam("zone", null)}>
                    All zones ({faultyTotal})
                  </Button>
                </WrapItem>
                {layout
                  .map((z, i) => ({ ...z, code: zoneCode(i) }))
                  .filter((z) => (zoneCounts.get(z.zone.id) ?? 0) > 0 || z.zone.id === zoneId)
                  .map((z) => (
                    <WrapItem key={z.zone.id}>
                      <Button
                        size="xs"
                        variant="chip"
                        isActive={zoneId === z.zone.id}
                        aria-pressed={zoneId === z.zone.id}
                        onClick={() => setParam("zone", zoneId === z.zone.id ? null : z.zone.id)}
                      >
                        <Box as="span" fontFamily="mono" color="fg.muted" mr={1.5} aria-hidden="true">
                          {z.code}
                        </Box>
                        {z.zone.name} ({zoneCounts.get(z.zone.id) ?? 0})
                      </Button>
                    </WrapItem>
                  ))}
              </Wrap>
              <FaultyMachineList
                bands={list}
                now={now}
                formatTime={formatProblemTime}
                onAcknowledge={data.acknowledge}
                pendingIds={data.pendingIds}
                onSelect={(id) => setParam("machine", id)}
                selectedId={machineId}
                highlightIds={recent}
                zoneName={zoneName}
              />
            </Box>

            <Box as="section" aria-label="Floor layout">
              <FloorLayout
                zones={layout}
                openByMachine={openByMachine}
                selectedZoneId={zoneId}
                selectedMachineId={machineId}
                onSelectZone={(id) => setParam("zone", id)}
                onSelectMachine={(id) => setParam("machine", id)}
              />
            </Box>
          </Grid>
        )}
      </DataState>

      <MachinePanel machineId={machineId} onClose={() => setParam("machine", null)} />
    </Box>
  );
}
