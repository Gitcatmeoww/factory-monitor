import { describe, expect, it } from "vitest";
import type { Machine, Zone } from "../types";
import type { Problem } from "./model";
import machinesData from "../mocks/data/machines.json";
import zonesData from "../mocks/data/zones.json";
import alertsData from "../mocks/data/alerts.json";
import alerts50 from "../mocks/data/scenarios/alerts-50.json";
import { buildLookup, normalizeAlert } from "./alerts";
import { groupByMachine } from "./groups";

const lookup = buildLookup(machinesData as Machine[], zonesData as Zone[]);
const NOW = Date.parse("2025-09-14T10:30:00Z");
const normalizeAll = (raws: unknown[]) =>
  raws.map((r) => normalizeAlert(r, lookup, "api", NOW)).filter((p): p is Problem => p !== null);

let seq = 0;
function problem(overrides: Partial<Problem> = {}): Problem {
  seq += 1;
  return {
    id: `p-${seq}`,
    machineId: "m-1",
    machineName: "Press 1",
    zoneId: "z-1",
    zoneName: "Stamping",
    severity: "warning",
    message: "Something",
    timestamp: "2025-09-14T10:00:00Z",
    time: Date.parse("2025-09-14T10:00:00Z"),
    acknowledged: false,
    source: "api",
    issues: [],
    raw: null,
    ...overrides,
  };
}

describe("groupByMachine", () => {
  it("returns empty lists for no problems", () => {
    expect(groupByMachine([])).toEqual({ active: [], handled: [] });
  });

  it("groups one machine's critical and warning into one row, worst critical", () => {
    const crit = problem({ severity: "critical", time: 1 });
    const warn = problem({ severity: "warning", time: 2 });
    const { active, handled } = groupByMachine([warn, crit]);
    expect(handled).toEqual([]);
    expect(active).toHaveLength(1);
    const g = active[0];
    expect(g.worst).toBe("critical");
    expect(g.open.map((p) => p.id)).toEqual([crit.id, warn.id]);
    expect(g.openCounts).toEqual({ critical: 1, warning: 1, info: 0 });
    expect(g.latestTime).toBe(2);
  });

  it("worst ignores acknowledged problems while any are open", () => {
    const { active } = groupByMachine([
      problem({ severity: "critical", acknowledged: true }),
      problem({ severity: "info" }),
    ]);
    expect(active[0].worst).toBe("info");
    expect(active[0].acknowledged).toHaveLength(1);
    expect(active[0].openCounts).toEqual({ critical: 0, warning: 0, info: 1 });
  });

  it("puts a machine with everything acknowledged in handled, worst over all", () => {
    const { active, handled } = groupByMachine([
      problem({ machineId: "m-2", machineName: "Arm", severity: "critical", acknowledged: true, time: 5 }),
      problem({ machineId: "m-2", machineName: "Arm", severity: "info", acknowledged: true, time: 9 }),
      problem({ machineId: "m-1" }),
    ]);
    expect(active.map((g) => g.machineId)).toEqual(["m-1"]);
    expect(handled).toHaveLength(1);
    expect(handled[0].worst).toBe("critical");
    expect(handled[0].open).toEqual([]);
    expect(handled[0].latestTime).toBe(9);
  });

  it("sorts handled by machine name", () => {
    const { handled } = groupByMachine([
      problem({ machineId: "b", machineName: "Zeta", acknowledged: true }),
      problem({ machineId: "a", machineName: "Alpha", acknowledged: true }),
    ]);
    expect(handled.map((g) => g.machineName)).toEqual(["Alpha", "Zeta"]);
  });

  it("orders active by worst, then critical count, open count, newest, name", () => {
    const m = (id: string, name: string) => ({ machineId: id, machineName: name });
    const { active } = groupByMachine([
      // worst warning
      problem({ ...m("w", "W"), severity: "warning" }),
      // 1 critical
      problem({ ...m("c1", "C1"), severity: "critical", time: 100 }),
      // 2 criticals beats 1 critical + more warnings
      problem({ ...m("c2", "C2"), severity: "critical" }),
      problem({ ...m("c2", "C2"), severity: "critical" }),
      problem({ ...m("c1w", "C1W"), severity: "critical", time: 100 }),
      problem({ ...m("c1w", "C1W"), severity: "warning" }),
      problem({ ...m("c1w", "C1W"), severity: "warning" }),
      // same counts as c1, newer
      problem({ ...m("c1new", "C1New"), severity: "critical", time: 200 }),
      // same counts as c1, same time, name tie-break
      problem({ ...m("c1a", "A-C1"), severity: "critical", time: 100 }),
      // same counts as c1, unknown time goes last
      problem({ ...m("c1null", "B-Null"), severity: "critical", time: null }),
    ]);
    expect(active.map((g) => g.machineId)).toEqual([
      "c2",
      "c1w",
      "c1new",
      "c1a",
      "c1",
      "c1null",
      "w",
    ]);
  });

  it("groups the real alerts fixture by machine id", () => {
    const problems = normalizeAll(alertsData);
    const { active, handled } = groupByMachine(problems);
    const ids = [...active, ...handled].map((g) => g.machineId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(new Set(problems.map((p) => p.machineId)).size);
    const total = [...active, ...handled].reduce((n, g) => n + g.open.length + g.acknowledged.length, 0);
    expect(total).toBe(problems.length);
  });

  it("turns 50 alerts into at most 14 machine rows", () => {
    const problems = normalizeAll(alerts50);
    expect(problems.length).toBeGreaterThanOrEqual(50);
    const { active, handled } = groupByMachine(problems);
    expect(active.length + handled.length).toBeLessThanOrEqual(14);
  });
});
