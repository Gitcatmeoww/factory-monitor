import { Box, Flex, HStack, Text } from "@chakra-ui/react";
import { countBySeverity } from "../lib/alerts";
import { formatAgo, formatClock } from "../lib/time";
import { connectionState, useFactoryData, useNow, type ConnectionState } from "../state/FactoryData";

const CONNECTION: Record<ConnectionState, { text: string; color: string; pulse: boolean }> = {
  connecting: { text: "Connecting", color: "fg.muted", pulse: true },
  live: { text: "Live", color: "state.ok", pulse: false },
  stale: { text: "Delayed", color: "alarm.warning", pulse: true },
  offline: { text: "Offline", color: "alarm.critical", pulse: false },
};

/** One headline number. Grey at zero; alarm colour only when there is something to act on. */
function Kpi({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <Box px={4} borderLeft="1px solid" borderColor="border.subtle" minW="92px">
      <Text fontSize="10px" letterSpacing="0.08em" textTransform="uppercase" color="fg.muted" fontWeight={600}>
        {label}
      </Text>
      <Text fontSize="22px" lineHeight="28px" fontWeight={600} color={tone ?? "fg.primary"}>
        {value}
      </Text>
    </Box>
  );
}

/**
 * The control-room header: can I trust this screen (N7), and how bad is it overall (N1)?
 * Offline and delayed states also explain themselves in a banner, because a stale screen
 * that looks live is worse than none.
 */
export function StatusBar() {
  const data = useFactoryData();
  const now = useNow(1_000);
  const state = connectionState(data, now);
  const conn = CONNECTION[state];
  const synced = data.lastSyncAt;
  const open = countBySeverity(data.problems, { openOnly: true });
  const machines = data.machines.data ?? [];
  const running = machines.filter((m) => m.status === "running").length;
  const stopped = machines.filter((m) => m.status === "error").length;

  return (
    <Box as="header" bg="bg.panel" borderBottom="1px solid" borderColor="border.subtle">
      <Flex align="center" px={6} h="64px" gap={6}>
        <Box>
          <Text fontSize="15px" fontWeight={700} letterSpacing="0.02em">
            Factory Monitor
          </Text>
          <Text fontSize="11px" color="fg.muted" letterSpacing="0.06em" textTransform="uppercase">
            Production floor
          </Text>
        </Box>

        <HStack
          spacing={2}
          px={3}
          h="28px"
          borderRadius="full"
          border="1px solid"
          borderColor="border.strong"
          role="status"
          aria-live="polite"
        >
          <Box
            w="8px"
            h="8px"
            borderRadius="full"
            bg={conn.color}
            aria-hidden
            sx={
              conn.pulse
                ? {
                    "@media (prefers-reduced-motion: no-preference)": {
                      animation: "fm-pulse 1.4s ease-in-out infinite",
                    },
                    "@keyframes fm-pulse": { "50%": { opacity: 0.3 } },
                  }
                : undefined
            }
          />
          <Text fontSize="12px" fontWeight={600} color={state === "live" ? "fg.primary" : conn.color}>
            {conn.text}
          </Text>
        </HStack>

        <Flex ml="auto" align="center" aria-label="Floor totals">
          <Kpi label="Critical" value={open.critical} tone={open.critical ? "alarm.critical" : "fg.muted"} />
          <Kpi label="Warning" value={open.warning} tone={open.warning ? "alarm.warning" : "fg.muted"} />
          <Kpi label="Stopped" value={stopped} tone={stopped ? "alarm.critical" : "fg.muted"} />
          <Kpi label="Running" value={machines.length ? `${running}/${machines.length}` : "–"} />
          <Box px={4} borderLeft="1px solid" borderColor="border.subtle" textAlign="right">
            <Text fontSize="10px" letterSpacing="0.08em" textTransform="uppercase" color="fg.muted" fontWeight={600}>
              Last update
            </Text>
            <Text fontSize="13px" color="fg.secondary" lineHeight="28px">
              {synced ? `${formatClock(synced)} · ${formatAgo(synced, now)}` : "—"}
            </Text>
          </Box>
        </Flex>
      </Flex>

      {(state === "offline" || state === "stale") && (
        <Box
          px={6}
          py={2}
          fontSize="13px"
          bg={state === "offline" ? "alarm.criticalBg" : "alarm.warningBg"}
          color={state === "offline" ? "alarm.critical" : "alarm.warning"}
          borderTop="1px solid"
          borderColor="border.subtle"
        >
          {state === "offline"
            ? `Live feed lost. Showing data from ${synced ? formatClock(synced) : "earlier"}; numbers may be out of date.`
            : "No live data for over 10 seconds. The screen may be behind the floor."}
        </Box>
      )}
    </Box>
  );
}
