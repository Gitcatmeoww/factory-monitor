// Contract for the UI's derived data. Every view reads these shapes, never the raw API or
// WebSocket payloads: raw alerts go through normalizeAlert, so names, zones and times are
// trustworthy (or explicitly flagged) wherever they are shown.

import type { Alert, Machine, MachineTelemetry, Zone } from "../types";

export type Severity = Alert["severity"];
export type Health = Zone["health"];

/** Something wrong with an alert's raw data, kept so the UI can say so instead of hiding it. */
export type DataIssue =
  | "missing_machine_name" // no machineName in the payload (e.g. machine_name used instead)
  | "unknown_machine" // machineId not in the machine list
  | "zone_mismatch" // alert's zoneId/zoneName disagrees with the machine's real zone
  | "invalid_time"; // unparseable, before 2000, or more than 5 minutes in the future

/** An alert after normalization: names and zone come from the lookup, issues are listed. */
export interface Problem {
  id: string;
  machineId: string;
  machineName: string; // from the machine lookup; falls back to the payload, then "Unknown machine"
  zoneId: string; // the machine's real zone when known
  zoneName: string; // from the zone lookup; falls back to the zone id
  severity: Severity;
  message: string;
  timestamp: string; // as received
  time: number | null; // epoch ms, null when invalid_time
  acknowledged: boolean;
  source: "api" | "live";
  issues: DataIssue[];
  raw: unknown; // the payload exactly as received, for the raw data view (experienced operators)
}

/** Lookups built from the machines and zones the API returns. */
export interface Lookup {
  machines: Map<string, Machine>;
  zones: Map<string, Zone>;
}

/** A zone's state derived from its machines and open problems (zones.json is not trusted). */
export interface ZoneSummary {
  id: string;
  name: string;
  health: Health; // faulted: any machine in error or an open critical; degraded: any open warning or a machine in maintenance; else healthy
  machineCount: number; // counted from machines
  reportedMachineCount: number; // what zones.json claims
  running: number;
  stopped: number; // error + idle + maintenance
  openCritical: number; // unacknowledged
  openWarning: number; // unacknowledged
  openInfo: number; // unacknowledged
}

export type TelemetryKey = keyof MachineTelemetry;

/** One telemetry value prepared for display against its normal range. */
export interface Reading {
  key: TelemetryKey;
  label: string; // "Temperature"
  value: number; // clamped to >= 0 and rounded to 1 decimal
  unit: string; // "°C"
  min: number; // normal range
  max: number;
  status: "normal" | "low" | "high";
}
