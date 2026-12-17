// Shift history (plant manager view). Derives per-machine state timelines, availability, stop
// counts and alerts-per-hour purely from the event + alert feeds; see history.types.ts.
//
// Rules (explicit on purpose, each covered by history.test.ts):
// - Window: to = latest of the valid event times and the machines' lastUpdated (not rounded up);
//   from = earliest valid event time floored to the UTC hour, but never more than MAX_WINDOW_MS
//   before `to` (then floor(to - MAX_WINDOW_MS)). No valid events -> {0, 0}. The cap keeps the
//   hourly charts bounded whatever the timestamps say: live telemetry stamps lastUpdated with
//   its own clock, and a feed months behind it once made the page draw ~11,000 hours and hang.
// - Events before window.from are not drawn but still set the state a machine enters it in.
// - lastEventTime = latest valid event time (null without one), so the page can say when the
//   events stop well before the window does.
// - Events with an unparseable timestamp or a machineId not in `machines` are ignored.
// - State per machine starts "unknown" at window.from. machine_started -> running.
//   machine_stopped -> classified by message (case-insensitive): "maintenance" -> maintenance,
//   "idle" -> idle, anything else -> fault. maintenance_scheduled is a plan, not a state change;
//   alert_raised / alert_cleared do not change state either.
// - Segments are contiguous over [window.from, window.to); equal adjacent states are merged
//   (the first segment's reason is kept) and zero-length segments are dropped.
// - availability = running ms / (running + fault + maintenance + idle ms), "unknown" excluded;
//   null when that denominator is 0.
// - stops = transitions from running into fault / maintenance / idle; faultStops = into fault.
// - alertsPerHour: one bucket per UTC hour from window.from to the hour containing window.to
//   (zeros included). Problems with a null time or a time outside [from, to] are skipped.

import type { FactoryEvent, Machine } from "../types";
import type { Problem, Severity } from "./model";
import { FLOOR_LAYOUT, type FloorLayoutConfig } from "../config/floorLayout";
import type {
  HistoryState,
  HourBucket,
  MachineTimeline,
  ShiftHistory,
  StateSegment,
} from "./history.types";

export const HOUR_MS = 60 * 60 * 1000;
/** Longest stretch the shift history covers, so the hourly charts stay bounded. */
export const MAX_WINDOW_MS = 24 * HOUR_MS;

export interface ShiftHistoryInput {
  events: FactoryEvent[];
  machines: Machine[];
  problems: Problem[];
  order?: FloorLayoutConfig;
}

interface ValidEvent {
  event: FactoryEvent;
  time: number;
  index: number; // original position, to keep same-time events in feed order
}

const floorToHour = (ms: number) => Math.floor(ms / HOUR_MS) * HOUR_MS;

const emptyCounts = (): Record<Severity, number> => ({ critical: 0, warning: 0, info: 0 });

/** Map a machine_stopped message to the state it leaves the machine in. */
export function classifyStop(message: string): HistoryState {
  const text = message.toLowerCase();
  if (text.includes("maintenance")) return "maintenance";
  if (text.includes("idle")) return "idle";
  return "fault";
}

/** The state an event moves its machine into, or null when it does not change state. */
function stateAfter(event: FactoryEvent): HistoryState | null {
  switch (event.type) {
    case "machine_started":
      return "running";
    case "machine_stopped":
      return classifyStop(event.message);
    default:
      return null; // alert_raised, alert_cleared, maintenance_scheduled
  }
}

/** Machines in floor line order: known zones, then known machines; unknowns after, by id. */
export function orderMachines(machines: Machine[], order: FloorLayoutConfig): Machine[] {
  const rank = (index: number) => (index === -1 ? Number.MAX_SAFE_INTEGER : index);
  return [...machines].sort((a, b) => {
    const zoneDiff = rank(order.lineOrder.indexOf(a.zoneId)) - rank(order.lineOrder.indexOf(b.zoneId));
    if (zoneDiff !== 0) return zoneDiff;
    if (a.zoneId !== b.zoneId) return a.zoneId.localeCompare(b.zoneId); // two unknown zones
    const stations = order.machineOrder[a.zoneId] ?? [];
    const machineDiff = rank(stations.indexOf(a.id)) - rank(stations.indexOf(b.id));
    if (machineDiff !== 0) return machineDiff;
    return a.id.localeCompare(b.id);
  });
}

