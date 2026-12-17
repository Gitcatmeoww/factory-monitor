import { describe, expect, it } from "vitest";
import type { FloorLayoutConfig } from "../config/floorLayout";
import type { Machine } from "../types";
import { layoutFloor, UNASSIGNED_ZONE_ID } from "./layout";
import { zoneCode } from "./layout";
import type { ZoneSummary } from "./model";

function zone(id: string, name = id): ZoneSummary {
  return {
    id, name, health: "healthy", machineCount: 0, reportedMachineCount: 0,
    running: 0, stopped: 0, openCritical: 0, openWarning: 0, openInfo: 0,
  };
}

function machine(id: string, zoneId: string, status: Machine["status"] = "running", name = id): Machine {
  return {
    id, name, type: "conveyor", zoneId, status,
    telemetry: { temperature: 0, vibration: 0, throughput: 0, powerDraw: 0 },
    lastUpdated: "2025-09-14T10:30:00Z",
  };
}

const config: FloorLayoutConfig = {
  lineOrder: ["a", "b", "missing"],
  machineOrder: { a: ["a2", "a1"] },
};

describe("layoutFloor", () => {
  it("orders zones and machines by the config", () => {
    const out = layoutFloor([zone("b"), zone("a")], [machine("a1", "a"), machine("a2", "a"), machine("b1", "b")], config);
    expect(out.map((z) => z.zone.id)).toEqual(["a", "b"]);
    expect(out[0].machines.map((m) => m.id)).toEqual(["a2", "a1"]);
    expect(out.every((z) => z.placed === "config")).toBe(true);
  });

  it("appends unknown zones alphabetically by name, placed auto", () => {
    const out = layoutFloor([zone("z", "Zeta"), zone("y", "Alpha"), zone("a")], [], config);
    expect(out.map((z) => z.zone.id)).toEqual(["a", "y", "z"]);
    expect(out.map((z) => z.placed)).toEqual(["config", "auto", "auto"]);
  });

  it("appends unknown machines by name after configured ones", () => {
    const ms = [machine("a9", "a", "running", "Zed"), machine("a1", "a"), machine("a8", "a", "running", "Bee"), machine("a2", "a")];
    const out = layoutFloor([zone("a")], ms, config);
    expect(out[0].machines.map((m) => m.id)).toEqual(["a2", "a1", "a8", "a9"]);
  });

  it("puts machines with an unknown zone in a trailing Unassigned zone", () => {
    const out = layoutFloor([zone("a")], [machine("a1", "a"), machine("x1", "ghost", "error"), machine("x2", "ghost")], config);
    expect(out).toHaveLength(2);
    const last = out[1];
    expect(last.zone.id).toBe(UNASSIGNED_ZONE_ID);
    expect(last.zone.name).toBe("Unassigned machines");
    expect(last.zone.health).toBe("faulted");
    expect(last.zone.machineCount).toBe(2);
    expect(last.zone.running).toBe(1);
    expect(last.placed).toBe("auto");
    expect(last.machines.map((m) => m.id)).toEqual(["x1", "x2"]);
  });

  it("marks the Unassigned zone healthy when no machine is in error", () => {
    const out = layoutFloor([], [machine("x1", "ghost", "idle")], config);
    expect(out[0].zone.health).toBe("healthy");
  });

  it("keeps a zone with no machines", () => {
    const out = layoutFloor([zone("a")], [], config);
    expect(out[0].machines).toEqual([]);
  });

  it("returns nothing for no data", () => {
    expect(layoutFloor([], [], config)).toEqual([]);
  });
});

describe("zoneCode", () => {
  it("numbers zones from 01 in line order", () => {
    expect(zoneCode(0)).toBe("01");
    expect(zoneCode(3)).toBe("04");
    expect(zoneCode(11)).toBe("12");
  });
});
