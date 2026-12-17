import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { groupByMachine } from "../lib/groups";
import type { Problem } from "../lib/model";
import { renderWithChakra } from "../test/render";
import { MachineProblemList } from "./MachineProblemList";

let seq = 0;
function problem(overrides: Partial<Problem> = {}): Problem {
  seq += 1;
  return {
    id: `p-${seq}`,
    machineId: "press-1",
    machineName: "Press 1",
    zoneId: "z-1",
    zoneName: "Stamping",
    severity: "critical",
    message: `Problem ${seq}`,
    timestamp: "2026-12-17T10:00:00Z",
    time: Date.parse("2026-12-17T10:00:00Z") + seq,
    acknowledged: false,
    source: "api",
    issues: [],
    raw: null,
    ...overrides,
  };
}

const formatTime = () => "2 min ago";
const arm = { machineId: "arm-3", machineName: "Arm 3", zoneId: "z-2", zoneName: "Assembly" };

function setup(
  problems: Problem[],
  props: Partial<Parameters<typeof MachineProblemList>[0]> = {},
) {
  const { active, handled } = groupByMachine(problems);
  const onAcknowledge = vi.fn();
  renderWithChakra(
    <MachineProblemList
      groups={active}
      handled={handled}
      now={0}
      formatTime={formatTime}
      onAcknowledge={onAcknowledge}
      pendingIds={new Set()}
      {...props}
    />,
  );
  return { onAcknowledge, user: userEvent.setup(), active, handled };
}

const rows = () => screen.getAllByTestId("machine-row");