function buildSegments(
  events: ValidEvent[],
  window: { from: number; to: number },
): StateSegment[] {
  const segments: StateSegment[] = [];
  let current: StateSegment = { state: "unknown", from: window.from, to: window.to };

  for (const { event, time } of events) {
    const next = stateAfter(event);
    if (next === null || next === current.state) continue; // merge repeated equal states
    const at = Math.max(time, window.from); // a pre-window event only sets the starting state
    current.to = at;
    if (current.to > current.from) segments.push(current); // drop zero-length
    current = { state: next, from: at, to: window.to, reason: event.message };
  }
  if (current.to > current.from) segments.push(current);

  // A zero-length drop can leave two equal states adjacent (A, B@t, A@t): merge them.
  return segments.reduce<StateSegment[]>((merged, segment) => {
    const last = merged[merged.length - 1];
    if (last && last.state === segment.state) last.to = segment.to;
    else merged.push({ ...segment });
    return merged;
  }, []);
}

function countStops(timelines: MachineTimeline[]) {
  let stops = 0;
  let faultStops = 0;
  for (const { segments } of timelines) {
    for (let i = 1; i < segments.length; i++) {
      if (segments[i - 1].state !== "running") continue;
      const next = segments[i].state;
      if (next === "fault" || next === "maintenance" || next === "idle") stops++;
      if (next === "fault") faultStops++;
    }
  }
  return { stops, faultStops };
}

function computeAvailability(timelines: MachineTimeline[]): number | null {
  let running = 0;
  let known = 0;
  for (const { segments } of timelines) {
    for (const segment of segments) {
      if (segment.state === "unknown") continue;
      const length = segment.to - segment.from;
      known += length;
      if (segment.state === "running") running += length;
    }
  }
  return known === 0 ? null : running / known;
}

function bucketAlerts(problems: Problem[], window: { from: number; to: number }, hasWindow: boolean) {
  const alertsPerHour: HourBucket[] = [];
  if (hasWindow) {
    for (let hour = window.from; hour <= floorToHour(window.to); hour += HOUR_MS) {
      alertsPerHour.push({ hourStart: hour, counts: emptyCounts() });
    }
  }
  let totalAlerts = 0;
  let skippedAlerts = 0;
  for (const problem of problems) {
    const { time } = problem;
    if (!hasWindow || time === null || time < window.from || time > window.to) {
      skippedAlerts++;
      continue;
    }
    const bucket = alertsPerHour[Math.floor((time - window.from) / HOUR_MS)];
    bucket.counts[problem.severity]++;
    totalAlerts++;
  }
  return { alertsPerHour, totalAlerts, skippedAlerts };
}

export function buildShiftHistory(input: ShiftHistoryInput): ShiftHistory {
  const { events, machines, problems, order = FLOOR_LAYOUT } = input;
  const knownIds = new Set(machines.map((m) => m.id));

  const valid: ValidEvent[] = events
    .map((event, index) => ({ event, time: Date.parse(event.timestamp), index }))
    .filter(({ event, time }) => !Number.isNaN(time) && knownIds.has(event.machineId))
    .sort((a, b) => a.time - b.time || a.index - b.index);

  const hasWindow = valid.length > 0;
  let window = { from: 0, to: 0 };
  if (hasWindow) {
    const lastUpdated = machines
      .map((m) => Date.parse(m.lastUpdated))
      .filter((t) => !Number.isNaN(t));
    const to = Math.max(valid[valid.length - 1].time, ...lastUpdated);
    window = { from: floorToHour(Math.max(valid[0].time, to - MAX_WINDOW_MS)), to };
  }

  const eventsByMachine = new Map<string, ValidEvent[]>();
  for (const item of valid) {
    const list = eventsByMachine.get(item.event.machineId) ?? [];
    list.push(item);
    eventsByMachine.set(item.event.machineId, list);
  }

  const timelines: MachineTimeline[] = orderMachines(machines, order).map((machine) => ({
    machineId: machine.id,
    machineName: machine.name,
    zoneId: machine.zoneId,
    segments: buildSegments(eventsByMachine.get(machine.id) ?? [], window),
  }));

  return {
    window,
    lastEventTime: hasWindow ? valid[valid.length - 1].time : null,
    timelines,
    availability: computeAvailability(timelines),
    ...countStops(timelines),
    ...bucketAlerts(problems, window, hasWindow),
  };
}

/**
 * When the events stop more than an hour before the window ends (the states after that are only
 * carried forward), the time of the last event; otherwise null.
 */
export function eventsStaleSince(history: Pick<ShiftHistory, "window" | "lastEventTime">): number | null {
  const { lastEventTime, window } = history;
  return lastEventTime !== null && window.to - lastEventTime > HOUR_MS ? lastEventTime : null;
}
