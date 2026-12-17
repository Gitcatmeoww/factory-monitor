// Telemetry values prepared for display against a normal operating range per machine type.

import type { Machine, MachineTelemetry } from "../types";
import type { Reading, TelemetryKey } from "./model";

interface Range {
  min: number;
  max: number;
}

const METRICS: readonly { key: TelemetryKey; label: string; unit: string }[] = [
  { key: "temperature", label: "Temperature", unit: "°C" },
  { key: "vibration", label: "Vibration", unit: "mm/s" },
  { key: "throughput", label: "Throughput", unit: "units/h" },
  { key: "powerDraw", label: "Power draw", unit: "kW" },
];

// ASSUMPTION for the demo: the starter gives no operating limits, so these ranges were chosen
// from the mock data (healthy running machines fall inside, the planted faults fall outside).
// Real limits would come from the equipment vendor / plant engineering, ideally via the API.
export const NORMAL_RANGES: Record<Machine["type"], Record<TelemetryKey, Range>> = {
  cnc_mill: {
    temperature: { min: 20, max: 75 },
    vibration: { min: 0, max: 3 },
    throughput: { min: 30, max: 80 },
    powerDraw: { min: 5, max: 15 },
  },
  robotic_arm: {
    temperature: { min: 20, max: 65 },
    vibration: { min: 0, max: 1.5 },
    throughput: { min: 20, max: 150 },
    powerDraw: { min: 3, max: 12 },
  },
  conveyor: {
    temperature: { min: 20, max: 50 },
    vibration: { min: 0, max: 2 },
    throughput: { min: 50, max: 220 },
    powerDraw: { min: 2, max: 8 },
  },
  welder: {
    temperature: { min: 20, max: 88 },
    vibration: { min: 0, max: 4 },
    throughput: { min: 20, max: 60 },
    powerDraw: { min: 10, max: 24 },
  },
  spray_booth: {
    temperature: { min: 18, max: 35 },
    vibration: { min: 0, max: 1 },
    throughput: { min: 10, max: 30 },
    powerDraw: { min: 3, max: 10 },
  },
  press: {
    temperature: { min: 20, max: 70 },
    vibration: { min: 0, max: 4 },
    throughput: { min: 10, max: 60 },
    powerDraw: { min: 8, max: 20 },
  },
};

// A machine that is not running is expected to produce nothing and draw little power.
const LOW_IS_EXPECTED_WHEN_STOPPED: ReadonlySet<TelemetryKey> = new Set(["throughput", "powerDraw"]);

function displayValue(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.round(raw * 10) / 10);
}

export function readingsFor(
  type: Machine["type"],
  telemetry: MachineTelemetry,
  status: Machine["status"],
): Reading[] {
  const ranges = NORMAL_RANGES[type];
  return METRICS.map(({ key, label, unit }) => {
    const { min, max } = ranges[key];
    const value = displayValue(telemetry[key]);
    let readingStatus: Reading["status"] = "normal";
    if (value > max) readingStatus = "high";
    else if (value < min && !(status !== "running" && LOW_IS_EXPECTED_WHEN_STOPPED.has(key))) {
      readingStatus = "low";
    }
    return { key, label, value, unit, min, max, status: readingStatus };
  });
}

export function outOfRange(readings: Reading[]): Reading[] {
  return readings.filter((r) => r.status !== "normal");
}
