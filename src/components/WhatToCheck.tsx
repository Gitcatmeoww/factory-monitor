import { Badge, Box, HStack, ListItem, OrderedList, Text } from "@chakra-ui/react";
import { guidanceFor } from "../lib/guidance";
import type { Problem } from "../lib/model";

/** Plain-language checks for an alert, so a new operator can act without outside knowledge (N10). */
export function WhatToCheck({ problem }: { problem: Problem }) {
  const g = guidanceFor(problem);
  return (
    <Box borderWidth="1px" borderRadius="md" p={3} fontSize="md" aria-label="What to check">
      <HStack spacing={2} mb={2}>
        <Badge fontFamily="mono" fontSize="sm" title="Illustrative code for the demo">
          {g.code}
        </Badge>
        <Text fontWeight="semibold">{g.title}</Text>
      </HStack>
      <Text fontSize="sm" color="gray.600" mb={1}>
        What to check
      </Text>
      <OrderedList spacing={1}>
        {g.steps.map((step) => (
          <ListItem key={step}>{step}</ListItem>
        ))}
      </OrderedList>
      {g.safety && (
        <Text mt={2} fontWeight="semibold" color="red.700">
          <span aria-hidden="true">⚠ </span>Safety: {g.safety}
        </Text>
      )}
    </Box>
  );
}
