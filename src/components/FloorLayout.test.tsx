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
  it("renders zone bays in the given order as filter buttons", () => {
    setup();
    const bays = screen.getAllByRole("button", { name: /^Filter list to/ });
    expect(bays.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Filter list to Assembly Line",
      "Filter list to Welding Bay",
      "Filter list to New Zone",
    ]);
    expect(screen.getByText("ASSEMBLY LINE")).toBeTruthy();
    expect(screen.getByText("WELDING BAY")).toBeTruthy();
  });

  it("shows the header, assumption note, legend words and zone health", () => {
    setup();
    expect(screen.getByRole("heading", { name: "Floor — Live" })).toBeTruthy();
    expect(screen.getByText("Line order and positions are assumed")).toBeTruthy();
    const legend = screen.getByRole("list", { name: "Legend" });
    for (const word of ["Running", "Fault", "Warning", "Maintenance", "Idle"]) expect(legend.textContent).toContain(word);
    expect(screen.getByText("FAULTED")).toBeTruthy();
    expect(screen.getAllByText("1/2 RUNNING")).toHaveLength(3);
    expect(screen.getByText("SHIPPING DOCK")).toBeTruthy();
    expect(screen.getByText("RECEIVING")).toBeTruthy();
  });

  it("selects a zone on bay click and clears it on a second click", () => {
    const first = setup();
    fireEvent.click(screen.getByRole("button", { name: "Filter list to Welding Bay" }));
    expect(first.onSelectZone).toHaveBeenCalledWith("welding");
    first.unmount();

    const { onSelectZone } = setup({ selectedZoneId: "welding" });
    const bay = screen.getByRole("button", { name: "Filter list to Welding Bay" });
    expect(bay.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Filter list to Assembly Line" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(bay);
    expect(onSelectZone).toHaveBeenCalledWith(null);
  });

  it("selects a zone with the keyboard", () => {
    const { onSelectZone } = setup();
    const bay = screen.getByRole("button", { name: "Filter list to New Zone" });
    expect(bay.getAttribute("tabindex")).toBe("0");
    fireEvent.keyDown(bay, { key: " " });
    expect(onSelectZone).toHaveBeenCalledWith("new");
  });

  it("calls onSelectMachine on click and on Enter", () => {
    const { onSelectMachine } = setup();
    const mill = screen.getByRole("button", { name: "CNC Mill #1: Running. Show details" });
    fireEvent.click(mill);
    expect(onSelectMachine).toHaveBeenLastCalledWith("m1");
    fireEvent.keyDown(screen.getByRole("button", { name: /^Robot X/ }), { key: "Enter" });
    expect(onSelectMachine).toHaveBeenLastCalledWith("m3");
    fireEvent.keyDown(mill, { key: "a" });
    expect(onSelectMachine).toHaveBeenCalledTimes(2);
  });

  it("labels machines with status word and open problem count", () => {
    setup();
    const welder = screen.getByRole("button", { name: "Spot Welder #2: Fault, 3 open problems. Show details" });
    expect(welder.getAttribute("data-status")).toBe("error");
    expect(welder.getAttribute("data-critical")).toBe("true");
    expect(welder.textContent).toContain("3"); // badge
    expect(screen.getByRole("button", { name: "Robot X: Idle. Show details" }).getAttribute("data-status")).toBe("idle");
  });

  it("marks work piling up upstream of each stopped machine", () => {
    setup();
    expect(screen.getAllByTestId("queue-marker")).toHaveLength(1);
    expect(screen.getByText("QUEUE")).toBeTruthy();
  });

  it("marks the selected machine", () => {
    setup({ selectedMachineId: "m3" });
    expect(screen.getByRole("button", { name: /^Robot X/ }).getAttribute("aria-current")).toBe("true");
    expect(screen.getByRole("button", { name: /^CNC Mill/ }).getAttribute("aria-current")).toBeNull();
  });

  it("still renders auto-placed zones and wraps crowded bays", () => {
    const many = Array.from({ length: 9 }, (_, i) => machine(`x${i}`, `Station ${i}`, "new", "running"));
    setup({ zones: [...ZONES, { zone: zone("big", "Big Zone"), machines: many, placed: "auto" }] });
    expect(screen.getByRole("button", { name: "Filter list to New Zone" })).toBeTruthy();
    expect(screen.getAllByText(/AUTO-PLACED/)).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /^Station \d: Running/ })).toHaveLength(9);
  });

  it("says so when there are no zones", () => {
    setup({ zones: [] });
    expect(screen.getByText("No zones to show.")).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});

describe("openSummary", () => {
  it("lists only non-zero severities", () => {
    expect(openSummary(undefined)).toBe("");
    expect(openSummary({ critical: 0, warning: 0, info: 0 })).toBe("");
    expect(openSummary({ critical: 1, warning: 0, info: 3 })).toBe("1 critical, 3 info");
  });
});
