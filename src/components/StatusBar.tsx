import { Box, Flex, HStack, Text } from "@chakra-ui/react";
import { connectionState, useFactoryData, useNow } from "../state/FactoryData";
import { countBySeverity } from "../lib/alerts";
import { formatAgo, formatClock } from "../lib/time";

const LABEL = {
  connecting: { symbol: "◌", text: "Connecting to the live feed…", color: "gray.700", bg: "gray.50" },
  live: { symbol: "●", text: "Live", color: "green.600", bg: "green.50" },
  stale: { symbol: "◐", text: "Waiting for updates", color: "orange.700", bg: "orange.50" },
  offline: { symbol: "○", text: "Offline", color: "red.700", bg: "red.50" },
} as const;

/** Can I trust this screen, and how bad is it overall? (N7, N1) */
export function StatusBar() {
  const data = useFactoryData();
  const now = useNow(1_000);
  const state = connectionState(data, now);
  const look = LABEL[state];
  const synced = data.lastSyncAt;
  const open = countBySeverity(data.problems, { openOnly: true });
  const machines = data.machines.data ?? [];
  const running = machines.filter((m) => m.status === "running").length;

  return (
    <Box bg={look.bg} borderBottomWidth="1px" px={6} py={2}>
      <Flex justify="space-between" align="center" wrap="wrap" gap={3}>
        <HStack spacing={2} color={look.color} fontWeight="semibold" role="status" aria-live="polite">
          <Text as="span" aria-hidden>
            {look.symbol}
          </Text>
          <Text as="span">{look.text}</Text>
          {state === "offline" && synced && (
            <Text as="span" fontWeight="normal">
              — showing data from {formatClock(synced)}. Numbers may be out of date.
            </Text>
          )}
          {state === "stale" && (
            <Text as="span" fontWeight="normal">
              — no live data for a while; the screen may be behind the floor.
            </Text>
          )}
        </HStack>
        {machines.length > 0 && (
          <HStack spacing={4} fontSize="lg" fontWeight="semibold" aria-label="Floor totals">
            <Text color={open.critical ? "red.700" : "gray.700"}>
              <span aria-hidden>⛔ </span>
              {open.critical} critical
            </Text>
            <Text color={open.warning ? "orange.700" : "gray.700"}>
              <span aria-hidden>⚠ </span>
              {open.warning} warning
            </Text>
            <Text color="gray.700">
              {running}/{machines.length} running
            </Text>
          </HStack>
        )}
        <Text fontSize="sm" color="gray.700">
          {synced ? `Updated ${formatAgo(synced, now)} (${formatClock(synced)})` : "Not updated yet"}
        </Text>
      </Flex>
    </Box>
  );
}
