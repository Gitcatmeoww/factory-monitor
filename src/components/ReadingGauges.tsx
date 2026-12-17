import { Box, Grid, Text } from "@chakra-ui/react";
import type { Reading } from "../lib/model";
import { gaugeScale } from "../lib/telemetry";

// Out of range is abnormal (colour + arrow + word); in range stays grey so the outlier stands out.
const FLAG: Record<Reading["status"], { symbol: string; word: string; color: string } | null> = {
  normal: null,
  high: { symbol: "▲", word: "High", color: "alarm.critical" },
  low: { symbol: "▼", word: "Low", color: "alarm.warning" },
};

const NUM = { fontFamily: "mono", sx: { fontVariantNumeric: "tabular-nums" } } as const;

/**
 * Live readings as range gauges (N10): a grey band for the normal range and a marker for the
 * current value, so "how far out, and which way" is visible at a glance, not read off numbers.
 * The value, the range and High/Low stay as text too, so colour is never the only signal.
 */
export function ReadingGauges({ readings }: { readings: Reading[] }) {
  return (
    <Box border="1px solid" borderColor="border.subtle" borderRadius="6px" bg="bg.panel" px={4} py={2}>
      {readings.map((r) => (
        <Gauge key={r.key} reading={r} />
      ))}
    </Box>
  );
}

function Gauge({ reading: r }: { reading: Reading }) {
  const flag = FLAG[r.status];
  const g = gaugeScale(r);
  const bandFrom = g.at(r.min);
  const bandTo = g.at(r.max);
  const value = g.at(r.value);
  // Overshoot: the stretch between the band edge and an out-of-range value, tinted in the alarm colour.
  const over = r.status === "high" ? [bandTo, value] : r.status === "low" ? [value, bandFrom] : null;
  const valueText = `${r.value} ${r.unit}${flag ? `, ${flag.word.toLowerCase()}` : ""} (normal ${r.min}–${r.max} ${r.unit})`;

  return (
    <Grid
      templateColumns="110px minmax(0, 1fr) 130px"
      alignItems="center"
      columnGap={4}
      py={2.5}
      borderBottom="1px solid"
      borderColor="border.subtle"
      _last={{ borderBottom: "none" }}
      data-status={r.status}
    >
      <Text fontSize="13px" color="fg.secondary">
        {r.label}
      </Text>

      <Box
        role="meter"
        aria-label={r.label}
        aria-valuemin={g.lo}
        aria-valuemax={g.hi}
        aria-valuenow={r.value}
        aria-valuetext={valueText}
        position="relative"
        h="30px"
      >
        {/* track */}
        <Box position="absolute" left={0} right={0} top="8px" h="6px" borderRadius="full" bg="bg.raised" />
        {/* normal band */}
        <Box
          position="absolute"
          top="6px"
          h="10px"
          left={`${bandFrom}%`}
          w={`${bandTo - bandFrom}%`}
          bg="equip.normal"
          opacity={0.45}
          borderRadius="2px"
        />
        {over && (
          <Box
            position="absolute"
            top="6px"
            h="10px"
            left={`${over[0]}%`}
            w={`${Math.max(over[1] - over[0], 0)}%`}
            bg={flag?.color}
            opacity={0.35}
            borderRadius="2px"
          />
        )}
        {/* current value marker */}
        <Box
          position="absolute"
          top="1px"
          h="20px"
          w="4px"
          ml="-2px"
          left={`${value}%`}
          borderRadius="2px"
          bg={flag ? flag.color : "fg.primary"}
          boxShadow="0 0 0 2px var(--chakra-colors-bg-panel)"
        />
        {/* range ticks */}
        <RangeTick at={bandFrom} label={r.min} align="right" />
        <RangeTick at={bandTo} label={r.max} align="left" />
      </Box>

      <Box textAlign="right">
        <Text as="span" {...NUM} fontSize="15px" fontWeight={flag ? 700 : 500} color={flag ? flag.color : "fg.primary"}>
          {r.value}
        </Text>
        <Text as="span" {...NUM} fontSize="12px" color="fg.muted" ml={1}>
          {r.unit}
        </Text>
        {!flag && (r.value < r.min || r.value > r.max) && (
          // Outside the band but not flagged: telemetry.ts treats low output as expected when not running.
          <Text fontSize="11px" color="fg.muted">
            expected, stopped
          </Text>
        )}
        {flag && (
          <Text fontSize="11px" fontWeight={700} letterSpacing="0.06em" textTransform="uppercase" color={flag.color}>
            <span aria-hidden="true">{flag.symbol} </span>
            {flag.word}
          </Text>
        )}
      </Box>
    </Grid>
  );
}

/** Small number under a band edge; anchored outward so the min and max labels never collide. */
function RangeTick({ at, label, align }: { at: number; label: number; align: "left" | "right" }) {
  return (
    <Text
      aria-hidden="true"
      position="absolute"
      top="17px"
      fontSize="11px"
      lineHeight="13px"
      color="fg.muted"
      fontFamily="mono"
      whiteSpace="nowrap"
      {...(align === "right" ? { right: `${100 - at}%` } : { left: `${at}%` })}
    >
      {label}
    </Text>
  );
}
