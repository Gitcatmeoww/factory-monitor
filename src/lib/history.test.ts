import { describe, it, expect } from "vitest";
import type { FactoryEvent, Machine } from "../types";
import type { Problem, Severity } from "./model";
import type { FloorLayoutConfig } from "../config/floorLayout";
import machinesData from "../mocks/data/machines.json";
import eventsData from "../mocks/data/events.json";
import { buildShiftHistory, classifyStop, eventsStaleSince, HOUR_MS, MAX_WINDOW_MS } from "./history";

const T = (hhmm: string) => Date.parse(`2025-09-14T${hhmm}:00Z`);
const iso = (hhmm: string) => `2025-09-14T${hhmm}:00Z`;

const machine = (id: string, zoneId: string, lastUpdated = "08:00"): Machine => ({
  id,
  name: `Name ${id}`,
  type: "conveyor",
  zoneId,
  status: "running",
  telemetry: { temperature: 0, vibration: 0, throughput: 0, powerDraw: 0 },
  lastUpdated: iso(lastUpdated),
});

let seq = 0;
const event = (
  machineId: string,
  type: FactoryEvent["type"],
  hhmm: string,
  message: string = type,
): FactoryEvent => ({
  id: `e-${seq++}`,
  machineId,
  machineName: machineId,
  type,
  message,
  timestamp: iso(hhmm),
});

const problem = (severity: Severity, time: number | null): Problem => ({
  id: `p-${seq++}`,
  machineId: "m1",
  machineName: "m1",
  zoneId: "z1",
  zoneName: "z1",
  severity,
  message: "",
  timestamp: time === null ? "bad" : new Date(time).toISOString(),
  time,
  acknowledged: false,
  source: "api",
  issues: [],
  raw: null,
});

const ORDER: FloorLayoutConfig = {
  lineOrder: ["z1", "z2"],
  machineOrder: { z1: ["m1", "m2"], z2: ["m3"] },
};

const build = (events: FactoryEvent[], machines: Machine[], problems: Problem[] = []) =>
  buildShiftHistory({ events, machines, problems, order: ORDER });

const states = (h: ReturnType<typeof build>, id: string) =>
  h.timelines
    .find((t) => t.machineId === id)!
    .segments.map((s) => [s.state, new Date(s.from).toISOString().slice(11, 16)]);

describe("classifyStop", () => {
  it.each([
    ["Machine taken offline for scheduled MAINTENANCE", "maintenance"],
    ["Machine entered idle state", "idle"],
    ["Machine Idle", "idle"],
    ["Machine stopped due to overheating fault", "fault"],
    ["", "fault"],
  ])("%s -> %s", (message, expected) => {
    expect(classifyStop(message)).toBe(expected);
  });
});

describe("buildShiftHistory: window", () => {
  it("floors from to the hour and takes to from the latest event or lastUpdated", () => {
    const h = build([event("m1", "machine_started", "08:20")], [machine("m1", "z1", "09:45")]);
    expect(h.window).toEqual({ from: T("08:00"), to: T("09:45") });
  });

  it("does not round to up when the latest event is after every lastUpdated", () => {
    const h = build(
      [event("m1", "machine_started", "08:20"), event("m1", "machine_stopped", "08:50")],
      [machine("m1", "z1", "08:30")],
    );
    expect(h.window.to).toBe(T("08:50"));
  });

  it("returns an empty history for empty input", () => {
    const h = buildShiftHistory({ events: [], machines: [], problems: [] });
    expect(h).toEqual({
      window: { from: 0, to: 0 },
      lastEventTime: null,
      timelines: [],
      availability: null,
      stops: 0,
      faultStops: 0,
      alertsPerHour: [],
      totalAlerts: 0,
      skippedAlerts: 0,
    });
  });

  it("with machines but no valid events, keeps machines with empty timelines and skips alerts", () => {
    const h = build([], [machine("m1", "z1")], [problem("info", T("08:00"))]);
    expect(h.window).toEqual({ from: 0, to: 0 });
    expect(h.timelines).toHaveLength(1);
    expect(h.timelines[0].segments).toEqual([]);
    expect(h.availability).toBeNull();
    expect(h.alertsPerHour).toEqual([]);
    expect(h.skippedAlerts).toBe(1);
  });
});

