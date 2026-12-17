import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { useState, type ReactNode } from "react";
import type { Bands, FaultyMachine } from "../lib/bands";
import type { Problem } from "../lib/model";
import { countBySeverity, summaryText } from "../lib/alerts";
import { SectionLabel, StateTag } from "./SectionLabel";
import { SEVERITY_STYLE, SeverityBadge } from "./SeverityBadge";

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

// One column template for every row, so severity, names, issues and times line up down the list.
const COLUMNS = { base: "96px minmax(0, 1fr)", md: "104px minmax(140px, 200px) minmax(0, 1fr) 132px 84px" };

/** Faulty machines in three urgency bands as an alarm table: Needs someone now, Warnings, Being handled (N3, N4). */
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
        <Flex
          role="status"
          align="center"
          gap={2}
          px={4}
          py={3}
          bg="bg.panel"
          border="1px solid"
          borderColor="border.subtle"
          borderRadius="6px"
          color="fg.secondary"
          fontSize="14px"
        >
          <Box as="span" aria-hidden="true" color="fg.muted">
            ✓
          </Box>
          No machines need attention.
        </Flex>
      ) : (
        <>
          <Section title="Needs someone now" count={bands.now.length}>
            <Rows items={bands.now} {...row} />
          </Section>
          <Section title="Warnings" count={bands.warnings.length}>
            <Rows items={visibleWarnings} {...row} />
            {hiddenWarnings > 0 && (
              <Button
                mt={1}
                size="xs"
                variant="ghost"
                color="fg.secondary"
                fontWeight={500}
                _hover={{ bg: "bg.hover", color: "fg.primary" }}
                onClick={() => setShowAllWarnings((s) => !s)}
              >
                {showAllWarnings ? "Show fewer" : `Show ${hiddenWarnings} more`}
              </Button>
            )}
          </Section>
        </>
      )}

      {bands.handled.length > 0 && (
        <Box as="section" mt={5}>
          <Flex as="h3" align="center" gap={3} m={0} mb={2}>
            <Button
              variant="unstyled"
              display="inline-flex"
              h="auto"
              minW={0}
              fontSize="11px"
              fontWeight={600}
              letterSpacing="0.08em"
              textTransform="uppercase"
              color="fg.secondary"
              _hover={{ color: "fg.primary" }}
              aria-expanded={handledOpen}
              aria-controls="being-handled"
              onClick={() => setHandledOpen((o) => !o)}
            >
              <span aria-hidden="true">{handledOpen ? "▾" : "▸"}&nbsp;</span>
              Being handled · {bands.handled.length}
            </Button>
            <Box flex="1" h="1px" bg="border.subtle" aria-hidden="true" />
          </Flex>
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
    <Box as="section" mt={4} _first={{ mt: 0 }} aria-label={title}>
      <SectionLabel count={count}>{title}</SectionLabel>
      {children}
    </Box>
  );
}

function Rows({ items, ...row }: RowProps & { items: FaultyMachine[] }) {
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
  // Stopped with no alert is as urgent as a critical; handled rows lose their colour (grey = under control).
  const barColor = handled ? "border.strong" : f.worst ? SEVERITY_STYLE[f.worst].fg : "alarm.critical";

  return (
    <Box
      as="li"
      role="listitem"
      data-testid="faulty-row"
      data-band={f.band}
      data-machine={f.machine.id}
      aria-current={isSelected ? "true" : undefined}
      position="relative"
      display="flex"
      alignItems="center"
      gap={3}
      minH="56px"
      pl="4px"
      pr={3}
      bg={isSelected ? "bg.raised" : "transparent"}
      boxShadow={isSelected ? "inset 0 0 0 1px var(--chakra-colors-accent)" : undefined}
      borderTop="1px solid"
      borderTopColor="border.subtle"
      _first={{ borderTop: "none" }}
      _hover={{ bg: isSelected ? "bg.raised" : "bg.hover" }}
      color={handled ? "fg.muted" : "fg.primary"}
    >
      <Box position="absolute" left={0} top={0} bottom={0} w="4px" bg={barColor} aria-hidden="true" />
      <Box
        as="button"
        type="button"
        flex="1"
        minW={0}
        display="grid"
        gridTemplateColumns={COLUMNS}
        alignItems="center"
        columnGap={4}
        rowGap={1}
        textAlign="left"
        py={2}
        pl={3}
        aria-label={`Open details for ${name}`}
        onClick={() => onSelect(f.machine.id)}
        _focusVisible={{ outline: "2px solid", outlineColor: "accent", outlineOffset: "-2px" }}
      >
        <Box opacity={handled ? 0.6 : 1}>
          {f.worst ? (
            <SeverityBadge severity={f.worst} />
          ) : (
            <StateTag color="alarm.critical">
              <span aria-hidden="true">■&nbsp;</span>Stopped
            </StateTag>
          )}
        </Box>
        <Box minW={0}>
          <Flex align="center" gap={2} minW={0}>
            <Text as="span" fontSize="15px" fontWeight={600} noOfLines={1} color={handled ? "fg.secondary" : "fg.primary"}>
              {name}
            </Text>
            {f.stopped && f.worst && !handled && <StateTag color="alarm.critical">Stopped</StateTag>}
            {isNew && <StateTag color="accent">New</StateTag>}
          </Flex>
          <Text as="span" display="block" fontSize="12px" color="fg.muted" noOfLines={1}>
            {zoneName(f.machine.zoneId)}
          </Text>
        </Box>
        <Text
          as="span"
          display="block"
          gridColumn={{ base: "1 / -1", md: "auto" }}
          fontSize="14px"
          color={handled ? "fg.muted" : "fg.secondary"}
          noOfLines={1}
          title={f.headline}
        >
          {f.headline}
        </Text>
        <Flex display={{ base: "none", md: "flex" }} align="center" gap={2} minW={0}>
          {summary && (
            <Text as="span" fontSize="12px" color="fg.muted" noOfLines={1} data-testid="faulty-summary">
              {summary}
            </Text>
          )}
          {handled && <StateTag>Acknowledged</StateTag>}
        </Flex>
        <Text
          as="span"
          display={{ base: "none", md: "block" }}
          fontSize="12px"
          color="fg.muted"
          textAlign="right"
          whiteSpace="nowrap"
          sx={{ fontVariantNumeric: "tabular-nums" }}
        >
          {f.headlineProblem ? formatTime(f.headlineProblem, now) : ""}
        </Text>
      </Box>
      <Box w={{ base: "auto", md: "150px" }} flexShrink={0} display="flex" justifyContent="flex-end">
        {!handled && f.open.length > 0 && (
          <AcknowledgeAction name={name} open={f.open} pendingIds={pendingIds} onAcknowledge={onAcknowledge} />
        )}
      </Box>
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
      size="sm"
      variant="ack"
      fontSize="13px"
      isDisabled={allPending}
      aria-label={single && !allPending ? `Acknowledge ${name}: ${single.message}` : undefined}
      onClick={() => open.filter((p) => !pendingIds.has(p.id)).forEach((p) => onAcknowledge(p.id))}
    >
      {label}
    </Button>
  );
}
