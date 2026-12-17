import { describe, it, expect } from "vitest";
import type { Machine, Zone } from "../types";
import type { Problem } from "./model";
import machinesData from "../mocks/data/machines.json";
import zonesData from "../mocks/data/zones.json";
import alertsData from "../mocks/data/alerts.json";
import alerts50 from "../mocks/data/scenarios/alerts-50.json";
import {
  buildLookup,
  countBySeverity,
  mergeProblems,
  normalizeAlert,
  summaryText,
  sortProblems,
} from "./alerts";

const machines = machinesData as Machine[];
const zones = zonesData as Zone[];
const lookup = buildLookup(machines, zones);
const NOW = Date.parse("2025-09-14T10:30:00Z");

const byId = (id: string) => alertsData.find((a) => a.id === id)!;
const normalize = (raw: unknown, source: "api" | "live" = "api") =>
  normalizeAlert(raw, lookup, source, NOW);

const goodRaw = {
  id: "a-1",
  machineId: "welder-01",
  machineName: "Arc Welder #1",
  zoneId: "welding",
  zoneName: "Welding Bay",
  severity: "warning",
  message: "Vibration high",
  timestamp: "2025-09-14T10:15:00Z",
  acknowledged: false,
};

let seq = 0;
function problem(overrides: Partial<Problem> = {}): Problem {
  seq += 1;
  return {
    id: `p-${String(seq).padStart(3, "0")}`,
    machineId: "welder-01",
    machineName: "Arc Welder #1",
    zoneId: "welding",
    zoneName: "Welding Bay",
    severity: "info",
    message: "m",
    timestamp: "2025-09-14T10:00:00Z",
    time: Date.parse("2025-09-14T10:00:00Z"),
    acknowledged: false,
    source: "api",
    issues: [],
    raw: null,
    ...overrides,
  };
}

describe("buildLookup", () => {
  it("indexes machines and zones by id", () => {
    expect(lookup.machines.get("press-01")?.name).toBe("Box Press #1");
    expect(lookup.zones.get("painting")?.name).toBe("Painting & Coating");
    expect(lookup.machines.size).toBe(machines.length);
  });

  it("handles empty inputs", () => {
    const empty = buildLookup([], []);
    expect(empty.machines.size).toBe(0);
    expect(empty.zones.size).toBe(0);
  });
});

