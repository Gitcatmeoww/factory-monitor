import { Box, Button, Flex, HStack, Heading, Tag, Text } from "@chakra-ui/react";
import { useState, type ReactNode } from "react";
import type { MachineGroup } from "../lib/groups";
import type { Problem, Severity } from "../lib/model";
import { DATA_ISSUE_TEXT } from "./ProblemList";
import { RawData } from "./RawData";
import { SeverityBadge } from "./SeverityBadge";

interface MachineProblemListProps {
  groups: MachineGroup[]; // active groups, already sorted by groupByMachine
  handled: MachineGroup[];
  now: number;
  formatTime: (p: Problem, now: number) => string;
  onAcknowledge: (id: string) => void;
  pendingIds: Set<string>;
  renderDetail?: (group: MachineGroup) => ReactNode; // machine-level detail (readings etc.)
  limit?: number; // show only the first N active groups (dashboard), no handled section
  highlightIds?: Set<string>; // problem ids new since the user last looked
}

const SEVERITY_ORDER: Severity[] = ["critical", "warning", "info"];

/** "1 critical · 2 warning", open problems only. */
export function summaryText(counts: Record<Severity, number>): string {
  return SEVERITY_ORDER.filter((s) => counts[s] > 0)
    .map((s) => `${counts[s]} ${s}`)
    .join(" · ");
}

/** Newest open problem by time; falls back to the top-ranked one when no time is valid. */
function newestOpen(group: MachineGroup): Problem | undefined {
  let newest: Problem | undefined;
  for (const p of group.open) {
    if (p.time !== null && (newest?.time == null || p.time > newest.time)) newest = p;
  }
  return newest ?? group.open[0];
}

const EMPTY = new Set<string>();

