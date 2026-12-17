// Page-level tests for the shift history: the real App at /history against the real MSW
// handlers. Expected numbers are derived from the same mock JSON through lib/history (which has
// its own rule-by-rule unit tests), so this checks the page wiring, not the arithmetic twice.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatPercent } from "../components/history/KpiTiles";
import { buildLookup, normalizeAlert } from "../lib/alerts";
import { buildShiftHistory } from "../lib/history";
import type { Problem } from "../lib/model";
import alertsData from "../mocks/data/alerts.json";
import eventsData from "../mocks/data/events.json";
import machinesData from "../mocks/data/machines.json";
import zonesData from "../mocks/data/zones.json";
import { cleanupApp, pushLive, renderApp } from "../test/app";
import type { FactoryEvent, Machine, Zone } from "../types";

vi.mock("../mocks/websocket", async () => (await import("../test/app")).fakeWebSocketModule());

afterEach(cleanupApp);

const machines = machinesData as unknown as Machine[];
const lookup = buildLookup(machines, zonesData as unknown as Zone[]);
const problems = alertsData.map((a) => normalizeAlert(a, lookup, "api")).filter((p): p is Problem => p !== null);
const expected = buildShiftHistory({ events: eventsData as unknown as FactoryEvent[], machines, problems });

const kpi = (label: string) => screen.getByTestId(`kpi-${label}`);

async function renderHistory() {
  await renderApp("/history");
  await screen.findByRole("heading", { name: "Shift history" });
}

describe("Shift history page", () => {
  it("derives a usable history from the mock data (guards the fixtures)", () => {
    expect(expected.availability).not.toBeNull();
    expect(expected.timelines).toHaveLength(machines.length);
    expect(expected.totalAlerts).toBeGreaterThan(0);
  });

  it("shows KPI tiles from the events and alerts", async () => {
    await renderHistory();

    expect(kpi("Availability")).toHaveTextContent(formatPercent(expected.availability));
    expect(kpi("Stops")).toHaveTextContent(String(expected.stops));
    expect(kpi("Stops")).toHaveTextContent(`${expected.faultStops} from faults`);
    expect(kpi("Alerts")).toHaveTextContent(String(expected.totalAlerts));
    if (expected.skippedAlerts > 0) {
      // alt-005 carries a 1969 timestamp: counted as skipped, not silently dropped
      expect(kpi("Alerts")).toHaveTextContent(`${expected.skippedAlerts} skipped: bad timestamp`);
    }
    const running = machines.filter((m) => m.status === "running").length;
    expect(kpi("Running now")).toHaveTextContent(`${running}/${machines.length}`);
  });

  it("draws one timeline row per machine, in floor order, with an accessible description", async () => {
    await renderHistory();

    const rows = screen.getAllByTestId("timeline-row");
    expect(rows).toHaveLength(machines.length);
    expect(rows.map((r) => r.getAttribute("aria-label")!.split(":")[0])).toEqual(
      expected.timelines.map((t) => t.machineName),
    );
    // The stopped welder's row says it faulted.
    expect(screen.getByRole("img", { name: /^Spot Welder #2: .*fault/i })).toBeInTheDocument();
  });

  it("summarises alerts per hour for screen readers", async () => {
    await renderHistory();

    const chart = screen.getByRole("img", { name: /^Alerts per hour, UTC:/ });
    const nonEmpty = expected.alertsPerHour.filter((b) => b.counts.critical + b.counts.warning + b.counts.info > 0);
    expect(within(chart).getAllByTestId("hour-bar")).toHaveLength(expected.alertsPerHour.length);
    expect(within(chart).getAllByTestId("bar-count")).toHaveLength(nonEmpty.length);
    const crit = expected.alertsPerHour.reduce((n, b) => n + b.counts.critical, 0);
    if (crit > 0) expect(chart.getAttribute("aria-label")).toMatch(/critical/);
  });

  it("marks the Shift history tab current and navigates back to the live floor", async () => {
    const user = userEvent.setup();
    await renderHistory();

    expect(screen.getByRole("link", { name: "Shift history" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Live floor" })).not.toHaveAttribute("aria-current");

    await user.click(screen.getByRole("link", { name: "Live floor" }));
    expect(await screen.findByRole("heading", { name: "Machines needing attention" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
    expect(screen.getByRole("link", { name: "Live floor" })).toHaveAttribute("aria-current", "page");
  });

  it("stays usable when live telemetry runs on a clock far ahead of the events", async () => {
    // Regression: the mock feed stamps telemetry with today's date while the events are from
    // 2025, which once stretched the window to ~11,000 hours and froze the tab (tabs dead).
    const user = userEvent.setup();
    await renderHistory();
    expect(screen.queryByTestId("events-stale")).not.toBeInTheDocument();

    const m = machines[0];
    pushLive({
      type: "telemetry",
      payload: { machineId: m.id, machineName: m.name, zoneId: m.zoneId, telemetry: m.telemetry, timestamp: "2026-12-17T18:00:00Z" },
    });

    expect(await screen.findByTestId("events-stale")).toHaveTextContent("No machine events since 2025-09-14 10:28 UTC");
    expect(screen.getAllByTestId("hour-tick-label").length).toBeLessThanOrEqual(25);
    expect(screen.getAllByTestId("timeline-row")).toHaveLength(machines.length);

    await user.click(screen.getByRole("link", { name: "Live floor" }));
    expect(await screen.findByRole("heading", { name: "Machines needing attention" })).toBeInTheDocument();
  });

  it("shows an error with a retry when the API is down", async () => {
    await renderApp("/history", { apiDown: true });
    expect(await screen.findByRole("button", { name: "Retry" }, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.queryByTestId("timeline-row")).not.toBeInTheDocument();
  });
});
