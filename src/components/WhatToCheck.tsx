import { Box, Flex, ListItem, OrderedList, Text } from "@chakra-ui/react";
import { guidanceFor } from "../lib/guidance";
import type { Problem } from "../lib/model";

/** Plain-language checks for an alert, so a new operator can act without outside knowledge (N10). */
export function WhatToCheck({ problem }: { problem: Problem }) {
  const g = guidanceFor(problem);
  return (
    <Box
      bg="bg.raised"
      border="1px solid"
      borderColor="border.subtle"
      borderRadius="6px"
      p={3}
      fontSize="13px"
      aria-label="What to check"
    >
      <Flex align="center" gap={2} mb={2}>
        <Box
          as="span"
          fontFamily="mono"
          fontSize="11px"
          px="6px"
          py="1px"
          borderRadius="full"
          bg="bg.canvas"
          border="1px solid"
          borderColor="border.strong"
          color="fg.secondary"
          title="Illustrative code for the demo"
        >
          {g.code}
        </Box>
        <Text fontWeight={600} fontSize="14px" color="fg.primary">
          {g.title}
        </Text>
      </Flex>
      <OrderedList spacing={1} color="fg.secondary" ml={5} sx={{ "li::marker": { color: "var(--chakra-colors-fg-muted)" } }}>
        {g.steps.map((step) => (
          <ListItem key={step}>{step}</ListItem>
        ))}
      </OrderedList>
      {g.safety && (
        <Text
          mt={3}
          pl={3}
          py={1}
          borderLeft="3px solid"
          borderLeftColor="alarm.warning"
          bg="alarm.warningBg"
          color="fg.primary"
          fontWeight={500}
        >
          <Box as="span" aria-hidden="true" color="alarm.warning">
            ▲{" "}
          </Box>
          Safety: {g.safety}
        </Text>
      )}
    </Box>
  );
}