describe("buildShiftHistory: window cap (live clock far ahead of the event feed)", () => {
  // Regression: live telemetry stamped lastUpdated with today's date while the events were
  // months old, so the window spanned ~11,000 hours and the page hung drawing them.
  const DAY2 = (hhmm: string) => Date.parse(`2025-09-16T${hhmm}:00Z`); // 2 days after T(...)
  const liveMachine = (id: string, zoneId: string, at: number): Machine => ({
    ...machine(id, zoneId),
    lastUpdated: new Date(at).toISOString(),
  });

  it("covers at most MAX_WINDOW_MS (plus the hour floor), ending at the latest lastUpdated", () => {
    const h = build([event("m1", "machine_started", "08:15")], [liveMachine("m1", "z1", DAY2("10:30"))]);
    expect(h.window).toEqual({ from: DAY2("10:00") - MAX_WINDOW_MS, to: DAY2("10:30") });
    expect(h.window.to - h.window.from).toBeLessThanOrEqual(MAX_WINDOW_MS + HOUR_MS);
    expect(h.alertsPerHour).toHaveLength(25);
  });

  it("stays bounded for a timestamp decades ahead", () => {
    const h = build([event("m1", "machine_started", "08:15")], [liveMachine("m1", "z1", Date.UTC(2099, 0, 1))]);
    expect(h.alertsPerHour.length).toBeLessThanOrEqual(25);
  });

  it("does not cap a window shorter than MAX_WINDOW_MS", () => {
    const h = build([event("m1", "machine_started", "08:15")], [liveMachine("m1", "z1", T("08:15") + 20 * HOUR_MS)]);
    expect(h.window.from).toBe(T("08:00"));
  });

  it("lets pre-window events set the starting state without drawing or counting them", () => {
    const h = build(
      [
        event("m1", "machine_started", "08:15", "go"),
        event("m1", "machine_stopped", "08:30", "Overheat"), // a running -> fault stop, before the window
      ],
      [liveMachine("m1", "z1", DAY2("10:30")), liveMachine("m2", "z1", DAY2("10:30"))],
    );
    expect(h.timelines[0].segments).toEqual([
      { state: "fault", from: h.window.from, to: h.window.to, reason: "Overheat" },
    ]);
    expect(h.timelines[1].segments).toEqual([{ state: "unknown", from: h.window.from, to: h.window.to }]);
    expect(h.stops).toBe(0);
    expect(h.availability).toBe(0);
  });

  it("draws an in-window change after a pre-window state", () => {
    const at = DAY2("09:15");
    const h = build(
      [
        event("m1", "machine_started", "08:15"),
        { ...event("m1", "machine_stopped", "00:00", "Overheat"), timestamp: new Date(at).toISOString() },
      ],
      [liveMachine("m1", "z1", DAY2("10:30"))],
    );
    expect(h.timelines[0].segments.map((s) => [s.state, s.from])).toEqual([
      ["running", h.window.from],
      ["fault", at],
    ]);
    expect(h.stops).toBe(1);
    expect(h.faultStops).toBe(1);
  });

  it("skips alerts from before the capped window", () => {
    const h = build(
      [event("m1", "machine_started", "08:15")],
      [liveMachine("m1", "z1", DAY2("10:30"))],
      [problem("critical", T("09:00")), problem("warning", DAY2("10:05"))],
    );
    expect(h.totalAlerts).toBe(1);
    expect(h.skippedAlerts).toBe(1);
  });
});

