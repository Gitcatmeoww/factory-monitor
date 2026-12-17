import { describe, it, expect } from "vitest";
import type { Machine } from "../types";
import machinesData from "../mocks/data/machines.json";
import { gaugeScale, NORMAL_RANGES, outOfRange, readingsFor } from "./telemetry";

const machines = machinesData as Machine[];
const byId = (id: string) => machines.find((m) => m.id === id)!;
const readingsOf = (m: Machine) => readingsFor(m.type, m.telemetry, m.status);
const statusMap = (m: Machine) =>
  Object.fromEntries(readingsOf(m).map((r) => [r.key, r.status]));

const telemetry = { temperature: 50, vibration: 1, throughput: 100, powerDraw: 5 };

describe("readingsFor", () => {
  it("returns temperature, vibration, throughput, powerDraw in order with labels and units", () => {
    const readings = readingsFor("conveyor", telemetry, "running");
    expect(readings.map((r) => [r.key, r.label, r.unit])).toEqual([
      ["temperature", "Temperature", "°C"],
      ["vibration", "Vibration", "mm/s"],
      ["throughput", "Throughput", "units/h"],
      ["powerDraw", "Power draw", "kW"],
    ]);
  });

  it("attaches the normal range for the machine type", () => {
    const [temp] = readingsFor("welder", telemetry, "running");
    expect(temp).toMatchObject({ min: 20, max: 88 });
  });

  it("defines a range for every metric of every machine type", () => {
    for (const ranges of Object.values(NORMAL_RANGES)) {
      for (const { min, max } of Object.values(ranges)) expect(min).toBeLessThan(max);
    }
  });

  it("clamps negative values to 0 and rounds to 1 decimal", () => {
    const readings = readingsFor(
      "conveyor",
      { temperature: 36.149, vibration: -0.37, throughput: 99.96, powerDraw: 4.25 },
      "running",
    );
    expect(readings.map((r) => r.value)).toEqual([36.1, 0, 100, 4.3]);
    expect(readings[1].status).toBe("normal"); // clamped vibration 0 is within 0-2
  });

  it("treats non-finite values as 0 rather than NaN", () => {
    const [temp] = readingsFor("conveyor", { ...telemetry, temperature: Number.NaN }, "running");
    expect(temp.value).toBe(0);
    expect(temp.status).toBe("low");
  });

  it("marks values above max high and below min low; range bounds are normal", () => {
    expect(readingsFor("conveyor", { ...telemetry, temperature: 50.1 }, "running")[0].status).toBe(
      "high",
    );
    expect(readingsFor("conveyor", { ...telemetry, temperature: 50 }, "running")[0].status).toBe(
      "normal",
    );
    expect(readingsFor("conveyor", { ...telemetry, temperature: 20 }, "running")[0].status).toBe(
      "normal",
    );
    expect(readingsFor("conveyor", { ...telemetry, temperature: 19.9 }, "running")[0].status).toBe(
      "low",
    );
  });

  it("a running machine with zero throughput is low", () => {
    const [, , throughput, power] = readingsFor(
      "conveyor",
      { ...telemetry, throughput: 0, powerDraw: 0.1 },
      "running",
    );
    expect(throughput.status).toBe("low");
    expect(power.status).toBe("low");
  });

  it.each(["idle", "error", "maintenance"] as const)(
    "a %s machine with zero throughput and low power is normal",
    (status) => {
      const [, , throughput, power] = readingsFor(
        "conveyor",
        { ...telemetry, throughput: 0, powerDraw: 0.1 },
        status,
      );
      expect(throughput.status).toBe("normal");
      expect(power.status).toBe("normal");
    },
  );

  it("a stopped machine can still read high, and low temperature still counts", () => {
    const r = readingsFor(
      "conveyor",
      { temperature: 5, vibration: 9, throughput: 0, powerDraw: 30 },
      "idle",
    );
    expect(r.map((x) => x.status)).toEqual(["low", "high", "normal", "high"]);
  });

  it("starter data: healthy running machines are all normal", () => {
    for (const id of ["cnc-mill-01", "robot-arm-01", "conveyor-01", "welder-01", "spray-01"]) {
      expect(outOfRange(readingsOf(byId(id)))).toEqual([]);
    }
  });

  it("starter data: stopped machines' zero throughput is normal (spray-02 idle, conveyor-04 maintenance)", () => {
    expect(statusMap(byId("spray-02"))).toEqual({
      temperature: "normal",
      vibration: "normal",
      throughput: "normal",
      powerDraw: "normal",
    });
    expect(outOfRange(readingsOf(byId("conveyor-04")))).toEqual([]);
  });

  it("starter data: faulted machines show their real problems", () => {
    expect(statusMap(byId("welder-02"))).toMatchObject({
      temperature: "high",
      vibration: "high",
      throughput: "normal",
      powerDraw: "high",
    });
    expect(statusMap(byId("press-01"))).toMatchObject({ temperature: "high", vibration: "high" });
  });
});

describe("outOfRange", () => {
  it("keeps only low and high readings", () => {
    const r = readingsFor("conveyor", { temperature: 60, vibration: 1, throughput: 10, powerDraw: 5 }, "running");
    expect(outOfRange(r).map((x) => [x.key, x.status])).toEqual([
      ["temperature", "high"],
      ["throughput", "low"],
    ]);
  });

  it("returns [] for empty input", () => {
    expect(outOfRange([])).toEqual([]);
  });
});

describe("gaugeScale", () => {
  it("puts the normal band inside the axis with room either side", () => {
    const g = gaugeScale({ value: 50, min: 20, max: 80 });
    expect(g.at(20)).toBeGreaterThan(0);
    expect(g.at(80)).toBeLessThan(100);
    expect(g.at(50)).toBeGreaterThan(g.at(20));
    expect(g.at(50)).toBeLessThan(g.at(80));
  });

  it("widens the axis so a high value stays on the gauge, beyond the band", () => {
    const g = gaugeScale({ value: 300, min: 20, max: 80 });
    expect(g.hi).toBeGreaterThan(300);
    expect(g.at(300)).toBeLessThan(100);
    expect(g.at(300)).toBeGreaterThan(g.at(80));
  });

  it("never goes below zero and keeps a low value left of the band", () => {
    const g = gaugeScale({ value: 0, min: 2, max: 8 });
    expect(g.lo).toBe(0);
    expect(g.at(0)).toBe(0);
    expect(g.at(0)).toBeLessThan(g.at(2));
  });

  it("clamps positions to 0–100 and survives a zero-width range", () => {
    const g = gaugeScale({ value: 5, min: 5, max: 5 });
    expect(g.at(-1000)).toBe(0);
    expect(g.at(1000)).toBe(100);
    expect(Number.isFinite(g.at(5))).toBe(true);
  });
});
