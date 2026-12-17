import { Box, Flex, Text } from "@chakra-ui/react";
import type { HourBucket } from "../../lib/history.types";
import type { Severity } from "../../lib/model";
import { PanelSection, SectionLabel } from "../SectionLabel";
import { formatUtcHour } from "../../lib/time";

// Stacked bottom-up: the most serious alerts sit on the baseline where they're easiest to compare.
const STACK: { key: Severity; label: string; color: string }[] = [
  { key: "critical", label: "Critical", color: "alarm.critical" },
  { key: "warning", label: "Warning", color: "alarm.warning" },
  { key: "info", label: "Info", color: "alarm.info" },
];

const CHART_H = 160;

const total = (b: HourBucket) => b.counts.critical + b.counts.warning + b.counts.info;

/** A round y-axis maximum (1, 2, 5, 10, 20, …) at or above the tallest bar. */
export function niceMax(n: number): number {
  if (n <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 5, 10]) if (m * pow >= n) return m * pow;
  return 10 * pow;
}

function hourLabel(b: HourBucket): string {
  const parts = STACK.filter((s) => b.counts[s.key] > 0).map((s) => `${b.counts[s.key]} ${s.key}`);
  return `${formatUtcHour(b.hourStart)} ${total(b)}${parts.length ? ` (${parts.join(", ")})` : ""}`;
}

export function AlertsPerHour({ buckets }: { buckets: HourBucket[] }) {
  const max = niceMax(Math.max(0, ...buckets.map(total)));
  const empty = buckets.every((b) => total(b) === 0);
  const yTicks = [0, max / 2, max].filter((v, i, a) => Number.isInteger(v) && a.indexOf(v) === i);

  return (
    <PanelSection>
      <SectionLabel>Alerts per hour</SectionLabel>
      {empty ? (
        <Text fontSize="13px" color="fg.secondary" py={6} textAlign="center">No alerts in this window.</Text>
      ) : (
        <>
          <Flex role="img" aria-label={`Alerts per hour, UTC: ${buckets.map(hourLabel).join("; ")}`}>
            {/* y axis */}
            <Box position="relative" w="28px" h={`${CHART_H}px`} mt="18px" flexShrink={0} aria-hidden="true">
              {yTicks.map((v) => (
                <Text key={v} position="absolute" right="6px" bottom={`${(v / max) * 100}%`} transform="translateY(50%)" fontFamily="mono" fontSize="11px" color="fg.muted">
                  {v}
                </Text>
              ))}
            </Box>
            <Box flex="1" minW={0}>
              <Box position="relative" h={`${CHART_H}px`} mt="18px" borderBottom="1px solid" borderColor="border.strong">
                {yTicks.filter((v) => v > 0).map((v) => (
                  <Box key={v} position="absolute" left={0} right={0} bottom={`${(v / max) * 100}%`} h="1px" bg="border.subtle" aria-hidden="true" />
                ))}
                <Flex position="absolute" inset={0} align="flex-end" gap="4px" px="2px">
                  {buckets.map((b) => {
                    const n = total(b);
                    return (
                      <Flex key={b.hourStart} data-testid="hour-bar" flex="1" h="100%" direction="column" justify="flex-end" align="stretch" minW={0} position="relative">
                        {n > 0 && (
                          <Text data-testid="bar-count" textAlign="center" fontSize="11px" fontWeight={600} color="fg.primary" mb="2px">
                            {n}
                          </Text>
                        )}
                        <Flex direction="column-reverse" style={{ height: `${(n / max) * 100}%` }} borderTopRadius="2px" overflow="hidden">
                          {STACK.map((s) =>
                            b.counts[s.key] > 0 ? (
                              <Box key={s.key} data-severity={s.key} bg={s.color} style={{ height: `${(b.counts[s.key] / n) * 100}%` }} />
                            ) : null,
                          )}
                        </Flex>
                      </Flex>
                    );
                  })}
                </Flex>
              </Box>
              <Flex gap="4px" px="2px" mt={1} aria-hidden="true">
                {buckets.map((b) => (
                  <Text key={b.hourStart} flex="1" minW={0} textAlign="center" fontFamily="mono" fontSize="11px" color="fg.muted" overflow="hidden">
                    {formatUtcHour(b.hourStart)}
                  </Text>
                ))}
              </Flex>
            </Box>
          </Flex>
          <Flex mt={3} gap={4} wrap="wrap" fontSize="12px" color="fg.secondary">
            {STACK.map((s) => (
              <Flex key={s.key} align="center" gap="6px">
                <Box w="10px" h="10px" borderRadius="2px" bg={s.color} aria-hidden="true" />
                {s.label}
              </Flex>
            ))}
          </Flex>
        </>
      )}
    </PanelSection>
  );
}
