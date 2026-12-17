import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { MachineTimeline } from "../../lib/history.types";
import { renderWithChakra } from "../../test/render";
import { hourTicks, StateTimeline } from "./StateTimeline";

const T0 = Date.UTC(2026, 11, 17, 8, 0); // 08:00 UTC
const MIN = 60_000;
const window = { from: T0, to: T0 + 240 * MIN }; // 08:00–12:00

const timelines: MachineTimeline[] = [
  {
    machineId: "m2",
    machineName: "Spot Welder #2",
    zoneId: "weld",
    segments: [
      { state: "running", from: T0, to: T0 + 60 * MIN },
      { state: "fault", from: T0 + 60 * MIN, to: T0 + 240 * MIN, reason: "Overcurrent" },
    ],
  },
  { machineId: "m1", machineName: "Spot Welder #1", zoneId: "weld", segments: [{ state: "unknown", from: T0, to: T0 + 240 * MIN }] },
  { machineId: "p1", machineName: "Paint Booth", zoneId: "paint", segments: [{ state: "idle", from: T0, to: T0 + 240 * MIN }] },
];

const names: Record<string, string> = { weld: "Welding", paint: "Paint Shop" };
const render = () => renderWithChakra(<StateTimeline window={window} timelines={timelines} zoneName={(id) => names[id] ?? id} />);

describe("StateTimeline", () => {
  it("renders one row per machine in the given order, grouped under zone headers", () => {
    render();
    const rows = screen.getAllByTestId("timeline-row");
    expect(rows.map((r) => r.getAttribute("aria-label")?.split(":")[0])).toEqual(["Spot Welder #2", "Spot Welder #1", "Paint Booth"]);
    const headers = screen.getAllByTestId("zone-header").map((h) => h.textContent);
    expect(headers).toEqual(["01Welding", "02Paint Shop"]);
  });

  it("sizes segments in proportion to the window", () => {
    render();
    const row = screen.getByRole("img", { name: /^Spot Welder #2/ });
    const [running, fault] = within(row).getAllByTestId("segment");
    expect(running).toHaveAttribute("data-state", "running");
    expect(running.style.width).toBe("25%");
    expect(fault.style.width).toBe("75%");
  });

  it("gives each segment a tooltip with state, times and reason, and each row a spoken summary", () => {
    render();
    const fault = screen.getAllByTestId("segment").find((s) => s.dataset.state === "fault")!;
    expect(fault).toHaveAttribute("title", "Fault 09:00–12:00 UTC · Overcurrent");
    expect(screen.getByRole("img", { name: "Spot Welder #2: running 08:00–09:00, fault 09:00–12:00" })).toBeInTheDocument();
    expect(screen.getAllByTestId("segment").find((s) => s.dataset.state === "unknown")).toHaveAttribute("title", "No data 08:00–12:00 UTC");
  });

  it("labels the hour ticks and shows a worded legend", () => {
    render();
    expect(screen.getByText("09:00")).toBeInTheDocument();
    expect(screen.getByText("11:00")).toBeInTheDocument();
    for (const word of ["Running", "Fault", "Maintenance", "Idle", "No data"]) expect(screen.getByText(word)).toBeInTheDocument();
  });

  it("shows an empty message with no machines", () => {
    renderWithChakra(<StateTimeline window={window} timelines={[]} zoneName={(id) => id} />);
    expect(screen.getByText("No machines in this window.")).toBeInTheDocument();
  });
});

describe("hourTicks", () => {
  it("returns top-of-hour marks strictly inside the window", () => {
    expect(hourTicks(T0, T0 + 180 * MIN)).toEqual([T0 + 60 * MIN, T0 + 120 * MIN]);
    expect(hourTicks(T0 + 30 * MIN, T0 + 90 * MIN)).toEqual([T0 + 60 * MIN]);
    expect(hourTicks(T0 + 5 * MIN, T0 + 10 * MIN)).toEqual([]);
  });
});
