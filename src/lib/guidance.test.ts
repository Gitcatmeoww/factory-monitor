import { describe, expect, it } from "vitest";
import alerts from "../mocks/data/alerts.json";
import alerts50 from "../mocks/data/scenarios/alerts-50.json";
import type { Severity } from "./model";
import { CRITICAL_SAFETY, FALLBACK_GUIDANCE, guidanceFor } from "./guidance";

// Copied from src/mocks/websocket.ts (the live alert generator keeps them in a local variable).
const WEBSOCKET_MESSAGES: Record<Severity, string[]> = {
  critical: [
    "Temperature exceeded safe operating limit",
    "Emergency stop triggered",
    "Power supply voltage out of range",
  ],
  warning: [
    "Vibration levels above normal threshold",
    "Coolant level running low",
    "Belt tension requires adjustment",
  ],
  info: [
    "Routine calibration check due soon",
    "Filter replacement recommended",
    "Operating hours milestone reached",
  ],
};

type Sample = { message: string; severity: Severity };

const samples: Sample[] = [
  ...(alerts as Sample[]),
  ...(alerts50 as Sample[]),
  ...Object.entries(WEBSOCKET_MESSAGES).flatMap(([severity, messages]) =>
    messages.map((message) => ({ message, severity: severity as Severity })),
  ),
];
const distinct = [...new Map(samples.map((s) => [`${s.severity}|${s.message}`, s])).values()];

describe("guidanceFor", () => {
  it("has a real (non-fallback) code for every alert message in the mock data", () => {
    expect(distinct.length).toBeGreaterThan(50);
    const unmatched = distinct.filter((s) => guidanceFor(s).code === FALLBACK_GUIDANCE.code);
    expect(unmatched).toEqual([]);
  });

  it("gives 2-3 short steps for every message", () => {
    for (const s of distinct) {
      const { steps } = guidanceFor(s);
      expect(steps.length).toBeGreaterThanOrEqual(2);
      expect(steps.length).toBeLessThanOrEqual(3);
      for (const step of steps) expect(step.split(/\s+/).length).toBeLessThan(12);
    }
  });

  it("gives every critical alert a safety line", () => {
    for (const s of distinct.filter((d) => d.severity === "critical")) {
      expect(guidanceFor(s).safety, s.message).toBeTruthy();
    }
  });

  it.each([
    ["Temperature sensor reading above 90°C — overheating detected", "critical", "E-TEMP", "temperature"],
    ["Coolant temperature rising — approaching upper limit", "warning", "E-COOL", "temperature"],
    ["Vibration levels trending above normal range", "warning", "E-VIB", "vibration"],
    ["Hydraulic pressure exceeded safe limit — machine halted", "critical", "E-HYD", undefined],
    ["Power supply voltage out of range", "critical", "E-PWR", "powerDraw"],
    ["Collision detected — emergency stop engaged", "critical", "E-STOP", undefined],
    ["Package jam — conveyor stalled under load", "critical", "E-BELT", "throughput"],
    ["Electrode wear exceeding threshold — schedule replacement", "warning", "E-WELD", undefined],
    ["Wire feed speed fluctuating — check spool tension", "warning", "E-WELD", undefined],
    ["Spindle calibration due in 50 operating hours", "info", "I-MAINT", undefined],
    ["Path calibration check passed", "info", "I-LOG", undefined],
    ["Gripper pressure sensor intermittent", "warning", "E-SENS", undefined],
    ["Drive belt showing signs of wear — replacement within 200 hours", "warning", "E-BELT", "throughput"],
    ["Tool wear sensor indicates 85% usage — replacement soon", "warning", "E-WEAR", undefined],
  ] as const)("classifies %s as %s", (message, severity, code, reading) => {
    const g = guidanceFor({ message, severity });
    expect(g.code).toBe(code);
    expect(g.relatedReading).toBe(reading);
  });

  it("matches case-insensitively", () => {
    expect(guidanceFor({ message: "HYDRAULIC PRESSURE LOW", severity: "warning" }).code).toBe("E-HYD");
    expect(guidanceFor({ message: "overheating", severity: "warning" }).code).toBe("E-TEMP");
  });

  it("falls back to generic guidance for unknown messages", () => {
    const g = guidanceFor({ message: "Something odd happened", severity: "warning" });
    expect(g).toEqual(FALLBACK_GUIDANCE);
    expect(g.safety).toBeUndefined();
  });

  it("adds the generic safety line to an unknown critical alert", () => {
    const g = guidanceFor({ message: "", severity: "critical" });
    expect(g.code).toBe(FALLBACK_GUIDANCE.code);
    expect(g.safety).toBe(CRITICAL_SAFETY);
  });

  it("uses the lockout line for critical hydraulic, power and temperature alerts", () => {
    for (const message of ["Hydraulic leak", "Power supply voltage out of range", "Temperature exceeded safe operating limit"]) {
      expect(guidanceFor({ message, severity: "critical" }).safety).toMatch(/lock out/);
    }
  });

  it("does not treat a warning with a maintenance word as routine maintenance", () => {
    // I-MAINT and I-LOG are info-only, so a warning keeps its specific code.
    expect(guidanceFor({ message: "Die alignment drift detected — recalibration suggested", severity: "warning" }).code).toBe("E-MOTN");
  });
});