describe("lastEventTime and eventsStaleSince", () => {
  it("records the latest valid event, ignoring bad ones", () => {
    const h = build(
      [event("m1", "machine_started", "08:15"), event("m1", "machine_stopped", "09:40"), { ...event("m1", "machine_started", "00:00"), timestamp: "garbage" }],
      [machine("m1", "z1", "09:00")],
    );
    expect(h.lastEventTime).toBe(T("09:40"));
  });

  it("returns the last event time only when the window runs more than an hour past it", () => {
    const at = (to: number) => eventsStaleSince({ window: { from: T("08:00"), to }, lastEventTime: T("09:00") });
    expect(at(T("09:00"))).toBeNull();
    expect(at(T("10:00"))).toBeNull(); // exactly an hour: still fresh
    expect(at(T("10:01"))).toBe(T("09:00"));
    expect(eventsStaleSince({ window: { from: 0, to: 0 }, lastEventTime: null })).toBeNull();
  });

  it("is not stale for the mock data (events run to 10:28:30, window to 10:30)", () => {
    const h = buildShiftHistory({ events: eventsData as FactoryEvent[], machines: machinesData as Machine[], problems: [] });
    expect(eventsStaleSince(h)).toBeNull();
  });
});

describe("buildShiftHistory: ordering", () => {
  it("orders by zone line order, then station order, unknowns last by id", () => {
    const machines = [
      machine("x-b", "zz"),
      machine("m3", "z2"),
      machine("x-a", "z1"), // known zone, unknown machine
      machine("m2", "z1"),
      machine("x-c", "aa"), // unknown zone sorts by zone id among unknown zones
      machine("m1", "z1"),
    ];
    const h = build([event("m1", "machine_started", "08:00")], machines);
    expect(h.timelines.map((t) => t.machineId)).toEqual(["m1", "m2", "x-a", "m3", "x-c", "x-b"]);
  });

  it("uses FLOOR_LAYOUT by default", () => {
    const h = buildShiftHistory({
      events: [],
      machines: [machine("conveyor-04", "packaging"), machine("conveyor-01", "assembly")],
      problems: [],
    });
    expect(h.timelines.map((t) => t.machineId)).toEqual(["conveyor-01", "conveyor-04"]);
  });

  it("carries machine name and zone", () => {
    const h = build([], [machine("m1", "z1")]);
    expect(h.timelines[0]).toMatchObject({ machineName: "Name m1", zoneId: "z1" });
  });
});

describe("buildShiftHistory: segments", () => {
  const machines = [machine("m1", "z1", "10:00"), machine("m2", "z1", "10:00")];

  it("starts unknown, then follows starts and classified stops, covering the window", () => {
    const h = build(
      [
        event("m1", "machine_started", "08:15", "go"),
        event("m1", "machine_stopped", "08:30", "Overheat"),
        event("m1", "machine_started", "08:45"),
        event("m1", "machine_stopped", "09:00", "Scheduled maintenance"),
        event("m1", "machine_started", "09:15"),
        event("m1", "machine_stopped", "09:30", "No jobs, idle"),
      ],
      machines,
    );
    expect(states(h, "m1")).toEqual([
      ["unknown", "08:00"],
      ["running", "08:15"],
      ["fault", "08:30"],
      ["running", "08:45"],
      ["maintenance", "09:00"],
      ["running", "09:15"],
      ["idle", "09:30"],
    ]);
    const segs = h.timelines[0].segments;
    expect(segs[0].from).toBe(h.window.from);
    expect(segs[segs.length - 1].to).toBe(h.window.to);
    for (let i = 1; i < segs.length; i++) expect(segs[i].from).toBe(segs[i - 1].to);
    expect(segs[1].reason).toBe("go");
    expect(segs[2].reason).toBe("Overheat");
    expect(segs[0].reason).toBeUndefined();
  });

  it("is all unknown for a machine with no events", () => {
    const h = build([event("m1", "machine_started", "08:15")], machines);
    expect(h.timelines[1].segments).toEqual([
      { state: "unknown", from: T("08:00"), to: T("10:00") },
    ]);
  });

  it("merges repeated starts and keeps the first reason", () => {
    const h = build(
      [
        event("m1", "machine_started", "08:15", "first"),
        event("m1", "machine_started", "08:30", "second"),
      ],
      machines,
    );
    expect(h.timelines[0].segments).toEqual([
      { state: "unknown", from: T("08:00"), to: T("08:15") },
      { state: "running", from: T("08:15"), to: T("10:00"), reason: "first" },
    ]);
  });

  it("drops a zero-length lead segment when the first event is on the hour", () => {
    const h = build([event("m1", "machine_started", "08:00")], machines);
    expect(states(h, "m1")).toEqual([["running", "08:00"]]);
  });

  it("drops zero-length segments from same-time events and merges what is left", () => {
    const h = build(
      [
        event("m1", "machine_started", "08:15"),
        event("m1", "machine_stopped", "08:30", "fault"),
        event("m1", "machine_started", "08:30"),
      ],
      machines,
    );
    expect(states(h, "m1")).toEqual([
      ["unknown", "08:00"],
      ["running", "08:15"],
    ]);
  });

  it("sorts events by time regardless of feed order", () => {
    const h = build(
      [
        event("m1", "machine_stopped", "09:00", "fault"),
        event("m1", "machine_started", "08:15"),
      ],
      machines,
    );
    expect(states(h, "m1")).toEqual([
      ["unknown", "08:00"],
      ["running", "08:15"],
      ["fault", "09:00"],
    ]);
  });

  it("ignores maintenance_scheduled, alert_raised and alert_cleared", () => {
    const h = build(
      [
        event("m1", "machine_started", "08:15"),
        event("m1", "maintenance_scheduled", "08:30", "maintenance at 11:00"),
        event("m1", "alert_raised", "08:40", "Critical fault"),
        event("m1", "alert_cleared", "08:50"),
      ],
      machines,
    );
    expect(states(h, "m1")).toEqual([
      ["unknown", "08:00"],
      ["running", "08:15"],
    ]);
  });

  it("ignores events with bad timestamps or unknown machines", () => {
    const bad = { ...event("m1", "machine_stopped", "07:00", "fault"), timestamp: "not a date" };
    const h = build(
      [bad, event("ghost", "machine_started", "06:00"), event("m1", "machine_started", "08:15")],
      machines,
    );
    expect(h.window.from).toBe(T("08:00")); // neither 06:00 nor the bad one moved it
    expect(h.timelines.map((t) => t.machineId)).toEqual(["m1", "m2"]);
    expect(states(h, "m1")).toEqual([
      ["unknown", "08:00"],
      ["running", "08:15"],
    ]);
  });
});

