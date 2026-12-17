import { describe, expect, it } from "vitest";
import type { Machine, Zone } from "../types";
import type { Problem } from "./model";
import machinesData from "../mocks/data/machines.json";
import zonesData from "../mocks/data/zones.json";
import alertsData from "../mocks/data/alerts.json";
import alerts50 from "../mocks/data/scenarios/alerts-50.json";
import { buildLookup, normalizeAlert } from "./alerts";
import { bandMachines, countByZone, NO_ALERT_HEADLINE, type Bands } from "./bands";

const machines = machinesData as Machine[];
const lookup = buildLookup(machines, zonesData as Zone[]);
const NOW = Date.parse("2025-09-14T10:30:00Z");
const normalizeAll = (raws: unknown[]) =>
  raws.map((r) => normalizeAlert(r, lookup, "api", NOW)).filter((p): p is Problem => p !== null);

let seq = 0;
function problem(overrides: Partial<Problem> = {}): Problem {
  seq += 1;
  return {
    id: `p-${seq}`,
    machineId: "m-1",
    machineName: "Machine 1",
    zoneId: "z-1",
    zoneName: "Zone 1",
    severity: "warning",
    message: `Problem ${seq}`,
    timestamp: "2025-09-14T10:00:00Z",
    time: Date.parse("2025-09-14T10:00:00Z") + seq,
    acknowledged: false,
    source: "api",
    issues: [],
    raw: null,
    ...overrides,
  };
}

function machine(overrides: Partial<Machine> = {}): Machine {
  return {
    id: "m-1",
    name: "Machine 1",
    type: "press",
    zoneId: "z-1",
    status: "running",
    telemetry: { temperature: 50, vibration: 1, throughput: 10, powerDraw: 5 },
    lastUpdated: "2025-09-14T10:00:00Z",
    ...overrides,
  };
}

const ids = (b: Bands) => ({
  now: b.now.map((f) => f.machine.id),
  warnings: b.warnings.map((f) => f.machine.id),
  handled: b.handled.map((f) => f.machine.id),
});

describe("bandMachines with the mock data", () => {
  const bands = bandMachines(machines, normalizeAll(alertsData));

  it("puts stopped/critical machines in now, warning-only in warnings, excludes info-only", () => {
    expect(ids(bands)).toEqual({
      now: ["welder-02", "press-01"], // both critical + stopped; welder-02 has 2 open
      warnings: ["welder-01"],
      handled: [],
    });
  });

  it("excludes info-only (cnc-mill-01) and maintenance with acknowledged info (conveyor-04)", () => {
    const all = [...bands.now, ...bands.warnings, ...bands.handled].map((f) => f.machine.id);
    expect(all).not.toContain("cnc-mill-01");
    expect(all).not.toContain("conveyor-04");
  });

  it("derives worst, stopped, counts and headline", () => {
    const welder = bands.now[0];
    expect(welder.worst).toBe("critical");
    expect(welder.stopped).toBe(true);
    expect(welder.open).toHaveLength(2);
    expect(welder.headline).toMatch(/^Temperature sensor/); // newest open (10:28)
    expect(welder.latestTime).toBe(Date.parse("2025-09-14T10:28:00Z"));
  });

  it("keeps info problems for detail only", () => {
    const withInfo = bandMachines(machines, [
      ...normalizeAll(alertsData),
      problem({ machineId: "welder-01", severity: "info" }),
    ]);
    expect(withInfo.warnings[0].info).toHaveLength(1);
    expect(withInfo.warnings[0].open.every((p) => p.severity !== "info")).toBe(true);
  });

  it("50-alert scenario: every machine appears at most once", () => {
    const b = bandMachines(machines, normalizeAll(alerts50));
    const all = [...b.now, ...b.warnings, ...b.handled].map((f) => f.machine.id);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeLessThanOrEqual(machines.length);
    expect(b.now.length).toBeGreaterThan(0);
  });
});

