// Contract for the Shift history view (plant manager, N2). Everything is derived from the
// real event + alert feeds; no invented OEE inputs (planned time, cycle time, scrap) exist in the API.

import type { Severity } from "./model";

/** A machine's state over a stretch of time. "unknown" = no event yet tells us what it was doing. */
export type HistoryState = "running" | "fault" | "maintenance" | "idle" | "unknown";

export interface StateSegment {
  state: HistoryState;
  from: number; // epoch ms, inclusive
  to: number; // epoch ms, exclusive
  /** The event message that started this segment, for the tooltip. */
  reason?: string;
}

export interface MachineTimeline {
  machineId: string;
  machineName: string;
  zoneId: string;
  segments: StateSegment[]; // contiguous, sorted, covering [window.from, window.to)
}

export interface HourBucket {
  hourStart: number; // epoch ms at the top of the hour (UTC)
  counts: Record<Severity, number>;
}

export interface ShiftHistory {
  window: { from: number; to: number };
  /** Latest valid event time (epoch ms), null when there are none. */
  lastEventTime: number | null;
  timelines: MachineTimeline[]; // in floor line order (zone order, then machine order)
  /** Share of known machine-time spent running, 0–1; null when no known time. */
  availability: number | null;
  /** Times a machine went from running to fault / maintenance / idle. */
  stops: number;
  /** Of those, stops caused by a fault. */
  faultStops: number;
  alertsPerHour: HourBucket[]; // every hour in the window, zeros included
  totalAlerts: number;
  /** Alerts dropped because their timestamp is outside the window or unparseable (e.g. the 1969 one). */
  skippedAlerts: number;
}
