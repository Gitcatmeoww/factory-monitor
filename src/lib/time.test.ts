import { describe, it, expect } from "vitest";
import type { Problem } from "./model";
import { formatAgo, formatClock, formatProblemTime, formatUtcClock, formatUtcDateTime, formatUtcHour } from "./time";

// Local-time construction so tests pass in any time zone.
const local = (y: number, mo: number, d: number, h: number, mi: number, s = 0) =>
  new Date(y, mo - 1, d, h, mi, s).getTime();

const NOW = local(2025, 9, 14, 10, 30, 0);
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function problemAt(time: number | null): Problem {
  return {
    id: "p",
    machineId: "m",
    machineName: "m",
    zoneId: "z",
    zoneName: "z",
    severity: "info",
    message: "x",
    timestamp: "",
    time,
    acknowledged: false,
    source: "api",
    issues: time === null ? ["invalid_time"] : [],
    raw: null,
  };
}

describe("formatClock", () => {
  it("formats local 24h HH:MM:SS with zero padding", () => {
    expect(formatClock(local(2025, 9, 14, 9, 5, 7))).toBe("09:05:07");
    expect(formatClock(local(2025, 9, 14, 23, 59, 59))).toBe("23:59:59");
    expect(formatClock(local(2025, 9, 14, 0, 0, 0))).toBe("00:00:00");
  });
});

describe("formatAgo", () => {
  it.each([
    [0, "just now"],
    [9 * SEC, "just now"],
    [10 * SEC, "10 s ago"],
    [45 * SEC, "45 s ago"],
    [59 * SEC, "59 s ago"],
    [MIN, "1 min ago"],
    [3 * MIN + 30 * SEC, "3 min ago"],
    [59 * MIN, "59 min ago"],
    [HOUR, "1 h ago"],
    [2 * HOUR + 59 * MIN, "2 h ago"],
    [23 * HOUR, "23 h ago"],
    [DAY, "1 day ago"],
    [3 * DAY + 5 * HOUR, "3 days ago"],
  ])("%i ms ago -> %s", (diff, expected) => {
    expect(formatAgo(NOW - diff, NOW)).toBe(expected);
  });

  it("treats future times (clock skew) as just now", () => {
    expect(formatAgo(NOW + 2 * MIN, NOW)).toBe("just now");
  });
});

describe("formatProblemTime", () => {
  it("says 'Time unknown' when time is null", () => {
    expect(formatProblemTime(problemAt(null), NOW)).toBe("Time unknown");
  });

  it("shows relative time and clock for recent problems", () => {
    expect(formatProblemTime(problemAt(local(2025, 9, 14, 10, 25, 0)), NOW)).toBe(
      "5 min ago · 10:25:00",
    );
  });

  it("shows the clock (no date) at exactly 24h", () => {
    expect(formatProblemTime(problemAt(NOW - DAY), NOW)).toBe("1 day ago · 10:30:00");
  });

  it("shows only the date for problems older than 24h (no '459 days ago')", () => {
    const now = local(2026, 12, 17, 12, 0, 0);
    expect(formatProblemTime(problemAt(local(2025, 9, 14, 10, 25, 0)), now)).toBe("2025-09-14 10:25");
  });
});

describe("UTC clock helpers", () => {
  const t = Date.UTC(2025, 8, 14, 10, 28, 30);
  it("formats HH:MM and HH:00 in UTC regardless of the viewer's time zone", () => {
    expect(formatUtcClock(t)).toBe("10:28");
    expect(formatUtcHour(t)).toBe("10:00");
    expect(formatUtcHour(Date.UTC(2025, 8, 14, 0, 5))).toBe("00:00");
  });

  it("formats the date and time in UTC when the day matters", () => {
    expect(formatUtcDateTime(t)).toBe("2025-09-14 10:28");
  });
});
