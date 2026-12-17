import { describe, it, expect } from "vitest";
import type { Machine, Zone } from "../types";
import type { Problem } from "./model";
import machinesData from "../mocks/data/machines.json";
import zonesData from "../mocks/data/zones.json";
import alertsData from "../mocks/data/alerts.json";
import { buildLookup, normalizeAlert } from "./alerts";
import { summarizeZones, zonesWithCountMismatch } from "./zones";

const machines = machinesData as Machine[];
const zones = zonesData as Zone[];
const NOW = Date.parse("2025-09-14T10:30:00Z");
const problems = alertsData.map(
  (a) => normalizeAlert(a, buildLookup(machines, zones), "api", NOW)!,
);

function machine(id: string, zoneId: string, status: Machine["status"]): Machine {
  return {
    id,
    name: id,
    type: "conveyor",
    zoneId,
    status,
    telemetry: { temperature: 30, vibration: 1, throughput: 100, powerDraw: 5 },
    lastUpdated: "2025-09-14T10:30:00Z",
  };
}

function zone(id: string, name = id, machineCount = 1): Zone {
  return { id, name, machineCount, health: "healthy" };
}

function problem(zoneId: string, severity: Problem["severity"], acknowledged = false): Problem {
  return {
    id: `${zoneId}-${severity}-${Math.random()}`,
    machineId: "m",
    machineName: "m",
    zoneId,
    zoneName: zoneId,
    severity,
    message: "x",
    timestamp: "",
    time: null,
    acknowledged,
    source: "api",
    issues: [],
    raw: null,
  };
}

describe("summarizeZones with the starter data", () => {
  const summaries = summarizeZones(zones, machines, problems);
  const get = (id: string) => summaries.find((s) => s.id === id)!;

  it("counts painting machines from machines.json (3), keeping the reported 4", () => {
    expect(get("painting")).toMatchObject({
      machineCount: 3,
      reportedMachineCount: 4,
      running: 2,
      stopped: 1,
      health: "healthy",
    });
  });

  it("derives health instead of trusting zones.json", () => {
    expect(get("welding").health).toBe("faulted"); // zones.json says degraded; welder-02 is in error
    expect(get("packaging").health).toBe("faulted");
    expect(get("assembly").health).toBe("healthy");
  });

  it("counts only open problems, attributed by the normalized zone", () => {
    // alt-006 claimed Welding Bay but belongs to assembly.
    expect(get("assembly")).toMatchObject({ openCritical: 0, openWarning: 0, openInfo: 1 });
    expect(get("welding")).toMatchObject({ openCritical: 1, openWarning: 2, openInfo: 0 });
    // alt-005 is acknowledged, so packaging has no open info.
    expect(get("packaging")).toMatchObject({ openCritical: 1, openWarning: 0, openInfo: 0 });
  });

  it("sorts worst first", () => {
    expect(summaries.map((s) => s.id)).toEqual(["welding", "packaging", "assembly", "painting"]);
  });

  it("flags only painting for a count mismatch", () => {
    expect(zonesWithCountMismatch(summaries).map((s) => s.id)).toEqual(["painting"]);
  });
});

describe("summarizeZones health rules", () => {
  const healthOf = (ms: Machine[], ps: Problem[] = []) =>
    summarizeZones([zone("z")], ms, ps)[0].health;

  it("faulted when any machine is in error", () => {
    expect(healthOf([machine("a", "z", "running"), machine("b", "z", "error")])).toBe("faulted");
  });

  it("faulted when there is an open critical, even with all machines running", () => {
    expect(healthOf([machine("a", "z", "running")], [problem("z", "critical")])).toBe("faulted");
  });

  it("degraded when a machine is in maintenance", () => {
    expect(healthOf([machine("a", "z", "maintenance")])).toBe("degraded");
  });

  it("degraded when there is an open warning", () => {
    expect(healthOf([machine("a", "z", "running")], [problem("z", "warning")])).toBe("degraded");
  });

  it("acknowledged problems do not affect health", () => {
    expect(
      healthOf(
        [machine("a", "z", "running")],
        [problem("z", "critical", true), problem("z", "warning", true)],
      ),
    ).toBe("healthy");
  });

  it("idle machines and open info do not degrade health", () => {
    expect(healthOf([machine("a", "z", "idle")], [problem("z", "info")])).toBe("healthy");
  });

  it("counts idle, error and maintenance as stopped", () => {
    const [s] = summarizeZones(
      [zone("z")],
      [
        machine("a", "z", "running"),
        machine("b", "z", "idle"),
        machine("c", "z", "error"),
        machine("d", "z", "maintenance"),
      ],
      [],
    );
    expect(s).toMatchObject({ machineCount: 4, running: 1, stopped: 3 });
  });
});

describe("summarizeZones edge cases", () => {
  it("returns [] for no zones", () => {
    expect(summarizeZones([], machines, problems)).toEqual([]);
  });

  it("a zone with no machines is healthy with zero counts and a count mismatch", () => {
    const summaries = summarizeZones([zone("empty", "Empty", 2)], [], []);
    expect(summaries[0]).toEqual({
      id: "empty",
      name: "Empty",
      health: "healthy",
      machineCount: 0,
      reportedMachineCount: 2,
      running: 0,
      stopped: 0,
      openCritical: 0,
      openWarning: 0,
      openInfo: 0,
    });
    expect(zonesWithCountMismatch(summaries)).toHaveLength(1);
  });

  it("ignores machines and problems in zones that are not listed", () => {
    const [s] = summarizeZones(
      [zone("z")],
      [machine("a", "z", "running"), machine("b", "other", "error")],
      [problem("other", "critical")],
    );
    expect(s).toMatchObject({ machineCount: 1, health: "healthy", openCritical: 0 });
  });

  it("breaks ties by open criticals, then open warnings, then name", () => {
    const zs = [zone("a", "Alpha"), zone("b", "Bravo"), zone("c", "Charlie"), zone("d", "Delta")];
    const ms = zs.map((z) => machine(`m-${z.id}`, z.id, "error"));
    const ps = [
      problem("d", "critical"),
      problem("d", "critical"),
      problem("c", "critical"),
      problem("b", "critical"),
      problem("b", "warning"),
    ];
    expect(summarizeZones(zs, ms, ps).map((s) => s.id)).toEqual(["d", "b", "c", "a"]);
  });

  it("zonesWithCountMismatch returns [] when counts agree or input is empty", () => {
    expect(zonesWithCountMismatch([])).toEqual([]);
    expect(zonesWithCountMismatch(summarizeZones([zone("z")], [machine("a", "z", "idle")], []))).toEqual(
      [],
    );
  });
});
