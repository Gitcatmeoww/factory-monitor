import { Box, Flex, HStack, Text } from "@chakra-ui/react";
import { connectionState, useFactoryData, useNow } from "../state/FactoryData";
import { formatAgo, formatClock } from "../lib/time";

const LABEL = {
  connecting: { symbol: "◌", text: "Connecting to the live feed…", color: "gray.700", bg: "gray.50" },
  live: { symbol: "●", text: "Live", color: "green.600", bg: "green.50" },
  stale: { symbol: "◐", text: "Waiting for updates", color: "orange.700", bg: "orange.50" },
  offline: { symbol: "○", text: "Offline", color: "red.700", bg: "red.50" },
} as const;

/** Is what I'm looking at current? Shown on every page. */
export function StatusBar() {
  const data = useFactoryData();
  const now = useNow(1_000);
  const state = connectionState(data, now);
  const look = LABEL[state];
  const synced = data.lastSyncAt;

  return (
    <Box bg={look.bg} borderBottomWidth="1px" px={6} py={2} role="status" aria-live="polite">
      <Flex justify="space-between" align="center" wrap="wrap" gap={2}>
        <HStack spacing={2} color={look.color} fontWeight="semibold">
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
        <Text fontSize="sm" color="gray.700">
          {synced ? `Updated ${formatAgo(synced, now)} (${formatClock(synced)})` : "Not updated yet"}
        </Text>
      </Flex>
    </Box>
  );
}