describe("normalizeAlert", () => {
  it("normalizes a clean alert with no issues", () => {
    expect(normalize(goodRaw)).toEqual({
      id: "a-1",
      machineId: "welder-01",
      machineName: "Arc Welder #1",
      zoneId: "welding",
      zoneName: "Welding Bay",
      severity: "warning",
      message: "Vibration high",
      timestamp: "2025-09-14T10:15:00Z",
      time: Date.parse("2025-09-14T10:15:00Z"),
      acknowledged: false,
      source: "api",
      issues: [],
      raw: goodRaw,
    });
  });

  it("alt-004: machine_name instead of machineName -> name from lookup, flagged", () => {
    const p = normalize(byId("alt-004"))!;
    expect(p.machineName).toBe("Spot Welder #2");
    expect(p.issues).toEqual(["missing_machine_name"]);
  });

  it("alt-005: 1969 timestamp -> time null, invalid_time, keeps raw timestamp and ack", () => {
    const p = normalize(byId("alt-005"))!;
    expect(p.time).toBeNull();
    expect(p.timestamp).toBe("1969-12-31T23:59:59Z");
    expect(p.issues).toEqual(["invalid_time"]);
    expect(p.acknowledged).toBe(true);
  });

  it("alt-006: zoneName 'Welding Bay' for an assembly machine -> real zone name, zone_mismatch", () => {
    const p = normalize(byId("alt-006"))!;
    expect(p.zoneId).toBe("assembly");
    expect(p.zoneName).toBe("Assembly Line");
    expect(p.issues).toEqual(["zone_mismatch"]);
  });

  it("normalizes all starter alerts without dropping any", () => {
    const problems = alertsData.map((a) => normalize(a));
    expect(problems.every((p) => p !== null)).toBe(true);
    const clean = problems.filter((p) => p!.issues.length === 0).map((p) => p!.id);
    expect(clean).toEqual(["alt-001", "alt-002", "alt-003"]);
  });

  it("live alert with zoneName = zone id is not a mismatch and gets the real name", () => {
    const p = normalize({ ...goodRaw, zoneName: "welding" }, "live")!;
    expect(p.zoneName).toBe("Welding Bay");
    expect(p.issues).toEqual([]);
    expect(p.source).toBe("live");
  });

  it("api alert with zoneName = zone id is a mismatch (the quirk is only expected live)", () => {
    expect(normalize({ ...goodRaw, zoneName: "welding" }, "api")!.issues).toEqual(["zone_mismatch"]);
  });

  it("live alert whose zoneName is a different zone's id is still a mismatch", () => {
    expect(normalize({ ...goodRaw, zoneName: "painting" }, "live")!.issues).toEqual([
      "zone_mismatch",
    ]);
  });

  it("raw zoneId differing from the machine's zone -> machine's zone wins, flagged", () => {
    const p = normalize({ ...goodRaw, zoneId: "painting", zoneName: "Painting & Coating" })!;
    expect(p.zoneId).toBe("welding");
    expect(p.zoneName).toBe("Welding Bay");
    expect(p.issues).toEqual(["zone_mismatch"]);
  });

  it("missing zone fields on a known machine are filled without a mismatch", () => {
    const { zoneId: _z, zoneName: _n, ...raw } = goodRaw;
    const p = normalize(raw)!;
    expect(p.zoneId).toBe("welding");
    expect(p.zoneName).toBe("Welding Bay");
    expect(p.issues).toEqual([]);
  });

  it("unknown machine -> payload name and zone kept, unknown_machine flagged", () => {
    const p = normalize({ ...goodRaw, machineId: "ghost-9", machineName: "Ghost" })!;
    expect(p.machineName).toBe("Ghost");
    expect(p.zoneId).toBe("welding");
    expect(p.zoneName).toBe("Welding Bay");
    expect(p.issues).toEqual(["unknown_machine"]);
  });

  it("unknown machine with machine_name only -> uses machine_name, both flags", () => {
    const { machineName: _m, ...raw } = goodRaw;
    const p = normalize({ ...raw, machineId: "ghost-9", machine_name: "Old Name" })!;
    expect(p.machineName).toBe("Old Name");
    expect(p.issues).toEqual(["missing_machine_name", "unknown_machine"]);
  });

  it("unknown machine with no name at all -> 'Unknown machine'", () => {
    const p = normalize({ ...goodRaw, machineId: "ghost-9", machineName: "" })!;
    expect(p.machineName).toBe("Unknown machine");
    expect(p.issues).toContain("missing_machine_name");
  });

  it("unknown machine and unknown zone -> falls back to raw zoneName, then zone id", () => {
    const base = { ...goodRaw, machineId: "ghost-9", zoneId: "roof" };
    expect(normalize({ ...base, zoneName: "Roof" })!.zoneName).toBe("Roof");
    const { zoneName: _n, ...noName } = base;
    expect(normalize(noName)!.zoneName).toBe("roof");
  });

  it("unknown machine with no zone at all -> empty zone id, no throw", () => {
    const { zoneId: _z, zoneName: _n, ...raw } = goodRaw;
    const p = normalize({ ...raw, machineId: "ghost-9" })!;
    expect(p.zoneId).toBe("");
    expect(p.zoneName).toBe("");
  });

  it.each([
    ["unparseable", "not a date"],
    ["missing", undefined],
    ["before 2000", "1999-12-31T23:59:59Z"],
    ["more than 5 min in the future", "2025-09-14T10:35:01Z"],
  ])("invalid_time when timestamp is %s", (_label, timestamp) => {
    const p = normalize({ ...goodRaw, timestamp })!;
    expect(p.time).toBeNull();
    expect(p.issues).toEqual(["invalid_time"]);
  });

  it("accepts a timestamp up to 5 min in the future (clock skew) and exactly 2000-01-01", () => {
    expect(normalize({ ...goodRaw, timestamp: "2025-09-14T10:35:00Z" })!.time).not.toBeNull();
    expect(normalize({ ...goodRaw, timestamp: "2000-01-01T00:00:00Z" })!.time).toBe(
      Date.UTC(2000, 0, 1),
    );
  });

  it("defaults missing or empty message to 'No description'", () => {
    const { message: _m, ...raw } = goodRaw;
    expect(normalize(raw)!.message).toBe("No description");
    expect(normalize({ ...goodRaw, message: "  " })!.message).toBe("No description");
  });

  it("acknowledged is true only for literal true", () => {
    expect(normalize({ ...goodRaw, acknowledged: true })!.acknowledged).toBe(true);
    expect(normalize({ ...goodRaw, acknowledged: "true" })!.acknowledged).toBe(false);
    expect(normalize({ ...goodRaw, acknowledged: undefined })!.acknowledged).toBe(false);
  });

  it.each([
    ["null", null],
    ["a string", "alert"],
    ["a number", 42],
    ["missing id", { ...goodRaw, id: undefined }],
    ["empty id", { ...goodRaw, id: "" }],
    ["numeric id", { ...goodRaw, id: 7 }],
    ["missing machineId", { ...goodRaw, machineId: undefined }],
    ["missing severity", { ...goodRaw, severity: undefined }],
    ["unknown severity", { ...goodRaw, severity: "fatal" }],
    ["uppercase severity", { ...goodRaw, severity: "CRITICAL" }],
  ])("returns null (no throw) for %s", (_label, raw) => {
    expect(normalize(raw)).toBeNull();
  });

  it("defaults now to Date.now()", () => {
    const fresh = new Date().toISOString();
    expect(normalizeAlert({ ...goodRaw, timestamp: fresh }, lookup, "live")!.time).toBe(
      Date.parse(fresh),
    );
  });
});

