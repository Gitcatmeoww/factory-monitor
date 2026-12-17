import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { LayoutZone } from "../lib/layout";
import type { ZoneSummary } from "../lib/model";
import { renderWithChakra } from "../test/render";
import type { Machine } from "../types";
import { FloorLayout, openSummary, type FloorLayoutProps } from "./FloorLayout";

function zone(id: string, name: string, health: ZoneSummary["health"] = "healthy"): ZoneSummary {
  return {
    id, name, health, machineCount: 2, reportedMachineCount: 2,
    running: 1, stopped: 1, openCritical: 0, openWarning: 0, openInfo: 0,
  };
}

function machine(id: string, name: string, zoneId: string, status: Machine["status"]): Machine {
  return {
    id, name, type: "press", zoneId, status,
    telemetry: { temperature: 0, vibration: 0, throughput: 0, powerDraw: 0 },
    lastUpdated: "2025-09-14T10:30:00Z",
  };
}

const ZONES: LayoutZone[] = [
  { zone: zone("assembly", "Assembly Line"), machines: [machine("m1", "CNC Mill #1", "assembly", "running")], placed: "config" },
  { zone: zone("welding", "Welding Bay", "faulted"), machines: [machine("m2", "Spot Welder #2", "welding", "error")], placed: "config" },
  { zone: zone("new", "New Zone"), machines: [machine("m3", "Robot X", "new", "idle")], placed: "auto" },
];

function setup(props: Partial<FloorLayoutProps> = {}) {
  const onSelectZone = vi.fn();
  const onSelectMachine = vi.fn();
  const view = renderWithChakra(
    <FloorLayout
      zones={ZONES}
      openByMachine={new Map([["m2", { critical: 1, warning: 2, info: 0 }]])}
      onSelectZone={onSelectZone}
      onSelectMachine={onSelectMachine}
      {...props}
    />,
  );
  return { onSelectZone, onSelectMachine, ...view };
}

describe("FloorLayout", () => {
  it("renders zones in the given order with an arrow between each pair", () => {
    setup();
    const headers = screen.getAllByRole("button", { name: /^Filter list to/ });
    expect(headers.map((h) => h.getAttribute("aria-label"))).toEqual([
      "Filter list to Assembly Line",
      "Filter list to Welding Bay",
      "Filter list to New Zone",
    ]);
    const arrows = screen.getAllByTestId("flow-arrow");
    expect(arrows).toHaveLength(2);
    expect(arrows[0].getAttribute("aria-hidden")).toBe("true");
  });

  it("shows the heading, legend words and zone health as symbol plus word", () => {
    setup();
    expect(screen.getByRole("heading", { name: "Floor layout (live)" })).toBeTruthy();
    const legend = screen.getByRole("list", { name: "Legend" });
    for (const word of ["Running", "Error", "Maintenance", "Idle"]) expect(legend.textContent).toContain(word);
    expect(screen.getByText("Faulted")).toBeTruthy();
    expect(screen.getAllByText("1/2 running")).toHaveLength(3);
  });

  it("selects a zone on header click", () => {
    const { onSelectZone } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Filter list to Welding Bay" }));
    expect(onSelectZone).toHaveBeenCalledWith("welding");
  });

  it("clicking the selected zone clears the filter", () => {
    const { onSelectZone } = setup({ selectedZoneId: "welding" });
    const header = screen.getByRole("button", { name: "Filter list to Welding Bay" });
    expect(header.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Filter list to Assembly Line" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(header);
    expect(onSelectZone).toHaveBeenCalledWith(null);
  });

  it("calls onSelectMachine when a machine tile is clicked", () => {
    const { onSelectMachine } = setup();
    fireEvent.click(screen.getByRole("button", { name: "CNC Mill #1: Running. Show details" }));
    expect(onSelectMachine).toHaveBeenCalledWith("m1");
  });

  it("shows status word and open problem counts on the tile", () => {
    setup();
    const tile = screen.getByRole("button", { name: "Spot Welder #2: Error, 3 open problems. Show details" });
    expect(tile.textContent).toContain("Error");
    expect(tile.textContent).toContain("1 critical, 2 warning");
    expect(tile.getAttribute("data-critical")).toBe("true");
    expect(screen.getByRole("button", { name: "Robot X: Idle. Show details" }).textContent).toContain("Idle");
  });

  it("marks the selected machine", () => {
    setup({ selectedMachineId: "m3" });
    expect(screen.getByRole("button", { name: /^Robot X/ }).getAttribute("aria-current")).toBe("true");
    expect(screen.getByRole("button", { name: /^CNC Mill/ }).getAttribute("aria-current")).toBeNull();
  });

  it("notes zones whose position is not configured", () => {
    setup();
    expect(screen.getAllByText("(position not configured)")).toHaveLength(1);
  });

  it("says so when there are no zones", () => {
    setup({ zones: [] });
    expect(screen.getByText("No zones to show.")).toBeTruthy();
    expect(screen.queryAllByTestId("flow-arrow")).toHaveLength(0);
  });
});

describe("openSummary", () => {
  it("lists only non-zero severities", () => {
    expect(openSummary(undefined)).toBe("");
    expect(openSummary({ critical: 0, warning: 0, info: 0 })).toBe("");
    expect(openSummary({ critical: 1, warning: 0, info: 3 })).toBe("1 critical, 3 info");
  });
});
