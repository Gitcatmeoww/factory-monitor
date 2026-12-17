import { Button, ButtonGroup, Container, Flex, Heading, Select, Text } from "@chakra-ui/react";
import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { DataState } from "../components/DataState";
import { GroupDetail } from "../components/GroupDetail";
import { MachineProblemList } from "../components/MachineProblemList";
import { NewProblemsChip } from "../components/NewProblemsChip";
import { useHoldNew } from "../hooks/useHoldNew";
import { countBySeverity } from "../lib/alerts";
import { groupByMachine } from "../lib/groups";
import type { Severity } from "../lib/model";
import { formatProblemTime } from "../lib/time";
import { isReady, useFactoryData, useNow } from "../state/FactoryData";

const SEVERITIES: Severity[] = ["critical", "warning", "info"];
const SEVERITY_LABEL: Record<Severity, string> = { critical: "Critical", warning: "Warning", info: "Info" };

/**
 * Every problem on the floor, one row per machine, worst first (N3). Filters live in the URL
 * (?severity=&zone=) so a zone card can link straight here. New problems are held behind a chip
 * so the list doesn't move while someone reads it.
 */
export function Alerts() {
  const data = useFactoryData();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const severity = params.get("severity") as Severity | null;
  const zone = params.get("zone");
  const ready = isReady(data);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const inZone = useMemo(() => data.problems.filter((p) => !zone || p.zoneId === zone), [data.problems, zone]);
  const filtered = useMemo(
    () => inZone.filter((p) => !severity || p.severity === severity),
    [inZone, severity],
  );
  const { shown, fresh, reveal, recent } = useHoldNew(filtered, ready);
  const { active, handled } = useMemo(() => groupByMachine(shown), [shown]);

  const openCounts = countBySeverity(inZone, { openOnly: true });
  const openTotal = inZone.filter((p) => !p.acknowledged).length;
  const zoneName = zone ? (data.zones.data?.find((z) => z.id === zone)?.name ?? zone) : null;

  return (
    <Container maxW="container.xl" py={6}>
      <Flex justify="space-between" align="baseline" wrap="wrap" gap={2} mb={4}>
        <Heading size="lg">Problems{zoneName ? ` in ${zoneName}` : ""}</Heading>
        <Text color="gray.700" fontSize="lg">
          {openTotal} need attention on {active.length} machine{active.length === 1 ? "" : "s"}
        </Text>
      </Flex>

      <Flex gap={4} wrap="wrap" align="center" mb={4}>
        <ButtonGroup size="sm" isAttached variant="outline" aria-label="Filter by severity">
          <Button isActive={!severity} onClick={() => setParam("severity", null)}>
            All ({openTotal})
          </Button>
          {SEVERITIES.map((s) => (
            <Button key={s} isActive={severity === s} onClick={() => setParam("severity", s)}>
              {SEVERITY_LABEL[s]} ({openCounts[s]})
            </Button>
          ))}
        </ButtonGroup>
        <Select
          size="sm"
          maxW="220px"
          aria-label="Filter by zone"
          value={zone ?? ""}
          onChange={(e) => setParam("zone", e.target.value || null)}
        >
          <option value="">All zones</option>
          {(data.zones.data ?? []).map((z) => (
            <option key={z.id} value={z.id}>
              {z.name}
            </option>
          ))}
        </Select>
        {(severity || zone) && (
          <Button size="sm" variant="link" onClick={() => setParams({}, { replace: true })}>
            Clear filters
          </Button>
        )}
        <NewProblemsChip fresh={fresh} onShow={reveal} />
      </Flex>

      <DataState
        what="problems"
        isLoading={!ready && (data.alerts.isLoading || data.machines.isLoading || data.zones.isLoading)}
        error={ready ? null : (data.alerts.error ?? data.machines.error ?? data.zones.error)}
        data={ready ? { active, handled } : undefined}
        isEmpty={(d) => d.active.length === 0 && d.handled.length === 0}
        emptyMessage={inZone.length === 0 ? "No problems on the floor right now." : "No problems match these filters."}
        emptyHint={inZone.length === 0 ? "New problems appear here automatically." : "Clear the filters to see everything."}
        onRetry={() => data.refetchAll()}
      >
        {(d) => (
          <>
            {d.active.length === 0 && (
              <Text mb={3} color="gray.700">
                ✔ Everything here is acknowledged.
              </Text>
            )}
            <MachineProblemList
              groups={d.active}
              handled={d.handled}
              now={now}
              formatTime={formatProblemTime}
              onAcknowledge={data.acknowledge}
              pendingIds={data.pendingIds}
              highlightIds={recent}
              renderDetail={(g) => <GroupDetail group={g} now={now} />}
            />
          </>
        )}
      </DataState>
      <Text mt={3} fontSize="sm" color="gray.600">
        One row per machine. Sorted: most severe first, then most open problems, then newest.
      </Text>
    </Container>
  );
}