describe("sortProblems", () => {
  it("orders unacknowledged first, then severity, then newest, null time last, then id", () => {
    const t = (iso: string) => Date.parse(iso);
    const list = [
      problem({ id: "ack-crit", severity: "critical", acknowledged: true }),
      problem({ id: "info-new", severity: "info", time: t("2025-09-14T10:29:00Z") }),
      problem({ id: "crit-null", severity: "critical", time: null }),
      problem({ id: "crit-old", severity: "critical", time: t("2025-09-14T09:00:00Z") }),
      problem({ id: "crit-new", severity: "critical", time: t("2025-09-14T10:00:00Z") }),
      problem({ id: "warn-b", severity: "warning", time: t("2025-09-14T10:00:00Z") }),
      problem({ id: "warn-a", severity: "warning", time: t("2025-09-14T10:00:00Z") }),
    ];
    expect(sortProblems(list).map((p) => p.id)).toEqual([
      "crit-new",
      "crit-old",
      "crit-null",
      "warn-a",
      "warn-b",
      "info-new",
      "ack-crit",
    ]);
  });

  it("returns a new array and does not mutate the input", () => {
    const list = [problem({ severity: "info" }), problem({ severity: "critical" })];
    const ids = list.map((p) => p.id);
    const sorted = sortProblems(list);
    expect(sorted).not.toBe(list);
    expect(list.map((p) => p.id)).toEqual(ids);
  });

  it("handles empty input", () => {
    expect(sortProblems([])).toEqual([]);
  });

  it("sorts the 50-alert scenario consistently", () => {
    const problems = alerts50.map((a) => normalize(a)).filter((p): p is Problem => p !== null);
    expect(problems.length).toBeGreaterThanOrEqual(50);
    const sorted = sortProblems(problems);
    expect(sorted).toHaveLength(problems.length);
    const rank = { critical: 0, warning: 1, info: 2 };
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1];
      const b = sorted[i];
      if (a.acknowledged !== b.acknowledged) {
        expect(a.acknowledged).toBe(false);
        continue;
      }
      expect(rank[a.severity]).toBeLessThanOrEqual(rank[b.severity]);
      if (a.severity === b.severity && a.time !== null && b.time !== null) {
        expect(a.time).toBeGreaterThanOrEqual(b.time);
      }
      if (a.severity === b.severity && a.time === null) expect(b.time).toBeNull();
    }
    // Deterministic regardless of input order.
    expect(sortProblems([...problems].reverse()).map((p) => p.id)).toEqual(sorted.map((p) => p.id));
  });
});

