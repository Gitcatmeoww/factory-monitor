// Turns raw alert payloads (REST or WebSocket) into trusted Problems, and keeps lists of them
// ordered and bounded. Nothing here throws on bad input: bad data is flagged in `issues`.

import type { Machine, Zone } from "../types";
import type { DataIssue, Lookup, Problem, Severity } from "./model";

const SEVERITIES: readonly Severity[] = ["critical", "warning", "info"];
export const SEVERITY_RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };
const EARLIEST_VALID_TIME = Date.UTC(2000, 0, 1);
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;

export function buildLookup(machines: Machine[], zones: Zone[]): Lookup {
  return {
    machines: new Map(machines.map((m) => [m.id, m])),
    zones: new Map(zones.map((z) => [z.id, z])),
  };
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function isSeverity(value: unknown): value is Severity {
  return typeof value === "string" && (SEVERITIES as readonly string[]).includes(value);
}

function parseTime(timestamp: string | undefined, now: number): number | null {
  if (timestamp === undefined) return null;
  const time = Date.parse(timestamp);
  if (Number.isNaN(time) || time < EARLIEST_VALID_TIME || time > now + MAX_FUTURE_SKEW_MS) {
    return null;
  }
  return time;
}

export function normalizeAlert(
  raw: unknown,
  lookup: Lookup,
  source: "api" | "live",
  now: number = Date.now(),
): Problem | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  const machineId = str(r.machineId);
  if (id === undefined || machineId === undefined || !isSeverity(r.severity)) return null;

  const issues: DataIssue[] = [];
  const rawMachineName = str(r.machineName);
  const rawZoneId = str(r.zoneId);
  const rawZoneName = str(r.zoneName);

  if (rawMachineName === undefined) issues.push("missing_machine_name");

  const machine = lookup.machines.get(machineId);
  if (!machine) issues.push("unknown_machine");

  const machineName =
    machine?.name ?? rawMachineName ?? str(r.machine_name) ?? "Unknown machine";

  const zoneId = machine?.zoneId ?? rawZoneId ?? "";
  const zone = lookup.zones.get(zoneId);

  if (machine) {
    const zoneIdDiffers = rawZoneId !== undefined && rawZoneId !== machine.zoneId;
    // The live feed sends the zone id as zoneName; that is a known quirk, not a mismatch.
    const liveIdAsName = source === "live" && rawZoneName === machine.zoneId;
    const zoneNameDiffers =
      zone !== undefined && rawZoneName !== undefined && rawZoneName !== zone.name && !liveIdAsName;
    if (zoneIdDiffers || zoneNameDiffers) issues.push("zone_mismatch");
  }

  const zoneName = zone?.name ?? rawZoneName ?? zoneId;

  const timestamp = typeof r.timestamp === "string" ? r.timestamp : "";
  const time = parseTime(str(r.timestamp), now);
  if (time === null) issues.push("invalid_time");

  return {
    id,
    machineId,
    machineName,
    zoneId,
    zoneName,
    severity: r.severity,
    message: str(r.message) ?? "No description",
    timestamp,
    time,
    acknowledged: r.acknowledged === true,
    source,
    issues,
    raw,
  };
}

function compareProblems(a: Problem, b: Problem): number {
  if (a.acknowledged !== b.acknowledged) return a.acknowledged ? 1 : -1;
  const bySeverity = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
  if (bySeverity !== 0) return bySeverity;
  if (a.time !== b.time) {
    if (a.time === null) return 1;
    if (b.time === null) return -1;
    return b.time - a.time;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Unacknowledged first, then critical > warning > info, newest first (unknown time last), then id. */
export function sortProblems(problems: Problem[]): Problem[] {
  return [...problems].sort(compareProblems);
}

/**
 * Merge by id: incoming wins, but an acknowledgement on either side is kept. The sorted result
 * is cut to `cap` from the end, so acknowledged and low-severity problems are dropped first.
 */
export function mergeProblems(current: Problem[], incoming: Problem[], cap = 200): Problem[] {
  const byId = new Map(current.map((p) => [p.id, p]));
  for (const next of incoming) {
    const prev = byId.get(next.id);
    byId.set(
      next.id,
      prev?.acknowledged && !next.acknowledged ? { ...next, acknowledged: true } : next,
    );
  }
  return sortProblems([...byId.values()]).slice(0, Math.max(0, cap));
}

export function countBySeverity(
  problems: Problem[],
  { openOnly }: { openOnly: boolean },
): Record<Severity, number> {
  const counts: Record<Severity, number> = { critical: 0, warning: 0, info: 0 };
  for (const p of problems) {
    if (openOnly && p.acknowledged) continue;
    counts[p.severity] += 1;
  }
  return counts;
}

/** "1 critical · 2 warning" (non-zero counts only, worst first). */
export function summaryText(counts: Record<Severity, number>): string {
  return SEVERITIES.filter((s) => counts[s] > 0)
    .map((s) => `${counts[s]} ${s}`)
    .join(" · ");
}
