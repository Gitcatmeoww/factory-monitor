// Group problems by machine (N3): 50+ alerts come from at most 14 machines, and operators fix
// machines, not alerts. One row per machine, ranked by its worst open problem.

import { countBySeverity, sortProblems } from "./alerts";
import type { Problem, Severity } from "./model";

export interface MachineGroup {
  machineId: string;
  machineName: string;
  zoneId: string;
  zoneName: string;
  worst: Severity; // worst severity among open problems, or among all if none open
  open: Problem[]; // unacknowledged, sorted with sortProblems
  acknowledged: Problem[]; // sorted
  openCounts: Record<Severity, number>;
  latestTime: number | null; // newest valid time among open (or all)
}

const SEVERITY_RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

function worstOf(problems: Problem[]): Severity {
  let worst: Severity = "info";
  for (const p of problems) if (SEVERITY_RANK[p.severity] < SEVERITY_RANK[worst]) worst = p.severity;
  return worst;
}

function latestOf(problems: Problem[]): number | null {
  let latest: number | null = null;
  for (const p of problems) if (p.time !== null && (latest === null || p.time > latest)) latest = p.time;
  return latest;
}

function toGroup(problems: Problem[]): MachineGroup {
  const sorted = sortProblems(problems);
  const open = sorted.filter((p) => !p.acknowledged);
  const acknowledged = sorted.filter((p) => p.acknowledged);
  const basis = open.length > 0 ? open : acknowledged;
  // Name and zone from the most relevant problem: all problems share the machine lookup.
  const first = sorted[0];
  return {
    machineId: first.machineId,
    machineName: first.machineName,
    zoneId: first.zoneId,
    zoneName: first.zoneName,
    worst: worstOf(basis),
    open,
    acknowledged,
    openCounts: countBySeverity(open, { openOnly: true }),
    latestTime: latestOf(basis),
  };
}

function compareActive(a: MachineGroup, b: MachineGroup): number {
  return (
    SEVERITY_RANK[a.worst] - SEVERITY_RANK[b.worst] ||
    b.openCounts.critical - a.openCounts.critical ||
    b.open.length - a.open.length ||
    compareTimeDesc(a.latestTime, b.latestTime) ||
    a.machineName.localeCompare(b.machineName) ||
    a.machineId.localeCompare(b.machineId)
  );
}

function compareTimeDesc(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

export function groupByMachine(problems: Problem[]): {
  active: MachineGroup[];
  handled: MachineGroup[];
} {
  const byMachine = new Map<string, Problem[]>();
  for (const p of problems) {
    const list = byMachine.get(p.machineId);
    if (list) list.push(p);
    else byMachine.set(p.machineId, [p]);
  }
  const groups = [...byMachine.values()].map(toGroup);
  const active = groups.filter((g) => g.open.length > 0).sort(compareActive);
  const handled = groups
    .filter((g) => g.open.length === 0)
    .sort((a, b) => a.machineName.localeCompare(b.machineName) || a.machineId.localeCompare(b.machineId));
  return { active, handled };
}
