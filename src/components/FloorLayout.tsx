import { Box, Flex, Heading, HStack, Text } from "@chakra-ui/react";
import { useId, type KeyboardEvent } from "react";
import { zoneCode, type LayoutZone } from "../lib/layout";
import type { Machine } from "../types";
import { MachineGlyph } from "./MachineGlyph";

export interface OpenCounts {
  critical: number;
  warning: number;
  info: number;
}

export interface FloorLayoutProps {
  zones: LayoutZone[];
  openByMachine: Map<string, OpenCounts>;
  selectedZoneId?: string | null;
  selectedMachineId?: string | null;
  /** Click a zone bay to filter to it; click the selected zone again to clear (null). */
  onSelectZone: (zoneId: string | null) => void;
  onSelectMachine: (machineId: string) => void;
}

/**
 * Status lamp colour per state. Running gets a small green lamp so novice operators get the "OK" they
 * expect; the machine drawing itself stays grey, so red and amber remain the loudest things on screen.
 */
export const MACHINE_LOOK: Record<Machine["status"], { word: string; token: string }> = {
  running: { word: "Running", token: "state.ok" },
  error: { word: "Fault", token: "alarm.critical" },
  maintenance: { word: "Maintenance", token: "state.maintenance" },
  idle: { word: "Idle", token: "state.idle" },
};

const LEGEND: { word: string; token: string; hollow?: boolean }[] = [
  { word: "Running", token: "state.ok" },
  { word: "Fault", token: "alarm.critical" },
  { word: "Warning", token: "alarm.warning" },
  { word: "Maintenance", token: "state.maintenance" },
  { word: "Idle", token: "state.idle", hollow: true },
];

/** "1 critical, 2 warning" for the non-zero severities, or "" when nothing is open. */
export function openSummary(counts: OpenCounts | undefined): string {
  if (!counts) return "";
  return (["critical", "warning", "info"] as const)
    .filter((s) => counts[s] > 0)
    .map((s) => `${counts[s]} ${s}`)
    .join(", ");
}

const totalOpen = (c: OpenCounts | undefined) => (c ? c.critical + c.warning + c.info : 0);

/** Chakra exposes semantic tokens as CSS variables; SVG paints via style so var() resolves. */
const cv = (token: string) => `var(--chakra-colors-${token.replace(/\./g, "-")})`;