describe("buildShiftHistory: availability and stops", () => {
  it("computes availability over known time only (hand-computed)", () => {
    // Window 08:00–10:00.
    // m1: unknown 08:00–08:30, running 08:30–09:30 (60m), fault 09:30–10:00 (30m)
    // m2: unknown 08:00–09:00, idle 09:00–09:30 (30m), running 09:30–10:00 (30m)
    // m3: unknown all window (excluded)
    // running = 90m, known = 150m -> 0.6
    const h = build(
      [
        event("m1", "machine_started", "08:30"),
        event("m1", "machine_stopped", "09:30", "fault"),
        event("m2", "machine_stopped", "09:00", "idle"),
        event("m2", "machine_started", "09:30"),
      ],
      [machine("m1", "z1", "10:00"), machine("m2", "z1"), machine("m3", "z2")],
    );
    expect(h.availability).toBeCloseTo(0.6, 10);
    // m1 running->fault is a stop; m2 unknown->idle is not (it was never seen running).
    expect(h.stops).toBe(1);
    expect(h.faultStops).toBe(1);
  });

  it("is null when no machine-time is known", () => {
    const h = build(
      [event("m1", "alert_raised", "08:30")],
      [machine("m1", "z1", "10:00")],
    );
    expect(h.availability).toBeNull();
  });

  it("counts stops into each stopped state and fault stops separately", () => {
    const h = build(
      [
        event("m1", "machine_started", "08:00"),
        event("m1", "machine_stopped", "08:10", "fault"),
        event("m1", "machine_started", "08:20"),
        event("m1", "machine_stopped", "08:30", "maintenance"),
        event("m1", "machine_started", "08:40"),
        event("m1", "machine_stopped", "08:50", "idle"),
        event("m2", "machine_started", "08:00"),
        event("m2", "machine_stopped", "08:05", "jam"),
        event("m2", "machine_stopped", "08:15", "still jammed"), // fault -> fault, merged
      ],
      [machine("m1", "z1", "09:00"), machine("m2", "z1")],
    );
    expect(h.stops).toBe(4);
    expect(h.faultStops).toBe(2);
  });
});

