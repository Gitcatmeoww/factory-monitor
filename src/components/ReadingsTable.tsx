import { Table, TableContainer, Tbody, Td, Text, Th, Thead, Tr } from "@chakra-ui/react";
import type { Reading } from "../lib/model";

const STATUS_TEXT: Record<Reading["status"], { symbol: string; word: string } | null> = {
  normal: null,
  high: { symbol: "▲", word: "High" },
  low: { symbol: "▼", word: "Low" },
};

export function ReadingsTable({ readings }: { readings: Reading[] }) {
  return (
    <TableContainer>
      <Table size="sm">
        <Thead>
          <Tr>
            <Th>Reading</Th>
            <Th isNumeric>Value</Th>
            <Th>Normal range</Th>
            <Th>Status</Th>
          </Tr>
        </Thead>
        <Tbody>
          {readings.map((r) => {
            const flag = STATUS_TEXT[r.status];
            return (
              <Tr key={r.key} data-status={r.status}>
                <Td fontSize="md">{r.label}</Td>
                <Td isNumeric fontSize="md" fontWeight={flag ? "bold" : "normal"}>
                  {r.value} {r.unit}
                </Td>
                <Td fontSize="md">
                  {r.min}–{r.max} {r.unit}
                </Td>
                <Td fontSize="md">
                  {flag ? (
                    <Text as="span" fontWeight="bold" color="red.600">
                      <span aria-hidden="true">{flag.symbol} </span>
                      {flag.word}
                    </Text>
                  ) : (
                    "Normal"
                  )}
                </Td>
              </Tr>
            );
          })}
        </Tbody>
      </Table>
    </TableContainer>
  );
}
