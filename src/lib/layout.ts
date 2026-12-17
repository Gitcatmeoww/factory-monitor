// Arranges zones and machines for the floor layout: configured line order first, anything the
// config doesn't know about appended, so new zones or machines always show up.

import type { FloorLayoutConfig } from "../config/floorLayout";
import type { Machine } from "../types";
import type { ZoneSummary } from "./model";

export interface LayoutZone {
  zone: ZoneSummary;
  machines: Machine[];
  placed: "config" | "auto";
}

export const UNASSIGNED_ZONE_ID = "__unassigned__";

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/** Configured ids first (in that order, skipping absent ones), then the rest by name. */
function orderBy<T extends { id: string; name: string }>(items: T[], configured: string[] = []): T[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const first = configured.flatMap((id) => byId.get(id) ?? []);
  const placed = new Set(first.map((i) => i.id));
  const rest = items.filter((i) => !placed.has(i.id)).sort(byName);
  return [...first, ...rest];
}

function unassignedSummary(machines: Machine[]): ZoneSummary {
  const running = machines.filter((m) => m.status === "running").length;
  return {
    id: UNASSIGNED_ZONE_ID,
    name: "Unassigned machines",
    health: machines.some((m) => m.status === "error") ? "faulted" : "healthy",
    machineCount: machines.length,
    reportedMachineCount: 0,
    running,
    stopped: machines.length - running,
    openCritical: 0,
    openWarning: 0,
    openInfo: 0,
  };
}

export function layoutFloor(
  zones: ZoneSummary[],
  machines: Machine[],
  config: FloorLayoutConfig,
): LayoutZone[] {
  const zoneIds = new Set(zones.map((z) => z.id));
  const configured = new Set(config.lineOrder);
  const machinesIn = (zoneId: string) => machines.filter((m) => m.zoneId === zoneId);

  const result: LayoutZone[] = orderBy(zones, config.lineOrder).map((zone) => ({
    zone,
    machines: orderBy(machinesIn(zone.id), config.machineOrder[zone.id]),
    placed: configured.has(zone.id) ? "config" : "auto",
  }));

  const orphans = machines.filter((m) => !zoneIds.has(m.zoneId));
  if (orphans.length > 0) {
    result.push({ zone: unassignedSummary(orphans), machines: orderBy(orphans), placed: "auto" });
  }
  return result;
}

/** Short zone code shown on both the floor plan and the list filters ("01", "02", …), in line order. */
export function zoneCode(index: number): string {
  return String(index + 1).padStart(2, "0");
}
