import { Box, Button, Flex, HStack, Text } from "@chakra-ui/react";
import { useState, type ReactNode } from "react";
import type { DataIssue, Problem } from "../lib/model";
import { RawData } from "./RawData";
import { StateTag } from "./SectionLabel";
import { SEVERITY_STYLE, SeverityBadge } from "./SeverityBadge";

export const DATA_ISSUE_TEXT: Record<DataIssue, string> = {
  missing_machine_name: "Machine name missing in alert; taken from machine list",
  unknown_machine: "Machine not in machine list",
  zone_mismatch: "Alert listed the wrong zone; corrected from machine list",
  invalid_time: "Alert time is invalid",
};

interface ProblemListProps {
  problems: Problem[]; // already sorted by the caller
  now: number;
  formatTime: (p: Problem, now: number) => string;
  onAcknowledge: (id: string) => void;
  pendingIds: Set<string>;
  renderDetail?: (p: Problem) => ReactNode;
  compact?: boolean;
}

export function ProblemList({
  problems,
  now,
  formatTime,
  onAcknowledge,
  pendingIds,
  renderDetail,
  compact = false,
}: ProblemListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const canExpand = !compact && renderDetail !== undefined;

  return (
    <Box
      as="ul"
      role="list"
      listStyleType="none"
      m={0}
      p={0}
      bg="bg.panel"
      border="1px solid"
      borderColor="border.subtle"
      borderRadius="6px"
      overflow="hidden"
    >
      {problems.map((p) => {
        const isExpanded = canExpand && expandedId === p.id;
        const isPending = pendingIds.has(p.id);
        const detailId = `problem-detail-${p.id}`;
        const summary = <ProblemSummary problem={p} timeText={formatTime(p, now)} compact={compact} />;

        return (
          <Box
            as="li"
            key={p.id}
            role="listitem"
            data-testid="problem-row"
            data-severity={p.severity}
            data-acknowledged={String(p.acknowledged)}
            position="relative"
            pl={4}
            pr={3}
            py={2}
            borderTop="1px solid"
            borderTopColor="border.subtle"
            _first={{ borderTop: "none" }}
            opacity={p.acknowledged ? 0.65 : 1}
          >
            {/* Severity bar; grey once acknowledged (under control) */}
            <Box
              position="absolute"
              left={0}
              top={0}
              bottom={0}
              w="4px"
              bg={p.acknowledged ? "border.strong" : SEVERITY_STYLE[p.severity].fg}
              aria-hidden="true"
            />
            <Flex align="center" gap={3}>
              {canExpand ? (
                <Box
                  as="button"
                  type="button"
                  flex="1"
                  minW={0}
                  textAlign="left"
                  aria-expanded={isExpanded}
                  aria-controls={detailId}
                  onClick={() => setExpandedId(isExpanded ? null : p.id)}
                  borderRadius="4px"
                  _hover={{ bg: "bg.hover" }}
                  _focusVisible={{ outline: "2px solid", outlineColor: "accent" }}
                >
                  {summary}
                </Box>
              ) : (
                <Box flex="1" minW={0}>
                  {summary}
                </Box>
              )}
              {p.acknowledged ? (
                <StateTag>
                  <span aria-hidden="true">✓&nbsp;</span>Acknowledged
                </StateTag>
              ) : (
                <Button
                  flexShrink={0}
                  size="sm"
                  variant="ack"
                  fontSize="13px"
                  isDisabled={isPending}
                  aria-label={`Acknowledge ${p.machineName}: ${p.message}`}
                  onClick={() => onAcknowledge(p.id)}
                >
                  {isPending ? "Acknowledging…" : "Acknowledge"}
                </Button>
              )}
            </Flex>
            {!compact && (
              <Box mt={1}>
                <RawData problem={p} />
              </Box>
            )}
            {isExpanded && renderDetail && (
              <Box
                id={detailId}
                mt={2}
                p={3}
                bg="bg.raised"
                border="1px solid"
                borderColor="border.subtle"
                borderRadius="6px"
              >
                {renderDetail(p)}
              </Box>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

function ProblemSummary({
  problem: p,
  timeText,
  compact,
}: {
  problem: Problem;
  timeText: string;
  compact: boolean;
}) {
  return (
    <>
      <Flex align="center" gap={2} minW={0}>
        <SeverityBadge severity={p.severity} />
        <Text as="span" fontSize="14px" color="fg.primary" noOfLines={compact ? 1 : undefined}>
          {p.message}
        </Text>
        {p.source === "live" && <StateTag color="fg.secondary">Live</StateTag>}
        {p.issues.length > 0 && (
          <StateTag color="fg.secondary" title={p.issues.map((i) => DATA_ISSUE_TEXT[i]).join("\n")}>
            Data issue
          </StateTag>
        )}
      </Flex>
      <HStack spacing={2} mt={1} fontSize="12px" color="fg.muted" sx={{ fontVariantNumeric: "tabular-nums" }}>
        <Text as="span" color="fg.secondary" fontWeight={500}>
          {p.machineName}
        </Text>
        <Text as="span">{p.zoneName}</Text>
        <Text as="span">{timeText}</Text>
      </HStack>
    </>
  );
}
