import { Badge, Box, Button, Flex, HStack, Heading, Tag, Text } from "@chakra-ui/react";
import { useState, type ReactNode } from "react";
import type { Bands, FaultyMachine } from "../lib/bands";
import type { Problem } from "../lib/model";
import { countBySeverity, summaryText } from "../lib/alerts";
import { SeverityBadge } from "./SeverityBadge";

export interface FaultyMachineListProps {
  bands: Bands;
  now: number;
  formatTime: (p: Problem, now: number) => string;
  onAcknowledge: (id: string) => void;
  pendingIds: Set<string>;
  onSelect: (machineId: string) => void;
  selectedId?: string | null;
  highlightIds?: Set<string>; // new problem ids -> "New" tag on the row
  zoneName: (zoneId: string) => string;
  warningLimit?: number; // default 5
}

type RowProps = Omit<FaultyMachineListProps, "bands" | "warningLimit" | "highlightIds"> & {
  highlightIds: Set<string>;
};

const EMPTY = new Set<string>();

/** Faulty machines in three urgency bands: Needs someone now, Warnings, Being handled (N3, N4). */
export function FaultyMachineList({
  bands,
  warningLimit = 5,
  highlightIds = EMPTY,
  ...rowProps
}: FaultyMachineListProps) {
  const [showAllWarnings, setShowAllWarnings] = useState(false);
  const [handledOpen, setHandledOpen] = useState(false);
  const row = { ...rowProps, highlightIds };
  const limit = Math.max(0, warningLimit);
  const hiddenWarnings = Math.max(0, bands.warnings.length - limit);
  const visibleWarnings = showAllWarnings ? bands.warnings : bands.warnings.slice(0, limit);
  const nothingActive = bands.now.length === 0 && bands.warnings.length === 0;

  return (
    <Box>
      {nothingActive ? (
        <Text fontSize="2xl" fontWeight="semibold" color="green.700" py={4} role="status">
          <span aria-hidden="true">✔ </span>No machines need attention.
        </Text>
      ) : (
        <>
          <Section title="Needs someone now" count={bands.now.length}>
            <Rows items={bands.now} {...row} />
          </Section>
          <Section title="Warnings" count={bands.warnings.length}>
            <Rows items={visibleWarnings} {...row} />
            {hiddenWarnings > 0 && (
              <Button mt={2} variant="outline" onClick={() => setShowAllWarnings((s) => !s)}>
                {showAllWarnings ? "Show fewer" : `Show ${hiddenWarnings} more`}
              </Button>
            )}
          </Section>
        </>
      )}

      {bands.handled.length > 0 && (
        <Box as="section" mt={6}>
          <Heading as="h3" size="md">
            <Button
              variant="ghost"
              size="lg"
              aria-expanded={handledOpen}
              aria-controls="being-handled"
              onClick={() => setHandledOpen((o) => !o)}
            >
              <span aria-hidden="true">{handledOpen ? "▾" : "▸"}&nbsp;</span>
              Being handled ({bands.handled.length})
            </Button>
          </Heading>
          {handledOpen && (
            <Box id="being-handled">
              <Rows items={bands.handled} {...row} />
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  if (count === 0) return null;
  return (
    <Box as="section" mt={4} aria-label={title}>
      <Heading as="h3" size="md" mb={2}>
        {title} ({count})
      </Heading>
      {children}
    </Box>
  );
}

function Rows({ items, ...row }: RowProps & { items: FaultyMachine[] }) {
  return (
    <Box as="ul" role="list" listStyleType="none" m={0} p={0}>
      {items.map((f) => (
        <Row key={f.machine.id} f={f} {...row} />
      ))}
    </Box>
  );
}

function Row({
  f,
  now,
  formatTime,
  onAcknowledge,
  pendingIds,
  onSelect,
  selectedId,
  highlightIds,
  zoneName,
}: RowProps & { f: FaultyMachine }) {
  const name = f.machine.name;
  const handled = f.band === "handled";
  const isSelected = selectedId === f.machine.id;
  const isNew = f.open.some((p) => highlightIds.has(p.id));
  const summary = summaryText(countBySeverity(f.open, { openOnly: true }));

  return (
    <Box
      as="li"
      role="listitem"
      data-testid="faulty-row"
      data-band={f.band}
      data-machine={f.machine.id}
      aria-current={isSelected ? "true" : undefined}
      borderWidth="2px"
      borderColor={isSelected ? "blue.500" : "transparent"}
      borderBottomColor={isSelected ? "blue.500" : "gray.200"}
      borderRadius="md"
      py={3}
      px={2}
      opacity={handled ? 0.65 : 1}
    >
      <Flex align="center" gap={3}>
        <Box
          as="button"
          type="button"
          flex="1"
          minW={0}
          textAlign="left"
          aria-label={`Open details for ${name}`}
          onClick={() => onSelect(f.machine.id)}
          borderRadius="md"
          p={1}
          _hover={{ bg: "gray.50" }}
          _focusVisible={{ outline: "2px solid", outlineColor: "blue.500" }}
        >
          <HStack spacing={3} wrap="wrap">
            {f.worst ? (
              <SeverityBadge severity={f.worst} />
            ) : (
              <Badge colorScheme="red" variant="solid" fontSize="sm" px={2} py={0.5} textTransform="none">
                <span aria-hidden="true">■ </span>Stopped
              </Badge>
            )}
            <Text as="span" fontWeight="bold" fontSize="xl">
              {name}
            </Text>
            <Text as="span" color="gray.600" fontSize="md">
              {zoneName(f.machine.zoneId)}
            </Text>
            {f.stopped && f.worst && (
              <Tag size="md" colorScheme="red" variant="outline">
                Stopped
              </Tag>
            )}
            {summary && (
              <Text as="span" fontSize="md" fontWeight="semibold" data-testid="faulty-summary">
                {summary}
              </Text>
            )}
            {handled && (
              <Tag size="md" colorScheme="gray">
                <span aria-hidden="true">✔&nbsp;</span>Acknowledged
              </Tag>
            )}
            {isNew && (
              <Tag size="sm" colorScheme="teal" variant="outline">
                New
              </Tag>
            )}
          </HStack>
          <Text mt={1} fontSize="md" noOfLines={1}>
            {f.headline}
            {f.headlineProblem && (
              <Text as="span" color="gray.600">
                {" · "}
                {formatTime(f.headlineProblem, now)}
              </Text>
            )}
          </Text>
        </Box>
        {!handled && f.open.length > 0 && (
          <AcknowledgeAction name={name} open={f.open} pendingIds={pendingIds} onAcknowledge={onAcknowledge} />
        )}
      </Flex>
    </Box>
  );
}

function AcknowledgeAction({
  name,
  open,
  pendingIds,
  onAcknowledge,
}: {
  name: string;
  open: Problem[];
  pendingIds: Set<string>;
  onAcknowledge: (id: string) => void;
}) {
  const allPending = open.every((p) => pendingIds.has(p.id));
  const single = open.length === 1 ? open[0] : undefined;
  const label = allPending ? "Acknowledging…" : single ? "Acknowledge" : `Acknowledge all (${open.length})`;
  return (
    <Button
      flexShrink={0}
      size="lg"
      colorScheme="blue"
      isDisabled={allPending}
      aria-label={single && !allPending ? `Acknowledge ${name}: ${single.message}` : undefined}
      onClick={() => open.filter((p) => !pendingIds.has(p.id)).forEach((p) => onAcknowledge(p.id))}
    >
      {label}
    </Button>
  );
}