const truncate = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, Math.max(1, max - 1))}…`);

function onActivate(action: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      action();
    }
  };
}

// ---------------------------------------------------------------------------------------------
// Geometry (SVG user units). Everything is derived from the data: bays widen with their machine
// count, machines alternate above/below the line and wrap into extra rows when a bay is crowded.

const OUTSIDE = 56; // apron outside the walls (receiving / shipping lanes)
const WALL_TOP = 20;
const HEADER_H = 64; // bay label + health readout
const SLOT_W = 96;
const MAX_COLS = 3;
const BAY_PAD = 24;
const MIN_BAY_W = 200;
const GLYPH = 60;
const ROW_GAP = 92; // conveyor centre to nearest machine centre
const ROW_H = 116;
const CONV_H = 28;
const DOOR = 34; // half-height of door openings
const LABEL_DY = GLYPH / 2 + 16;
const TARGET_ASPECT = 0.5; // pad aisles so the plan isn't a thin strip on wide screens

interface PlacedMachine {
  machine: Machine;
  x: number;
  y: number;
  side: -1 | 1; // -1 above the conveyor, 1 below
}

interface PlacedBay {
  lz: LayoutZone;
  x: number;
  w: number;
  machines: PlacedMachine[];
}

interface Plan {
  width: number;
  height: number;
  wallBottom: number;
  convY: number;
  bays: PlacedBay[];
}

function planFloor(zones: LayoutZone[]): Plan {
  const shapes = zones.map((lz) => {
    const perSide = Math.ceil(lz.machines.length / 2);
    const cols = Math.min(Math.max(perSide, 1), MAX_COLS);
    const rows = Math.max(1, Math.ceil(perSide / MAX_COLS));
    return { lz, cols, rows, w: Math.max(MIN_BAY_W, cols * SLOT_W + 2 * BAY_PAD) };
  });
  const rows = Math.max(1, ...shapes.map((s) => s.rows));
  const width = OUTSIDE * 2 + shapes.reduce((sum, s) => sum + s.w, 0);

  const span = (rows - 1) * ROW_H + ROW_GAP; // conveyor centre to the farthest row centre
  const naturalH = WALL_TOP + HEADER_H + span + span + GLYPH / 2 + 34 + WALL_TOP;
  const extra = Math.max(0, width * TARGET_ASPECT - naturalH) / 2;
  const convY = WALL_TOP + HEADER_H + extra + span;
  const wallBottom = convY + span + GLYPH / 2 + 34 + extra;

  let x = OUTSIDE;
  const bays = shapes.map(({ lz, cols, w }) => {
    const inner = cols * SLOT_W;
    const left = x + (w - inner) / 2;
    const machines = lz.machines.map((machine, i): PlacedMachine => {
      const side = i % 2 === 0 ? -1 : 1;
      const k = Math.floor(i / 2);
      const row = Math.floor(k / cols);
      return {
        machine,
        side,
        x: left + (k % cols) * SLOT_W + SLOT_W / 2,
        y: convY + side * (ROW_GAP + row * ROW_H),
      };
    });
    const bay = { lz, x, w, machines };
    x += w;
    return bay;
  });
  return { width, height: wallBottom + WALL_TOP, wallBottom, convY, bays };
}

// ---------------------------------------------------------------------------------------------

/**
 * Live plan view of the floor for supervisors and the plant manager: building shell, zone bays
 * in line order along the main conveyor, every machine drawn by type. Grey is normal; only
 * faults, warnings, maintenance and idle machines take colour. Data comes only via props, so it
 * agrees with the problem list; zones and machines the layout config doesn't know still show.
 */
export function FloorLayout({
  zones,
  openByMachine,
  selectedZoneId = null,
  selectedMachineId = null,
  onSelectZone,
  onSelectMachine,
}: FloorLayoutProps) {
  const uid = useId().replace(/:/g, "");
  return (
    <Box as="section" aria-labelledby="floor-layout-heading" bg="bg.panel" borderWidth="1px" borderColor="border.subtle" borderRadius="md">
      <Flex justify="space-between" align="center" wrap="wrap" gap={3} px={4} py={3} borderBottomWidth="1px" borderColor="border.subtle">
        <HStack spacing={3} align="baseline">
          <Heading id="floor-layout-heading" as="h2" fontSize="xs" letterSpacing="0.12em" textTransform="uppercase" color="fg.secondary">
            Floor — Live
          </Heading>
          <Text fontSize="xs" color="fg.muted">
            Line order and positions are assumed
          </Text>
        </HStack>
        <HStack as="ul" listStyleType="none" spacing={4} fontSize="xs" color="fg.secondary" aria-label="Legend">
          {LEGEND.map((l) => (
            <HStack as="li" key={l.word} spacing={1.5}>
              <Box
                as="span"
                aria-hidden="true"
                w="8px"
                h="8px"
                borderRadius="full"
                borderWidth="1.5px"
                borderColor={l.token}
                bg={l.hollow ? "transparent" : l.token}
              />
              <span>{l.word}</span>
            </HStack>
          ))}
        </HStack>
      </Flex>

      {zones.length === 0 ? (
        <Text color="fg.muted" fontSize="sm" px={4} py={6}>
          No zones to show.
        </Text>
      ) : (
        <Box overflowX="auto" p={3}>
          <FloorPlan
            uid={uid}
            plan={planFloor(zones)}
            openByMachine={openByMachine}
            selectedZoneId={selectedZoneId}
            selectedMachineId={selectedMachineId}
            onSelectZone={onSelectZone}
            onSelectMachine={onSelectMachine}
          />
        </Box>
      )}
    </Box>
  );
}

const SVG_CSS = `
.fm-hit { cursor: pointer; outline: none; }
.fm-bay:hover { fill: rgba(255,255,255,0.018); }
.fm-bay:focus-visible { stroke: ${cv("accent")}; stroke-width: 2; }
.fm-focus { opacity: 0; }
.fm-machine:hover .fm-hover { opacity: 1; }
.fm-machine:focus-visible .fm-focus { opacity: 1; }
.fm-hover { opacity: 0; }
.fm-halo { animation: fm-pulse 2s ease-in-out infinite; }
@keyframes fm-pulse { 0%, 100% { opacity: 0.35; } 50% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .fm-halo { animation: none; opacity: 0.7; } }
`;

function FloorPlan({
  uid,
  plan,
  openByMachine,
  selectedZoneId,
  selectedMachineId,
  onSelectZone,
  onSelectMachine,
}: {
  uid: string;
  plan: Plan;
  openByMachine: Map<string, OpenCounts>;
  selectedZoneId: string | null;
  selectedMachineId: string | null;
  onSelectZone: (zoneId: string | null) => void;
  onSelectMachine: (machineId: string) => void;
}) {
  const { width, height, wallBottom, convY, bays } = plan;
  const x0 = OUTSIDE;
  const x1 = width - OUTSIDE;
  const ids = { floor: `${uid}-floor`, belt: `${uid}-belt` };
  // Walls with door openings on the conveyor axis: receiving on the left, shipping on the right.
  const wall = [
    `M${x0} ${convY - DOOR}V${WALL_TOP}H${x1}V${convY - DOOR}`,
    `M${x0} ${convY + DOOR}V${wallBottom}H${x1}V${convY + DOOR}`,
  ].join("");
  const stoppedMachines = bays.flatMap((b) => b.machines).filter((p) => p.machine.status === "error");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      style={{ display: "block", height: "auto", minWidth: 640, fontFamily: "inherit" }}
      role="group"
      aria-label="Factory floor plan"
    >
      <style>{SVG_CSS}</style>
      <defs>
        {/* Concrete slab: faint 24-unit grid of expansion joints. */}
        <pattern id={ids.floor} width={24} height={24} patternUnits="userSpaceOnUse">
          <rect width={24} height={24} style={{ fill: cv("bg.panel") }} />
          <path d="M24 0H0V24" style={{ fill: "none", stroke: cv("border.subtle"), strokeWidth: 0.6, opacity: 0.55 }} />
        </pattern>
        {/* Belt surface: closely spaced cleats. */}
        <pattern id={ids.belt} width={8} height={CONV_H} patternUnits="userSpaceOnUse" y={convY - CONV_H / 2}>
          <rect width={8} height={CONV_H} style={{ fill: cv("bg.raised") }} />
          <path d={`M4 3V${CONV_H - 3}`} style={{ stroke: cv("border.strong"), strokeWidth: 1.2 }} />
        </pattern>
      </defs>

      {/* Building slab and shell (double stroke = wall thickness). */}
      <rect x={x0} y={WALL_TOP} width={x1 - x0} height={wallBottom - WALL_TOP} fill={`url(#${ids.floor})`} />
      <path d={wall} style={{ fill: "none", stroke: cv("border.strong"), strokeWidth: 7, strokeLinejoin: "miter" }} />
      <path d={wall} style={{ fill: "none", stroke: cv("bg.canvas"), strokeWidth: 2.5 }} />

      {/* Doors and outside apron labels. */}
      <DoorLabel x={x0 / 2} y={convY - CONV_H / 2 - 10} text="RECEIVING" />
      <DoorLabel x={x1 + OUTSIDE / 2} y={convY - CONV_H / 2 - 10} text="SHIPPING DOCK" />
      {[-1, 1].map((s) => (
        <rect key={s} x={x1 + 4} y={convY + s * (DOOR + 2) - (s < 0 ? 6 : 0)} width={10} height={6} style={{ fill: cv("border.strong") }} />
      ))}

      {/* Bays: dividers, columns, labels, click targets. */}
      {bays.map((bay, i) => (
        <Bay
          key={bay.lz.zone.id}
          bay={bay}
          index={i}
          first={i === 0}
          wallBottom={wallBottom}
          selected={bay.lz.zone.id === selectedZoneId}
          onToggle={() => onSelectZone(bay.lz.zone.id === selectedZoneId ? null : bay.lz.zone.id)}
        />
      ))}

      {/* Main conveyor through both doors, flow left to right. */}
      <g aria-hidden="true">
        <rect x={0} y={convY - CONV_H / 2} width={width} height={CONV_H} fill={`url(#${ids.belt})`} />
        <path d={`M0 ${convY - CONV_H / 2}H${width}M0 ${convY + CONV_H / 2}H${width}`} style={{ stroke: cv("equip.normal"), strokeWidth: 2 }} />
        {Array.from({ length: Math.floor(width / 64) }, (_, k) => {
          const cx = 32 + k * 64;
          return (
            <path
              key={k}
              d={`M${cx - 4} ${convY - 6}L${cx + 3} ${convY}L${cx - 4} ${convY + 6}`}
              style={{ fill: "none", stroke: cv("fg.muted"), strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" }}
            />
          );
        })}
        {/* Feeders from each station to the line. */}
        {bays.flatMap((b) =>
          b.machines.map((p) => (
            <path
              key={p.machine.id}
              d={`M${p.x} ${p.y - p.side * (GLYPH / 2 - 2)}V${convY + p.side * (CONV_H / 2)}`}
              style={{ stroke: cv("equip.normal"), strokeWidth: 3, opacity: 0.5 }}
            />
          )),
        )}
        {stoppedMachines.map((p) => (
          <QueueMarker key={p.machine.id} x={p.x - SLOT_W / 2 + 4} convY={convY} labelSide={(-p.side) as -1 | 1} />
        ))}
      </g>

      {bays.flatMap((b) =>
        b.machines.map((p) => (
          <MachineNode
            key={p.machine.id}
            placed={p}
            open={openByMachine.get(p.machine.id)}
            selected={p.machine.id === selectedMachineId}
            onSelect={() => onSelectMachine(p.machine.id)}
          />
        )),
      )}
    </svg>
  );
}

/** Vertical label outside a door; starts just above the belt and reads upward, so the belt never covers it. */
function DoorLabel({ x, y, text }: { x: number; y: number; text: string }) {
  return (
    <text
      x={x}
      y={y}
      transform={`rotate(-90 ${x} ${y})`}
      textAnchor="start"
      dominantBaseline="central"
      aria-hidden="true"
      style={{ fill: cv("fg.muted"), fontSize: 11, letterSpacing: "0.14em", fontWeight: 600 }}
    >
      {text}
    </text>
  );
}

const HEALTH_MARK: Record<LayoutZone["zone"]["health"], { word: string; token: string } | null> = {
  healthy: null,
  degraded: { word: "DEGRADED", token: "alarm.warning" },
  faulted: { word: "FAULTED", token: "alarm.critical" },
};

function Bay({
  bay: { lz, x, w, machines },
  index,
  first,
  wallBottom,
  selected,
  onToggle,
}: {
  bay: PlacedBay;
  index: number;
  first: boolean;
  wallBottom: number;
  selected: boolean;
  onToggle: () => void;
}) {
  const { zone, placed } = lz;
  const mark = HEALTH_MARK[zone.health];
  const tx = x + 44; // room for the zone code
  const maxChars = Math.floor((w - 58) / 7.4);
  const headerH = HEADER_H - 14;
  return (
    <g data-zone-id={zone.id}>
      {/* Alternating floor shade and a header strip, so neighbouring bays read as separate areas. */}
      <rect
        x={x}
        y={WALL_TOP}
        width={w}
        height={wallBottom - WALL_TOP}
        aria-hidden="true"
        style={{ fill: cv("fg.primary"), opacity: index % 2 === 0 ? 0.035 : 0 }}
      />
      <rect x={x + 2} y={WALL_TOP + 2} width={w - 4} height={headerH} aria-hidden="true" style={{ fill: cv("bg.raised"), opacity: 0.9 }} />
      <path d={`M${x + 2} ${WALL_TOP + 2 + headerH}H${x + w - 2}`} aria-hidden="true" style={{ stroke: cv("border.strong"), strokeWidth: 1 }} />
      {mark && <rect x={x + 2} y={WALL_TOP + 2} width={3} height={headerH} aria-hidden="true" style={{ fill: cv(mark.token) }} />}
      <text
        x={x + 14}
        y={WALL_TOP + 33}
        aria-hidden="true"
        style={{ fill: cv("fg.muted"), fontSize: 20, fontWeight: 600, fontFamily: "var(--chakra-fonts-mono)" }}
      >
        {zoneCode(index)}
      </text>
      {!first && (
        <>
          <path
            d={`M${x} ${WALL_TOP}V${wallBottom}`}
            aria-hidden="true"
            style={{ stroke: cv("border.strong"), strokeWidth: 2 }}
          />
          {/* Structural columns where bays meet the walls. */}
          {[WALL_TOP + 8, wallBottom - 16].map((cy) => (
            <rect key={cy} x={x - 4} y={cy} width={8} height={8} aria-hidden="true" style={{ fill: cv("border.strong") }} />
          ))}
        </>
      )}
      <text x={tx} y={WALL_TOP + 22} aria-hidden="true" style={{ fill: cv("fg.primary"), fontSize: 12, fontWeight: 700, letterSpacing: "0.1em" }}>
        {truncate(zone.name.toUpperCase(), maxChars)}
        {placed === "auto" && <tspan style={{ fill: cv("fg.muted"), fontWeight: 500, fontSize: 11 }}>{"  · AUTO-PLACED"}</tspan>}
      </text>
      <g aria-hidden="true">
        {mark && <rect x={tx} y={WALL_TOP + 31} width={7} height={7} rx={1} style={{ fill: cv(mark.token) }} />}
        <text x={mark ? tx + 12 : tx} y={WALL_TOP + 38} style={{ fontSize: 11, letterSpacing: "0.06em", fill: cv("fg.secondary") }}>
          {mark && <tspan style={{ fill: cv(mark.token), fontWeight: 700 }}>{`${mark.word}  `}</tspan>}
          {`${zone.running}/${zone.machineCount} RUNNING`}
        </text>
      </g>
      {machines.length === 0 && (
        <text x={x + w / 2} y={WALL_TOP + HEADER_H + 10} textAnchor="middle" aria-hidden="true" style={{ fill: cv("fg.muted"), fontSize: 12 }}>
          No machines reported
        </text>
      )}
      <rect
        className="fm-hit fm-bay"
        x={x + 3}
        y={WALL_TOP + 3}
        width={w - 6}
        height={wallBottom - WALL_TOP - 6}
        rx={4}
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        aria-label={`Filter list to ${zone.name}`}
        onClick={onToggle}
        onKeyDown={onActivate(onToggle)}
        style={{
          fill: selected ? "rgba(88,166,255,0.05)" : "transparent",
          stroke: selected ? cv("accent") : "none",
          strokeWidth: selected ? 2 : 0,
        }}
      />
    </g>
  );
}

/** Work piling up upstream of a stopped machine: amber totes on the belt plus a "QUEUE" tag. */
function QueueMarker({ x, convY, labelSide }: { x: number; convY: number; labelSide: -1 | 1 }) {
  return (
    <g data-testid="queue-marker">
      {[0, 1, 2].map((k) => (
        <rect key={k} x={x + k * 9} y={convY - 5} width={7} height={10} rx={1} style={{ fill: cv("alarm.warning"), opacity: 0.55 + k * 0.15 }} />
      ))}
      <text
        x={x + 13}
        y={convY + labelSide * (CONV_H / 2 + 10)}
        textAnchor="middle"
        dominantBaseline="central"
        style={{ fill: cv("alarm.warning"), fontSize: 10, fontWeight: 700, letterSpacing: "0.12em" }}
      >
        QUEUE
      </text>
    </g>
  );
}

function MachineNode({
  placed: { machine, x, y },
  open,
  selected,
  onSelect,
}: {
  placed: PlacedMachine;
  open: OpenCounts | undefined;
  selected: boolean;
  onSelect: () => void;
}) {
  const look = MACHINE_LOOK[machine.status];
  const count = totalOpen(open);
  const critical = (open?.critical ?? 0) > 0;
  const warning = (open?.warning ?? 0) > 0;
  const faulted = machine.status === "error";

  // Outline: the most severe abnormal condition wins; otherwise grey.
  const outline =
    faulted || critical
      ? "alarm.critical"
      : warning
        ? "alarm.warning"
        : machine.status === "maintenance"
          ? "state.maintenance"
          : machine.status === "idle"
            ? "state.idle"
            : "equip.normal";
  const badgeToken = critical ? "alarm.critical" : warning ? "alarm.warning" : "fg.muted";
  const half = GLYPH / 2;
  const lampX = half + 2;
  const lampY = -half - 2;

  return (
    <g
      className="fm-hit fm-machine"
      transform={`translate(${x} ${y})`}
      role="button"
      tabIndex={0}
      aria-label={`${machine.name}: ${look.word}${count ? `, ${count} open problem${count === 1 ? "" : "s"}` : ""}. Show details`}
      aria-current={selected ? "true" : undefined}
      data-status={machine.status}
      data-critical={critical || undefined}
      onClick={onSelect}
      onKeyDown={onActivate(onSelect)}
    >
      {faulted && <circle className="fm-halo" r={half + 10} style={{ fill: cv("alarm.criticalBg"), stroke: cv("alarm.critical"), strokeOpacity: 0.35 }} />}
      {/* Footprint pad: hover and keyboard focus highlight; selection ring. */}
      <rect x={-half - 6} y={-half - 6} width={GLYPH + 12} height={GLYPH + 12} rx={6} className="fm-hover" style={{ fill: cv("bg.hover") }} />
      <rect
        x={-half - 6}
        y={-half - 6}
        width={GLYPH + 12}
        height={GLYPH + 12}
        rx={6}
        className={selected ? undefined : "fm-focus"}
        style={{ fill: "none", stroke: cv("accent"), strokeWidth: 2 }}
      />
      <g style={{ opacity: machine.status === "idle" ? 0.6 : 1 }}>
        <MachineGlyph type={machine.type} size={GLYPH} stroke={cv(outline)} fill={cv(faulted ? "alarm.criticalBg" : "equip.normalFill")} />
      </g>

      {/* Status lamp: green when running, coloured when abnormal, hollow when idle. */}
      <circle
        cx={lampX}
        cy={lampY}
        r={4.5}
        aria-hidden="true"
        style={{
          fill: machine.status === "idle" ? cv("bg.panel") : cv(look.token),
          stroke: machine.status === "idle" ? cv(look.token) : cv("bg.panel"),
          strokeWidth: 1.5,
        }}
      />

      {count > 0 && (
        <g aria-hidden="true" transform={`translate(${-half - 2} ${-half - 2})`}>
          <circle r={8} style={{ fill: cv(badgeToken), stroke: cv("bg.panel"), strokeWidth: 1.5 }} />
          <text textAnchor="middle" dominantBaseline="central" style={{ fill: cv("bg.canvas"), fontSize: 10, fontWeight: 800 }}>
            {count > 9 ? "9+" : count}
          </text>
        </g>
      )}

      <text y={LABEL_DY} textAnchor="middle" aria-hidden="true" style={{ fill: cv(faulted ? "fg.primary" : "fg.secondary"), fontSize: 11, fontWeight: faulted ? 600 : 400 }}>
        <title>{machine.name}</title>
        {truncate(machine.name, 15)}
      </text>
    </g>
  );
}
