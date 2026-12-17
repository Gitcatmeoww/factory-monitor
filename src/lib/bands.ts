// Faulty machines in three urgency bands (N3, N4). A machine is faulty when it is stopped in
// error or has a critical/warning alert. Info-only and planned maintenance are not faulty: they
// show on the floor layout only. Acknowledged is not fixed: those machines stay in "handled".

import type { Machine } from "../types";
import { SEVERITY_RANK, sortProblems } from "./alerts";
import type { Problem, Severity } from "./model";

export type Band = "now" | "warnings" | "handled";

export interface FaultyMachine {
  machine: Machine;
  band: Band;
  open: Problem[]; // unacknowledged critical+warning problems, sorted (sortProblems)
  acknowledged: Problem[]; // acknowledged critical+warning problems, sorted
  info: Problem[]; // all info problems (not used for banding; shown in detail only)
  worst: Severity | null; // worst among open, else among acknowledged, else null (stopped, no alert)
  stopped: boolean; // machine.status === "error"
  headline: string; // newest open message, else newest acknowledged, else NO_ALERT_HEADLINE
  headlineProblem: Problem | null; // the problem the headline comes from, for its time
  latestTime: number | null; // newest valid time among open, else among acknowledged
}

export interface Bands {
  now: FaultyMachine[];
  warnings: FaultyMachine[];
  handled: FaultyMachine[];
}

export const NO_ALERT_HEADLINE = "Stopped — no alert raised";

function worstOf(problems: Problem[]): Severity | null {
  let worst: Severity | null = null;
  for (const p of problems) {
    if (worst === null || SEVERITY_RANK[p.severity] < SEVERITY_RANK[worst]) worst = p.severity;
  }
  return worst;
}

/** Newest by valid time; falls back to the top-ranked problem when no time is valid. */
function newestOf(problems: Problem[]): Problem | null {
  let newest: Problem | null = null;
  for (const p of problems) {
    if (p.time !== null && (newest === null || p.time > (newest.time as number))) newest = p;
  }
  return newest ?? problems[0] ?? null;
}

function bandOf(open: Problem[], acknowledged: Problem[], stopped: boolean): Band | null {
  if (open.length > 0) return open.some((p) => p.severity === "critical") || stopped ? "now" : "warnings";
  if (acknowledged.length > 0) return "handled";
  if (stopped) return "now"; // stopped with no alert: someone must look
  return null;
}

function toFaulty(machine: Machine, problems: Problem[]): FaultyMachine | null {
  const sorted = sortProblems(problems);
  const actionable = sorted.filter((p) => p.severity !== "info");
  const open = actionable.filter((p) => !p.acknowledged);
  const acknowledged = actionable.filter((p) => p.acknowledged);
  const stopped = machine.status === "error";
  const band = bandOf(open, acknowledged, stopped);
  if (band === null) return null;
  const basis = open.length > 0 ? open : acknowledged;
  const headlineProblem = newestOf(basis);
  return {
    machine,
    band,
    open,
    acknowledged,
    info: sorted.filter((p) => p.severity === "info"),
    worst: worstOf(basis),
    stopped,
    headline: headlineProblem?.message ?? NO_ALERT_HEADLINE,
    headlineProblem,
    latestTime: headlineProblem?.time ?? null,
  };
}

function compareTimeDesc(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

function compareName(a: FaultyMachine, b: FaultyMachine): number {
  return a.machine.name.localeCompare(b.machine.name) || a.machine.id.localeCompare(b.machine.id);
}

/** critical (0) < stopped with no alert (0.5) < warning (1). */
function urgencyRank(f: FaultyMachine): number {
  return f.worst === null ? 0.5 : SEVERITY_RANK[f.worst];
}

function compareNow(a: FaultyMachine, b: FaultyMachine): number {
  return (
    urgencyRank(a) - urgencyRank(b) ||
    Number(b.stopped) - Number(a.stopped) ||
    b.open.length - a.open.length ||
    compareTimeDesc(a.latestTime, b.latestTime) ||
    compareName(a, b)
  );
}

function compareWarnings(a: FaultyMachine, b: FaultyMachine): number {
  return b.open.length - a.open.length || compareTimeDesc(a.latestTime, b.latestTime) || compareName(a, b);
}

function compareHandled(a: FaultyMachine, b: FaultyMachine): number {
  return Number(b.stopped) - Number(a.stopped) || compareName(a, b);
}

/** One entry per faulty machine. Problems for machines not in `machines` are ignored here. */
export function bandMachines(machines: Machine[], problems: Problem[]): Bands {
  const byMachine = new Map<string, Problem[]>();
  for (const p of problems) {
    const list = byMachine.get(p.machineId);
    if (list) list.push(p);
    else byMachine.set(p.machineId, [p]);
  }
  const bands: Bands = { now: [], warnings: [], handled: [] };
  const seen = new Set<string>();
  for (const machine of machines) {
    if (seen.has(machine.id)) continue; // duplicate machine entries: first wins
    seen.add(machine.id);
    const faulty = toFaulty(machine, byMachine.get(machine.id) ?? []);
    if (faulty) bands[faulty.band].push(faulty);
  }
  bands.now.sort(compareNow);
  bands.warnings.sort(compareWarnings);
  bands.handled.sort(compareHandled);
  return bands;
}

/** zoneId -> machines needing attention (now + warnings; handled not counted). */
export function countByZone(b: Bands): Map<string, number> {
  const counts = new Map<string, number>();
  for (const f of [...b.now, ...b.warnings]) {
    counts.set(f.machine.zoneId, (counts.get(f.machine.zoneId) ?? 0) + 1);
  }
  return counts;
}