describe("buildShiftHistory: alerts per hour", () => {
  const machines = [machine("m1", "z1", "10:30")];
  const events = [event("m1", "machine_started", "07:55")];

  it("buckets every UTC hour from window.from to the hour containing window.to, zeros included", () => {
    const h = build(events, machines, [
      problem("critical", T("07:10")),
      problem("warning", T("07:59")),
      problem("info", T("09:00")),
      problem("critical", T("10:30")), // exactly window.to: inside
      problem("warning", T("10:31")), // after window.to
      problem("critical", Date.UTC(1969, 11, 31, 23, 59)), // the 1969 alert
      problem("info", null),
    ]);
    expect(h.alertsPerHour.map((b) => b.hourStart)).toEqual([
      T("07:00"),
      T("08:00"),
      T("09:00"),
      T("10:00"),
    ]);
    expect(h.alertsPerHour.map((b) => b.counts)).toEqual([
      { critical: 1, warning: 1, info: 0 },
      { critical: 0, warning: 0, info: 0 },
      { critical: 0, warning: 0, info: 1 },
      { critical: 1, warning: 0, info: 0 },
    ]);
    expect(h.totalAlerts).toBe(4);
    expect(h.skippedAlerts).toBe(3);
  });

  it("includes the hour of window.to when to falls exactly on the hour", () => {
    const h = build(events, [machine("m1", "z1", "09:00")], [problem("info", T("09:00"))]);
    expect(h.alertsPerHour.map((b) => b.hourStart)).toEqual([T("07:00"), T("08:00"), T("09:00")]);
    expect(h.alertsPerHour[2].counts.info).toBe(1);
    expect(h.alertsPerHour[1].hourStart - h.alertsPerHour[0].hourStart).toBe(HOUR_MS);
  });
});

describe("buildShiftHistory: real mock data", () => {
  const h = buildShiftHistory({
    events: eventsData as FactoryEvent[],
    machines: machinesData as Machine[],
    problems: [],
  });
  const last = (id: string) => {
    const segs = h.timelines.find((t) => t.machineId === id)!.segments;
    return segs[segs.length - 1];
  };

  it("spans 07:00 to the latest lastUpdated (10:30)", () => {
    expect(h.window).toEqual({ from: T("07:00"), to: T("10:30") });
  });

  it("lists all 14 machines in floor order", () => {
    expect(h.timelines.map((t) => t.machineId)).toEqual([
      "conveyor-01", "cnc-mill-01", "cnc-mill-02", "robot-arm-01",
      "robot-arm-02", "welder-01", "welder-02",
      "conveyor-02", "spray-01", "spray-02",
      "conveyor-03", "robot-arm-03", "press-01", "conveyor-04",
    ]);
  });

  it("ends welder-02 in fault from 10:28:30 and press-01 in fault from 10:25:05", () => {
    expect(last("welder-02")).toMatchObject({ state: "fault", from: Date.parse("2025-09-14T10:28:30Z") });
    expect(last("press-01")).toMatchObject({ state: "fault", from: Date.parse("2025-09-14T10:25:05Z") });
  });

  it("has conveyor-04 in maintenance from 09:00 and spray-02 idle from 10:15", () => {
    expect(last("conveyor-04")).toMatchObject({ state: "maintenance", from: T("09:00") });
    expect(last("spray-02")).toMatchObject({ state: "idle", from: T("10:15") });
  });

  it("counts only the 2 running->fault stops (spray-02 and conveyor-04 were never seen running)", () => {
    expect(h.stops).toBe(2);
    expect(h.faultStops).toBe(2);
  });

  it("keeps robot-arm-02 and conveyor-02 (no events) as unknown for the whole window", () => {
    for (const id of ["robot-arm-02", "conveyor-02"]) {
      expect(h.timelines.find((t) => t.machineId === id)!.segments).toEqual([
        { state: "unknown", from: T("07:00"), to: T("10:30") },
      ]);
    }
  });
});
