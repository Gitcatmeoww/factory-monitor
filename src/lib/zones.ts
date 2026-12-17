// Zone state derived from machines and open problems; zones.json health and counts are not trusted.

import type { Machine, Zone } from "../types";
import type { Health, Problem, ZoneSummary } from "./model";

const HEALTH_RANK: Record<Health, number> = { faulted: 0, degraded: 1, healthy: 2 };

function summarize(zone: Zone, machines: Machine[], problems: Problem[]): ZoneSummary {
  const open = problems.filter((p) => !p.acknowledged);
  const openCritical = open.filter((p) => p.severity === "critical").length;
  const openWarning = open.filter((p) => p.severity === "warning").length;
  const openInfo = open.filter((p) => p.severity === "info").length;
  const running = machines.filter((m) => m.status === "running").length;
  const anyError = machines.some((m) => m.status === "error");
  const anyMaintenance = machines.some((m) => m.status === "maintenance");

  const health: Health =
    anyError || openCritical > 0
      ? "faulted"
      : anyMaintenance || openWarning > 0
        ? "degraded"
        : "healthy";

  return {
    id: zone.id,
    name: zone.name,
    health,
    machineCount: machines.length,
    reportedMachineCount: zone.machineCount,
    running,
    stopped: machines.length - running,
    openCritical,
    openWarning,
    openInfo,
  };
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

/** One summary per zone, worst first: faulted > degraded > healthy, then open criticals, warnings, name. */
export function summarizeZones(
  zones: Zone[],
  machines: Machine[],
  problems: Problem[],
): ZoneSummary[] {
  const machinesByZone = groupBy(machines, (m) => m.zoneId);
  const problemsByZone = groupBy(problems, (p) => p.zoneId);
  return zones
    .map((z) => summarize(z, machinesByZone.get(z.id) ?? [], problemsByZone.get(z.id) ?? []))
    .sort(
      (a, b) =>
        HEALTH_RANK[a.health] - HEALTH_RANK[b.health] ||
        b.openCritical - a.openCritical ||
        b.openWarning - a.openWarning ||
        a.name.localeCompare(b.name),
    );
}

export function zonesWithCountMismatch(summaries: ZoneSummary[]): ZoneSummary[] {
  return summaries.filter((s) => s.machineCount !== s.reportedMachineCount);
}