describe("mergeProblems", () => {
  it("adds new problems and replaces same-id ones with the incoming version", () => {
    const a = problem({ id: "a", message: "old" });
    const b = problem({ id: "b" });
    const merged = mergeProblems([a, b], [{ ...a, message: "new" }, problem({ id: "c" })]);
    expect(merged.map((p) => p.id).sort()).toEqual(["a", "b", "c"]);
    expect(merged.find((p) => p.id === "a")!.message).toBe("new");
  });

  it("keeps an acknowledgement when the incoming copy says unacknowledged (refetch / live echo)", () => {
    const acked = problem({ id: "a", acknowledged: true });
    const merged = mergeProblems([acked], [{ ...acked, acknowledged: false, message: "updated" }]);
    expect(merged[0].acknowledged).toBe(true);
    expect(merged[0].message).toBe("updated");
  });

  it("takes an incoming acknowledgement", () => {
    const open = problem({ id: "a" });
    expect(mergeProblems([open], [{ ...open, acknowledged: true }])[0].acknowledged).toBe(true);
  });

  it("does not mutate its inputs", () => {
    const acked = problem({ id: "a", acknowledged: true });
    const incoming = { ...acked, acknowledged: false };
    mergeProblems([acked], [incoming]);
    expect(incoming.acknowledged).toBe(false);
  });

  it("returns the result sorted", () => {
    const merged = mergeProblems(
      [problem({ id: "i", severity: "info" })],
      [problem({ id: "c", severity: "critical" })],
    );
    expect(merged.map((p) => p.id)).toEqual(["c", "i"]);
  });

  it("handles empty inputs", () => {
    expect(mergeProblems([], [])).toEqual([]);
    const p = problem();
    expect(mergeProblems([p], [])).toEqual([p]);
    expect(mergeProblems([], [p])).toEqual([p]);
  });

  it("caps at 200 by default", () => {
    const many = Array.from({ length: 250 }, () => problem());
    expect(mergeProblems([], many)).toHaveLength(200);
  });

  it("drops acknowledged and info problems before open criticals when over the cap", () => {
    const criticals = Array.from({ length: 3 }, () => problem({ severity: "critical" }));
    const acked = Array.from({ length: 5 }, () =>
      problem({ severity: "critical", acknowledged: true }),
    );
    const infos = Array.from({ length: 5 }, () => problem({ severity: "info" }));
    const merged = mergeProblems([...acked, ...infos], criticals, 5);
    expect(merged).toHaveLength(5);
    expect(merged.slice(0, 3).map((p) => p.id)).toEqual(criticals.map((p) => p.id));
    expect(merged.every((p) => !p.acknowledged)).toBe(true);
    expect(merged.slice(3).every((p) => p.severity === "info")).toBe(true);
  });

  it("treats a non-positive cap as empty", () => {
    expect(mergeProblems([problem()], [], 0)).toEqual([]);
    expect(mergeProblems([problem()], [], -1)).toEqual([]);
  });
});

describe("countBySeverity", () => {
  const list = [
    problem({ severity: "critical" }),
    problem({ severity: "critical", acknowledged: true }),
    problem({ severity: "warning" }),
    problem({ severity: "info", acknowledged: true }),
  ];

  it("counts all problems", () => {
    expect(countBySeverity(list, { openOnly: false })).toEqual({ critical: 2, warning: 1, info: 1 });
  });

  it("counts only unacknowledged problems when openOnly", () => {
    expect(countBySeverity(list, { openOnly: true })).toEqual({ critical: 1, warning: 1, info: 0 });
  });

  it("returns zeros for empty input", () => {
    expect(countBySeverity([], { openOnly: true })).toEqual({ critical: 0, warning: 0, info: 0 });
  });

  it("counts the starter alerts", () => {
    const problems = alertsData.map((a) => normalize(a)!);
    expect(countBySeverity(problems, { openOnly: true })).toEqual({
      critical: 2,
      warning: 2,
      info: 1,
    });
  });
});

describe("summaryText", () => {
  it("lists non-zero counts, worst first", () => {
    expect(summaryText({ critical: 1, warning: 2, info: 0 })).toBe("1 critical · 2 warning");
  });
  it("is empty when there is nothing open", () => {
    expect(summaryText({ critical: 0, warning: 0, info: 0 })).toBe("");
  });
});