describe("bandMachines rules", () => {
  it("stopped with no alert goes to now with null worst and a fallback headline", () => {
    const b = bandMachines([machine({ status: "error" })], []);
    expect(b.now).toHaveLength(1);
    expect(b.now[0].worst).toBeNull();
    expect(b.now[0].headline).toBe(NO_ALERT_HEADLINE);
    expect(b.now[0].latestTime).toBeNull();
  });

  it("open warning on a stopped machine goes to now", () => {
    const b = bandMachines([machine({ status: "error" })], [problem()]);
    expect(ids(b).now).toEqual(["m-1"]);
  });

  it("all acknowledged goes to handled with worst from acknowledged", () => {
    const b = bandMachines(
      [machine()],
      [problem({ severity: "critical", acknowledged: true }), problem({ acknowledged: true })],
    );
    expect(ids(b).handled).toEqual(["m-1"]);
    expect(b.handled[0].worst).toBe("critical");
  });

  it("acknowledging the last open critical moves the machine to handled", () => {
    const crit = problem({ severity: "critical" });
    const done = problem({ severity: "warning", acknowledged: true });
    expect(ids(bandMachines([machine()], [crit, done])).now).toEqual(["m-1"]);
    expect(ids(bandMachines([machine()], [{ ...crit, acknowledged: true }, done])).handled).toEqual(["m-1"]);
  });

  it("idle/maintenance machines without critical or warning are excluded", () => {
    const b = bandMachines(
      [machine({ id: "a", status: "idle" }), machine({ id: "b", status: "maintenance" })],
      [problem({ machineId: "b", severity: "info" })],
    );
    expect(ids(b)).toEqual({ now: [], warnings: [], handled: [] });
  });

  it("ignores problems for unknown machines", () => {
    const b = bandMachines([machine()], [problem({ machineId: "ghost", severity: "critical" })]);
    expect(ids(b)).toEqual({ now: [], warnings: [], handled: [] });
  });

  it("sorts now: critical, then stopped-no-alert, then by stopped, open count, time, name", () => {
    const ms = [
      machine({ id: "noalert", name: "A", status: "error" }),
      machine({ id: "crit-running", name: "B" }),
      machine({ id: "crit-stopped", name: "C", status: "error" }),
      machine({ id: "warn-stopped", name: "D", status: "error" }),
    ];
    const b = bandMachines(ms, [
      problem({ machineId: "crit-running", severity: "critical" }),
      problem({ machineId: "crit-stopped", severity: "critical" }),
      problem({ machineId: "warn-stopped" }),
    ]);
    expect(ids(b).now).toEqual(["crit-stopped", "crit-running", "noalert", "warn-stopped"]);
  });

  it("sorts warnings by open count, then newest, then name", () => {
    const ms = [machine({ id: "x", name: "X" }), machine({ id: "y", name: "Y" }), machine({ id: "z", name: "Z" })];
    const b = bandMachines(ms, [
      problem({ machineId: "x", time: 1 }),
      problem({ machineId: "y", time: 5 }),
      problem({ machineId: "z", time: 2 }),
      problem({ machineId: "z", time: 3 }),
    ]);
    expect(ids(b).warnings).toEqual(["z", "y", "x"]);
  });

  it("sorts handled stopped first, then by name", () => {
    const ms = [machine({ id: "a", name: "A" }), machine({ id: "b", name: "B", status: "error" })];
    const b = bandMachines(ms, [
      problem({ machineId: "a", acknowledged: true }),
      problem({ machineId: "b", acknowledged: true }),
    ]);
    expect(ids(b).handled).toEqual(["b", "a"]);
  });

  it("handles empty input", () => {
    expect(ids(bandMachines([], []))).toEqual({ now: [], warnings: [], handled: [] });
  });
});

describe("countByZone", () => {
  it("counts now + warnings per zone, not handled", () => {
    const b = bandMachines(machines, normalizeAll(alertsData));
    expect(Object.fromEntries(countByZone(b))).toEqual({ welding: 2, packaging: 1 });
  });

  it("excludes handled machines", () => {
    const b = bandMachines([machine()], [problem({ acknowledged: true })]);
    expect(countByZone(b).size).toBe(0);
  });

  it("is empty for no bands", () => {
    expect(countByZone({ now: [], warnings: [], handled: [] }).size).toBe(0);
  });
});