export function MachineProblemList({
  groups,
  handled,
  now,
  formatTime,
  onAcknowledge,
  pendingIds,
  renderDetail,
  limit,
  highlightIds = EMPTY,
}: MachineProblemListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [handledOpen, setHandledOpen] = useState(false);
  const visible = limit === undefined ? groups : groups.slice(0, Math.max(0, limit));
  const showHandled = limit === undefined && handled.length > 0;

  return (
    <Box>
      <Box as="ul" role="list" listStyleType="none" m={0} p={0}>
        {visible.map((g) => {
          const isExpanded = expandedId === g.machineId;
          const detailId = `machine-detail-${g.machineId}`;
          const newest = newestOpen(g);
          const isNew = g.open.some((p) => highlightIds.has(p.id));
          const single = g.open.length === 1 ? g.open[0] : undefined;
          const allPending = g.open.every((p) => pendingIds.has(p.id));

          return (
            <Box
              as="li"
              key={g.machineId}
              role="listitem"
              data-testid="machine-row"
              data-severity={g.worst}
              borderBottomWidth="1px"
              py={3}
            >
              <Flex align="center" gap={3}>
                <Box
                  as="button"
                  type="button"
                  flex="1"
                  minW={0}
                  textAlign="left"
                  aria-expanded={isExpanded}
                  aria-controls={detailId}
                  aria-label={`Show details for ${g.machineName}`}
                  onClick={() => setExpandedId(isExpanded ? null : g.machineId)}
                  borderRadius="md"
                  p={1}
                  _hover={{ bg: "gray.50" }}
                  _focusVisible={{ outline: "2px solid", outlineColor: "blue.500" }}
                >
                  <HStack spacing={3} wrap="wrap">
                    <SeverityBadge severity={g.worst} />
                    <Text as="span" fontWeight="bold" fontSize="xl">
                      {g.machineName}
                    </Text>
                    <Text as="span" color="gray.600" fontSize="md">
                      {g.zoneName}
                    </Text>
                    <Text as="span" fontSize="md" fontWeight="semibold" data-testid="machine-summary">
                      {summaryText(g.openCounts)}
                    </Text>
                    {isNew && <NewTag />}
                    <Text as="span" color="blue.600" fontSize="sm" fontWeight="semibold">
                      {isExpanded ? "Hide details ▾" : "Details ▸"}
                    </Text>
                  </HStack>
                  {newest && (
                    <Text mt={1} fontSize="md" noOfLines={1}>
                      {newest.message}
                      <Text as="span" color="gray.600">
                        {" · "}
                        {formatTime(newest, now)}
                      </Text>
                    </Text>
                  )}
                </Box>
                {single ? (
                  <AcknowledgeButton
                    machineName={g.machineName}
                    problem={single}
                    isPending={pendingIds.has(single.id)}
                    onAcknowledge={onAcknowledge}
                  />
                ) : (
                  <Button
                    flexShrink={0}
                    size="md"
                    colorScheme="blue"
                    isDisabled={allPending}
                    onClick={() =>
                      g.open.filter((p) => !pendingIds.has(p.id)).forEach((p) => onAcknowledge(p.id))
                    }
                  >
                    {allPending ? "Acknowledging…" : `Acknowledge all (${g.open.length})`}
                  </Button>
                )}
              </Flex>
              {isExpanded && (
                <Box id={detailId} mt={3} ml={1} p={3} bg="gray.50" borderRadius="md">
                  <Text fontWeight="semibold" mb={1}>
                    Problems on this machine ({g.open.length + g.acknowledged.length})
                  </Text>
                  <Box as="ul" role="list" listStyleType="none" m={0} p={0} mb={renderDetail ? 4 : 0}>
                    {[...g.open, ...g.acknowledged].map((p) => (
                      <ProblemLine
                        key={p.id}
                        problem={p}
                        machineName={g.machineName}
                        timeText={formatTime(p, now)}
                        isPending={pendingIds.has(p.id)}
                        isNew={highlightIds.has(p.id)}
                        onAcknowledge={onAcknowledge}
                      />
                    ))}
                  </Box>
                  {renderDetail?.(g)}
                </Box>
              )}
            </Box>
          );
        })}
      </Box>

      {showHandled && (
        <Box mt={6}>
          <Heading as="h3" size="md">
            <Button
              variant="ghost"
              size="lg"
              aria-expanded={handledOpen}
              aria-controls="handled-machines"
              onClick={() => setHandledOpen((o) => !o)}
            >
              <span aria-hidden="true">{handledOpen ? "▾" : "▸"}&nbsp;</span>
              Acknowledged ({handled.length} {handled.length === 1 ? "machine" : "machines"})
            </Button>
          </Heading>
          {handledOpen && (
            <Box as="ul" role="list" id="handled-machines" listStyleType="none" m={0} p={0}>
              {handled.map((g) => (
                <Box
                  as="li"
                  key={g.machineId}
                  role="listitem"
                  data-testid="handled-machine-row"
                  data-severity={g.worst}
                  borderBottomWidth="1px"
                  py={3}
                  opacity={0.65}
                >
                  <HStack spacing={3} wrap="wrap" p={1}>
                    <SeverityBadge severity={g.worst} />
                    <Text as="span" fontWeight="bold" fontSize="lg">
                      {g.machineName}
                    </Text>
                    <Text as="span" color="gray.600" fontSize="md">
                      {g.zoneName}
                    </Text>
                    <Tag size="lg" colorScheme="gray">
                      <span aria-hidden="true">✔&nbsp;</span>
                      {g.acknowledged.length} acknowledged
                    </Tag>
                  </HStack>
                </Box>
              ))}
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}

function NewTag() {
  return (
    <Tag size="sm" colorScheme="teal" variant="outline">
      New
    </Tag>
  );
}

function AcknowledgeButton({
  machineName,
  problem: p,
  isPending,
  onAcknowledge,
}: {
  machineName: string;
  problem: Problem;
  isPending: boolean;
  onAcknowledge: (id: string) => void;
}) {
  return (
    <Button
      flexShrink={0}
      size="md"
      colorScheme="blue"
      isDisabled={isPending}
      aria-label={`Acknowledge ${machineName}: ${p.message}`}
      onClick={() => onAcknowledge(p.id)}
    >
      {isPending ? "Acknowledging…" : "Acknowledge"}
    </Button>
  );
}

function ProblemLine({
  problem: p,
  machineName,
  timeText,
  isPending,
  isNew,
  onAcknowledge,
}: {
  problem: Problem;
  machineName: string;
  timeText: string;
  isPending: boolean;
  isNew: boolean;
  onAcknowledge: (id: string) => void;
}) {
  return (
    <Box
      as="li"
      role="listitem"
      data-testid="machine-problem-row"
      data-severity={p.severity}
      data-acknowledged={String(p.acknowledged)}
      py={2}
      borderTopWidth="1px"
      _first={{ borderTopWidth: 0 }}
      opacity={p.acknowledged ? 0.65 : 1}
    >
      <Flex align="center" gap={3}>
        <Box flex="1" minW={0}>
          <HStack spacing={3} wrap="wrap">
            <SeverityBadge severity={p.severity} />
            <Text as="span" fontSize="md">
              {p.message}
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
            {isNew && <NewTag />}
          </HStack>
          <Box mt={1}>
            <RawData problem={p} />
          </Box>
        </Box>
        {p.acknowledged ? (
          <Tag size="lg" colorScheme="gray" flexShrink={0}>
            <span aria-hidden="true">✔&nbsp;</span>Acknowledged
          </Tag>
        ) : (
          <AcknowledgeButton
            machineName={machineName}
            problem={p}
            isPending={isPending}
            onAcknowledge={onAcknowledge}
          />
        )}
      </Flex>
    </Box>
  );
}
