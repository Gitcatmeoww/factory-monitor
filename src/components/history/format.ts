import type { HistoryState } from "../../lib/history.types";

/** "HH:MM" in UTC: the API's timestamps are UTC and the shift window is shown in UTC. */
export function hhmm(ms: number): string {
  return new Date(ms).toISOString().slice(11, 16);
}

export const STATE_LABEL: Record<HistoryState, string> = {
  running: "Running",
  fault: "Fault",
  maintenance: "Maintenance",
  idle: "Idle",
  unknown: "No data",
};
