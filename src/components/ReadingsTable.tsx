import { Table, TableContainer, Tbody, Td, Text, Th, Thead, Tr } from "@chakra-ui/react";
import type { Reading } from "../lib/model";

// Out of range is abnormal (colour + word + arrow); in range stays grey so the outlier stands out.
const STATUS_TEXT: Record<Reading["status"], { symbol: string; word: string; color: string } | null> = {
  normal: null,
  high: { symbol: "▲", word: "High", color: "alarm.critical" },
  low: { symbol: "▼", word: "Low", color: "alarm.warning" },
};

const TH = {
  fontSize: "11px",
  fontWeight: 600,
  letterSpacing: "0.08em",
  color: "fg.muted",
  borderColor: "border.subtle",
  px: 3,
  py: 2,
} as const;
const TD = { fontSize: "13px", borderColor: "border.subtle", px: 3, py: 2 } as const;
const NUM = { fontFamily: "mono", sx: { fontVariantNumeric: "tabular-nums" } } as const;

export function ReadingsTable({ readings }: { readings: Reading[] }) {
  return (
    <TableContainer border="1px solid" borderColor="border.subtle" borderRadius="6px" bg="bg.panel">
      <Table size="sm">
        <Thead bg="bg.raised">
          <Tr>
            <Th {...TH}>Reading</Th>
            <Th {...TH} isNumeric>
              Value
            </Th>
            <Th {...TH} isNumeric>
              Normal range
            </Th>
            <Th {...TH}>Status</Th>
          </Tr>
        </Thead>
        <Tbody>
          {readings.map((r) => {
            const flag = STATUS_TEXT[r.status];
            return (
              <Tr key={r.key} data-status={r.status} _last={{ td: { borderBottom: "none" } }}>
                <Td {...TD} color="fg.secondary">
                  {r.label}
                </Td>
                <Td {...TD} {...NUM} isNumeric color={flag ? flag.color : "fg.primary"} fontWeight={flag ? 700 : 400}>
                  {r.value} {r.unit}
                </Td>
                <Td {...TD} {...NUM} isNumeric color="fg.muted">
                  {r.min}–{r.max} {r.unit}
                </Td>
                <Td {...TD}>
                  {flag ? (
                    <Text
                      as="span"
                      fontSize="11px"
                      fontWeight={700}
                      letterSpacing="0.06em"
                      textTransform="uppercase"
                      color={flag.color}
                    >
                      <span aria-hidden="true">{flag.symbol} </span>
                      {flag.word}
                    </Text>
                  ) : (
                    <Text as="span" fontSize="11px" letterSpacing="0.06em" textTransform="uppercase" color="fg.muted">
                      OK
                    </Text>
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
