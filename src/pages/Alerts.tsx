import { Button, ButtonGroup, Container, Flex, Heading, HStack, Select, Switch, Text, FormControl, FormLabel } from "@chakra-ui/react";
import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { DataState } from "../components/DataState";
import { MachineDetail } from "../components/MachineDetail";
import { ProblemList } from "../components/ProblemList";
import { countBySeverity } from "../lib/alerts";
import type { Problem, Severity } from "../lib/model";
import { formatProblemTime } from "../lib/time";
import { useFactoryData, useNow } from "../state/FactoryData";

const SEVERITIES: Severity[] = ["critical", "warning", "info"];
const SEVERITY_LABEL: Record<Severity, string> = { critical: "Critical", warning: "Warning", info: "Info" };

/**
 * Every problem on the floor, worst first. Filters live in the URL (?severity=&zone=&handled=1)
 * so a zone card can link straight here and a supervisor can share the view.
 */
export function Alerts() {
  const data = useFactoryData();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const severity = params.get("severity") as Severity | null;
  const zone = params.get("zone");
  const showHandled = params.get("handled") !== "0";

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const inZone = useMemo(
    () => data.problems.filter((p) => !zone || p.zoneId === zone),
    [data.problems, zone],
  );
  const openCounts = countBySeverity(inZone, { openOnly: true });
  const visible = inZone.filter((p) => (!severity || p.severity === severity) && (showHandled || !p.acknowledged));
  const openTotal = inZone.filter((p) => !p.acknowledged).length;
  const handledTotal = inZone.length - openTotal;

  const loading = data.alerts.isLoading || data.machines.isLoading || data.zones.isLoading;
  const error = data.alerts.error ?? data.machines.error ?? data.zones.error;

  return (
    <Container maxW="container.xl" py={6}>
      <Flex justify="space-between" align="baseline" wrap="wrap" gap={2} mb={4}>
        <Heading size="lg">Problems</Heading>
        <Text color="gray.700">
          {openTotal} need attention · {handledTotal} acknowledged
        </Text>
      </Flex>

      <Flex gap={4} wrap="wrap" align="center" mb={4}>
        <ButtonGroup size="sm" isAttached variant="outline" aria-label="Filter by severity">
          <Button isActive={!severity} onClick={() => setParam("severity", null)}>
            All open ({openTotal})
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
        <FormControl display="flex" alignItems="center" w="auto">
          <FormLabel htmlFor="show-handled" mb={0} fontSize="sm">
            Show acknowledged
          </FormLabel>
          <Switch id="show-handled" isChecked={showHandled} onChange={(e) => setParam("handled", e.target.checked ? null : "0")} />
        </FormControl>
        {(severity || zone) && (
          <Button size="sm" variant="link" onClick={() => setParams({}, { replace: true })}>
            Clear filters
          </Button>
        )}
      </Flex>

      <DataState<Problem[]>
        what="problems"
        isLoading={loading}
        error={error}
        data={loading || error ? undefined : visible}
        isEmpty={(d) => d.length === 0}
        emptyMessage={
          inZone.length === 0 ? "No problems on the floor right now." : "No problems match these filters."
        }
        emptyHint={
          inZone.length === 0
            ? "New problems appear here automatically."
            : "Clear the filters to see everything."
        }
        onRetry={() => {
          void data.alerts.refetch();
          void data.machines.refetch();
          void data.zones.refetch();
        }}
      >
        {(list) => (
          <ProblemList
            problems={list}
            now={now}
            formatTime={formatProblemTime}
            onAcknowledge={data.acknowledge}
            pendingIds={data.pendingIds}
            renderDetail={(p) => <MachineDetail problem={p} now={now} />}
          />
        )}
      </DataState>
      <HStack mt={3} fontSize="sm" color="gray.600">
        <Text>Sorted: needs attention first, then most severe, then newest.</Text>
      </HStack>
    </Container>
  );
}