describe("MachineProblemList", () => {
  it("renders one row per machine in the given order with severity word, name and zone", () => {
    setup([problem({ ...arm, severity: "warning" }), problem({ severity: "critical" })]);
    expect(rows().map((r) => r.dataset.severity)).toEqual(["critical", "warning"]);
    expect(within(rows()[0]).getByText("Critical")).toBeInTheDocument();
    expect(within(rows()[0]).getByText("Press 1")).toBeInTheDocument();
    expect(within(rows()[0]).getByText("Stamping")).toBeInTheDocument();
  });

  it("keeps caller order rather than re-sorting", () => {
    const { active, handled } = groupByMachine([
      problem({ ...arm, severity: "warning" }),
      problem({ severity: "critical" }),
    ]);
    renderWithChakra(
      <MachineProblemList
        groups={[...active].reverse()}
        handled={handled}
        now={0}
        formatTime={formatTime}
        onAcknowledge={vi.fn()}
        pendingIds={new Set()}
      />,
    );
    expect(rows().map((r) => within(r).getByText(/Arm 3|Press 1/).textContent)).toEqual([
      "Arm 3",
      "Press 1",
    ]);
  });

  it("summarises open counts and shows the newest message", () => {
    setup([
      problem({ severity: "critical", message: "Old one", time: 1 }),
      problem({ severity: "warning", message: "Newest one", time: 5 }),
      problem({ severity: "warning", acknowledged: true, time: 9 }),
    ]);
    expect(within(rows()[0]).getByTestId("machine-summary")).toHaveTextContent(
      "1 critical · 1 warning",
    );
    expect(within(rows()[0]).getByText("Newest one")).toBeInTheDocument();
  });

  it("single open problem: row Acknowledge calls with its id", async () => {
    const p = problem({ message: "Pressure low" });
    const { onAcknowledge, user } = setup([p]);
    await user.click(screen.getByRole("button", { name: "Acknowledge Press 1: Pressure low" }));
    expect(onAcknowledge).toHaveBeenCalledExactlyOnceWith(p.id);
    expect(screen.queryByRole("button", { name: /Acknowledge all/ })).not.toBeInTheDocument();
  });

  it("several open problems: Acknowledge all calls for each open id", async () => {
    const a = problem();
    const b = problem({ severity: "warning" });
    const done = problem({ acknowledged: true });
    const { onAcknowledge, user } = setup([a, b, done]);
    await user.click(screen.getByRole("button", { name: "Acknowledge all (2)" }));
    expect(onAcknowledge).toHaveBeenCalledTimes(2);
    expect(onAcknowledge).toHaveBeenCalledWith(a.id);
    expect(onAcknowledge).toHaveBeenCalledWith(b.id);
  });

  it("expands in place to show machine detail and each problem, one machine at a time", async () => {
    const a = problem({ message: "Pressure low", source: "live", issues: ["invalid_time"] });
    const b = problem({ severity: "warning", message: "Oil temp" });
    const c = problem({ acknowledged: true, message: "Old fault" });
    const d = problem({ ...arm, message: "Gripper slip" });
    const { user, onAcknowledge } = setup([a, b, c, d], {
      renderDetail: (g) => <p>Readings for {g.machineName}</p>,
    });

    const toggle = screen.getByRole("button", { name: "Show details for Press 1" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const region = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    expect(within(region).getByText("Readings for Press 1")).toBeInTheDocument();

    const lines = within(region).getAllByTestId("machine-problem-row");
    expect(lines.map((l) => l.dataset.acknowledged)).toEqual(["false", "false", "true"]);
    expect(within(lines[0]).getByText("Live")).toBeInTheDocument();
    expect(within(lines[0]).getByText("Data issue")).toHaveAttribute(
      "title",
      "Alert time is invalid",
    );
    expect(within(lines[2]).getByText("Acknowledged")).toBeInTheDocument();

    await user.click(within(lines[1]).getByRole("button", { name: "Acknowledge Press 1: Oil temp" }));
    expect(onAcknowledge).toHaveBeenCalledExactlyOnceWith(b.id);

    await user.click(screen.getByRole("button", { name: "Show details for Arm 3" }));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Readings for Press 1")).not.toBeInTheDocument();
    expect(screen.getByText("Readings for Arm 3")).toBeInTheDocument();
  });

  it("disables pending acknowledgements", () => {
    const a = problem({ message: "Pressure low" });
    const b = problem({ ...arm });
    const c = problem({ ...arm });
    setup([a, b, c], { pendingIds: new Set([a.id, b.id, c.id]) });
    const single = screen.getByRole("button", { name: "Acknowledge Press 1: Pressure low" });
    expect(single).toBeDisabled();
    expect(single).toHaveTextContent("Acknowledging…");
    expect(screen.getByRole("button", { name: "Acknowledging…" })).toBeDisabled(); // Arm 3, Acknowledge all
  });

  it("Acknowledge all skips ids already pending", async () => {
    const a = problem();
    const b = problem();
    const { onAcknowledge, user } = setup([a, b], { pendingIds: new Set([a.id]) });
    await user.click(screen.getByRole("button", { name: "Acknowledge all (2)" }));
    expect(onAcknowledge).toHaveBeenCalledExactlyOnceWith(b.id);
  });

  it("collapses fully acknowledged machines into a handled section", async () => {
    const { user } = setup([
      problem(),
      problem({ ...arm, acknowledged: true }),
      problem({ machineId: "x", machineName: "Lathe", acknowledged: true }),
    ]);
    expect(rows()).toHaveLength(1);
    const toggle = screen.getByRole("button", { name: /Acknowledged \(2 machines\)/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryAllByTestId("handled-machine-row")).toHaveLength(0);
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const handledRows = screen.getAllByTestId("handled-machine-row");
    expect(handledRows.map((r) => within(r).getByText(/Arm 3|Lathe/).textContent)).toEqual([
      "Arm 3",
      "Lathe",
    ]);
  });

  it("with limit shows only the first N groups and no handled section", () => {
    setup(
      [
        problem(),
        problem({ ...arm, severity: "warning" }),
        problem({ machineId: "x", machineName: "Lathe", severity: "info" }),
        problem({ machineId: "y", machineName: "Drill", acknowledged: true }),
      ],
      { limit: 2 },
    );
    expect(rows()).toHaveLength(2);
    expect(screen.queryByText("Lathe")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Acknowledged \(/ })).not.toBeInTheDocument();
  });

  it("marks machines with problems new since last look", async () => {
    const fresh = problem({ ...arm, message: "Fresh" });
    const { user } = setup([problem(), fresh], { highlightIds: new Set([fresh.id]) });
    const [press, armRow] = rows();
    expect(within(press).queryByText("New")).not.toBeInTheDocument();
    expect(within(armRow).getByText("New")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show details for Arm 3" }));
    const line = within(armRow).getByTestId("machine-problem-row");
    expect(within(line).getByText("New")).toBeInTheDocument();
  });
});
