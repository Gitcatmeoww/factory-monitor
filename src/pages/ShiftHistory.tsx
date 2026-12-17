import { Box, Grid, Heading, Stack, Text } from "@chakra-ui/react";
import { useMemo } from "react";
import { DataState } from "../components/DataState";
import { AlertsPerHour } from "../components/history/AlertsPerHour";
import { formatUtcClock, formatUtcDateTime } from "../lib/time";
import { KpiTiles } from "../components/history/KpiTiles";
import { StateTimeline } from "../components/history/StateTimeline";
import { PANEL_TITLE } from "../components/SectionLabel";
import { useEvents } from "../hooks/useEvents";
import { buildShiftHistory, eventsStaleSince } from "../lib/history";
import { isReady, useFactoryData } from "../state/FactoryData";

/**
 * Plant manager overview of the shift so far, derived only from what the API records: machine
 * state changes (events) and alerts. Deliberately no OEE: there is no planned time, cycle time or scrap.
 */
export function ShiftHistory() {
  const data = useFactoryData();
  const events = useEvents();
  const ready = isReady(data) && events.data !== undefined;
  const machines = data.machines.data;

  const history = useMemo(
    () => (ready && machines && events.data ? buildShiftHistory({ events: events.data, machines, problems: data.problems }) : undefined),
    [ready, machines, events.data, data.problems],
  );

  const running = machines?.filter((m) => m.status === "running").length ?? 0;
  const zoneName = (id: string) => data.lookup?.zones.get(id)?.name ?? id;

  return (
    <Box px={{ base: 4, md: 6 }} py={5} maxW="2400px" mx="auto">
      <DataState
        what="the shift history"
        isLoading={!history && (events.isLoading || data.machines.isLoading || data.zones.isLoading || data.alerts.isLoading)}
        error={history ? null : (events.error ?? data.machines.error ?? data.zones.error ?? data.alerts.error)}
        data={history}
        onRetry={() => {
          void events.refetch();
          data.refetchAll();
        }}
      >
        {(h) => {
          const staleSince = eventsStaleSince(h);
          return (
          <Stack spacing={4}>
            <Box>
              <Heading {...PANEL_TITLE}>Shift history</Heading>
              <Text mt={1} fontSize="13px" color="fg.secondary">
                Derived from machine events {formatUtcClock(h.window.from)}–{formatUtcClock(h.window.to)} UTC · no OEE: the API has no planned time,
                cycle time or scrap counts
              </Text>
              {staleSince !== null && (
                <Text mt={1} fontSize="13px" color="alarm.warning" data-testid="events-stale">
                  No machine events since {formatUtcDateTime(staleSince)} UTC: states after that are carried forward, not observed
                </Text>
              )}
            </Box>
            <KpiTiles history={h} running={running} total={machines?.length ?? 0} />
            <Grid templateColumns={{ base: "minmax(0, 1fr)", xl: "minmax(0, 2fr) minmax(0, 1fr)" }} gap={4} alignItems="start">
              <StateTimeline window={h.window} timelines={h.timelines} zoneName={zoneName} />
              <AlertsPerHour buckets={h.alertsPerHour} />
            </Grid>
          </Stack>
          );
        }}
      </DataState>
    </Box>
  );
}
