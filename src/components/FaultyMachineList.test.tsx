import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { bandMachines } from "../lib/bands";
import type { Problem } from "../lib/model";
import { renderWithChakra } from "../test/render";
import type { Machine } from "../types";
import { FaultyMachineList, type FaultyMachineListProps } from "./FaultyMachineList";

let seq = 0;
function problem(overrides: Partial<Problem> = {}): Problem {
  seq += 1;
  return {
    id: `p-${seq}`,
    machineId: "m-1",
    machineName: "Machine 1",
    zoneId: "z-1",
    zoneName: "Zone 1",
    severity: "warning",
    message: `Problem ${seq}`,
    timestamp: "2025-09-14T10:00:00Z",
    time: Date.parse("2025-09-14T10:00:00Z") + seq,
    acknowledged: false,
    source: "api",
    issues: [],
    raw: null,
    ...overrides,
  };
}

function machine(id: string, overrides: Partial<Machine> = {}): Machine {
  return {
    id,
    name: `Machine ${id}`,
    type: "press",
    zoneId: "z-1",
    status: "running",
    telemetry: { temperature: 50, vibration: 1, throughput: 10, powerDraw: 5 },
    lastUpdated: "2025-09-14T10:00:00Z",
    ...overrides,
  };
}

function setup(machines: Machine[], problems: Problem[], props: Partial<FaultyMachineListProps> = {}) {
  const onAcknowledge = vi.fn();
  const onSelect = vi.fn();
  renderWithChakra(
    <FaultyMachineList
      bands={bandMachines(machines, problems)}
      now={0}
      formatTime={() => "2 min ago"}
      onAcknowledge={onAcknowledge}
      pendingIds={new Set()}
      onSelect={onSelect}
      zoneName={(id) => `Zone ${id}`}
      {...props}
    />,
  );
  return { onAcknowledge, onSelect, user: userEvent.setup() };
}

const rows = () => screen.queryAllByTestId("faulty-row");
const row = (id: string) => rows().find((r) => r.dataset.machine === id) as HTMLElement;

describe("FaultyMachineList", () => {
  it("shows the three sections with counts", async () => {
    const { user } = setup(
      [machine("a", { status: "error" }), machine("b"), machine("c")],
      [
        problem({ machineId: "a", severity: "critical" }),
        problem({ machineId: "b" }),
        problem({ machineId: "c", acknowledged: true }),
      ],
    );
    expect(screen.getByRole("heading", { name: "Needs someone now · 1" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Warnings · 1" })).toBeInTheDocument();
    const handledToggle = screen.getByRole("button", { name: /Being handled · 1/ });
    expect(handledToggle).toHaveAttribute("aria-expanded", "false");
    expect(rows().map((r) => r.dataset.band)).toEqual(["now", "warnings"]);

    await user.click(handledToggle);
    expect(handledToggle).toHaveAttribute("aria-expanded", "true");
    const handledRow = row("c");
    expect(handledRow.dataset.band).toBe("handled");
    expect(within(handledRow).getByText("Acknowledged")).toBeInTheDocument();
    expect(within(handledRow).queryByRole("button", { name: /^Acknowledge/ })).toBeNull();
  });

  it("shows the row's name, zone, summary, headline and time", () => {
    setup(
      [machine("a", { status: "error" })],
      [problem({ machineId: "a", severity: "critical", message: "Hot" }), problem({ machineId: "a", message: "Old", time: 1 })],
    );
    const r = row("a");
    expect(within(r).getByText("Machine a")).toBeInTheDocument();
    expect(within(r).getByText("Zone z-1")).toBeInTheDocument();
    expect(within(r).getByText("Critical")).toBeInTheDocument();
    expect(within(r).getByText("Stopped")).toBeInTheDocument();
    expect(within(r).getByTestId("faulty-summary")).toHaveTextContent("1 critical · 1 warning");
    expect(within(r).getByText("Hot")).toBeInTheDocument();
    expect(within(r).getByText("2 min ago")).toBeInTheDocument();
  });

  it("caps warnings and toggles Show more / Show fewer", async () => {
    const ms = ["a", "b", "c", "d"].map((id) => machine(id));
    const { user } = setup(ms, ms.map((m) => problem({ machineId: m.id })), { warningLimit: 2 });
    expect(screen.getByRole("heading", { name: "Warnings · 4" })).toBeInTheDocument();
    expect(rows()).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Show 2 more" }));
    expect(rows()).toHaveLength(4);
    await user.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(rows()).toHaveLength(2);
  });

  it("never caps the now band", () => {
    const ms = ["a", "b", "c"].map((id) => machine(id));
    setup(ms, ms.map((m) => problem({ machineId: m.id, severity: "critical" })), { warningLimit: 1 });
    expect(rows()).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /Show .* more/ })).toBeNull();
  });

  it("row click selects the machine; selected row is marked", async () => {
    const { user, onSelect } = setup([machine("a")], [problem({ machineId: "a" })], { selectedId: "a" });
    await user.click(screen.getByRole("button", { name: "Open details for Machine a" }));
    expect(onSelect).toHaveBeenCalledWith("a");
    expect(row("a")).toHaveAttribute("aria-current", "true");
  });

  it("acknowledges a single problem without selecting the row", async () => {
    const p = problem({ machineId: "a", message: "Vibration" });
    const { user, onAcknowledge, onSelect } = setup([machine("a")], [p]);
    await user.click(screen.getByRole("button", { name: "Acknowledge Machine a: Vibration" }));
    expect(onAcknowledge).toHaveBeenCalledWith(p.id);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("acknowledges all open problems, skipping pending ones", async () => {
    const ps = [problem({ machineId: "a" }), problem({ machineId: "a" }), problem({ machineId: "a" })];
    const { user, onAcknowledge } = setup([machine("a")], ps, { pendingIds: new Set([ps[0].id]) });
    await user.click(screen.getByRole("button", { name: "Acknowledge all (3)" }));
    expect(onAcknowledge.mock.calls.map((c) => c[0]).sort()).toEqual([ps[1].id, ps[2].id].sort());
  });

  it("disables the button while acknowledging", () => {
    const p = problem({ machineId: "a" });
    setup([machine("a")], [p], { pendingIds: new Set([p.id]) });
    expect(screen.getByRole("button", { name: "Acknowledging…" })).toBeDisabled();
  });

  it("shows a calm message when nothing needs attention, keeping handled", () => {
    setup([machine("a")], [problem({ machineId: "a", acknowledged: true })]);
    expect(screen.getByText("No machines need attention.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Being handled · 1/ })).toBeInTheDocument();
  });

  it("shows the calm message alone when there is nothing at all", () => {
    setup([], []);
    expect(screen.getByText("No machines need attention.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Being handled/ })).toBeNull();
  });

  it("stopped with no alert shows Stopped and no acknowledge button", () => {
    setup([machine("a", { status: "error" })], []);
    const r = row("a");
    expect(r.dataset.band).toBe("now");
    expect(within(r).getByText("Stopped")).toBeInTheDocument();
    expect(within(r).getByText("Stopped — no alert raised")).toBeInTheDocument();
    expect(within(r).queryByRole("button", { name: /Acknowledg/ })).toBeNull();
  });

  it("tags rows with new problems", () => {
    const p = problem({ machineId: "a" });
    setup([machine("a"), machine("b")], [p, problem({ machineId: "b" })], { highlightIds: new Set([p.id]) });
    expect(within(row("a")).getByText("New")).toBeInTheDocument();
    expect(within(row("b")).queryByText("New")).toBeNull();
  });
});
