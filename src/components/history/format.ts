import type { HistoryState } from "../../lib/history.types";

export const STATE_LABEL: Record<HistoryState, string> = {
  running: "Running",
  fault: "Fault",
  maintenance: "Maintenance",
  idle: "Idle",
  unknown: "No data",
};
