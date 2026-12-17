import { Box, Button, Flex, HStack, Tag, Text } from "@chakra-ui/react";
import { useState, type ReactNode } from "react";
import type { DataIssue, Problem } from "../lib/model";
import { RawData } from "./RawData";
import { SeverityBadge } from "./SeverityBadge";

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
    <Box as="ul" role="list" listStyleType="none" m={0} p={0}>
      {problems.map((p) => {
        const isExpanded = canExpand && expandedId === p.id;
        const isPending = pendingIds.has(p.id);
        const detailId = `problem-detail-${p.id}`;
        const summary = (
          <ProblemSummary problem={p} timeText={formatTime(p, now)} compact={compact} />
        );

        return (
          <Box
            as="li"
            key={p.id}
            role="listitem"
            data-testid="problem-row"
            data-severity={p.severity}
            data-acknowledged={String(p.acknowledged)}
            borderBottomWidth="1px"
            py={3}
            opacity={p.acknowledged ? 0.65 : 1}
          >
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
                  borderRadius="md"
                  p={1}
                  _hover={{ bg: "gray.50" }}
                  _focusVisible={{ outline: "2px solid", outlineColor: "blue.500" }}
                >
                  {summary}
                </Box>
              ) : (
                <Box flex="1" minW={0} p={1}>
                  {summary}
                </Box>
              )}
              {p.acknowledged ? (
                <Tag size="lg" colorScheme="gray" flexShrink={0}>
                  <span aria-hidden="true">✔&nbsp;</span>Acknowledged
                </Tag>
              ) : (
                <Button
                  flexShrink={0}
                  size="md"
                  colorScheme="blue"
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
              <Box id={detailId} mt={3} ml={1} p={3} bg="gray.50" borderRadius="md">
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
      <HStack spacing={3} wrap="wrap">
        <SeverityBadge severity={p.severity} />
        <Text as="span" fontWeight="bold" fontSize="lg">
          {p.machineName}
        </Text>
        <Text as="span" color="gray.600" fontSize="md">
          {p.zoneName}
        </Text>
        <Text as="span" color="gray.600" fontSize="md">
          {timeText}
        </Text>
        {p.source === "live" && (
          <Tag size="sm" colorScheme="purple">
            Live
          </Tag>
        )}
        {p.issues.length > 0 && (
          <Tag
            size="sm"
            colorScheme="yellow"
            title={p.issues.map((i) => DATA_ISSUE_TEXT[i]).join("\n")}
          >
            Data issue
          </Tag>
        )}
      </HStack>
      <Text mt={1} fontSize="md" noOfLines={compact ? 1 : undefined}>
        {p.message}
      </Text>
    </>
  );
}
