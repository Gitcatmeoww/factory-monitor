import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Problem } from "../lib/model";
import { renderWithChakra } from "../test/render";
import { ProblemList } from "./ProblemList";

function problem(overrides: Partial<Problem> = {}): Problem {
  return {
    id: "alt-1",
    machineId: "m-1",
    machineName: "Press 1",
    zoneId: "z-1",
    zoneName: "Stamping",
    severity: "critical",
    message: "Hydraulic pressure low",
    timestamp: "2026-12-17T10:00:00Z",
    time: Date.parse("2026-12-17T10:00:00Z"),
    acknowledged: false,
    source: "api",
    issues: [],
    raw: null,
    ...overrides,
  };
}

const formatTime = () => "2 min ago";

function setup(props: Partial<Parameters<typeof ProblemList>[0]> = {}) {
  const onAcknowledge = vi.fn();
  renderWithChakra(
    <ProblemList
      problems={[problem()]}
      now={0}
      formatTime={formatTime}
      onAcknowledge={onAcknowledge}
      pendingIds={new Set()}
      {...props}
    />,
  );
  return { onAcknowledge, user: userEvent.setup() };
}

describe("ProblemList", () => {
  it("renders rows in the given order with severity word, machine, zone and time", () => {
    setup({
      problems: [
        problem({ id: "a", severity: "info", machineName: "Arm 3" }),
        problem({ id: "b", severity: "critical", machineName: "Press 1" }),
      ],
    });
    const rows = screen.getAllByTestId("problem-row");
    expect(rows.map((r) => r.dataset.severity)).toEqual(["info", "critical"]);
    expect(within(rows[0]).getByText("Arm 3")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Info")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Critical")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Stamping")).toBeInTheDocument();
    expect(within(rows[1]).getByText("2 min ago")).toBeInTheDocument();
  });

  it("shows acknowledged problems dimmed with a tag and no button", () => {
    setup({ problems: [problem({ acknowledged: true })] });
    const row = screen.getByTestId("problem-row");
    expect(row).toHaveAttribute("data-acknowledged", "true");
    expect(row).toHaveStyle({ opacity: "0.65" });
    expect(within(row).getByText("Acknowledged")).toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: /^Acknowledge/ })).not.toBeInTheDocument();
  });

  it("disables the button and says Acknowledging… while pending", () => {
    setup({ pendingIds: new Set(["alt-1"]) });
    const button = screen.getByRole("button", { name: "Acknowledge Press 1: Hydraulic pressure low" });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent("Acknowledging…");
  });

  it("calls onAcknowledge with the id and does not toggle expansion", async () => {
    const { onAcknowledge, user } = setup({ renderDetail: () => <p>Detail here</p> });
    await user.click(screen.getByRole("button", { name: /^Acknowledge Press 1/ }));
    expect(onAcknowledge).toHaveBeenCalledWith("alt-1");
    expect(onAcknowledge).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Detail here")).not.toBeInTheDocument();
  });

  it("expands one row at a time to show renderDetail", async () => {
    const { user } = setup({
      problems: [problem({ id: "a", machineName: "Press 1" }), problem({ id: "b", machineName: "Arm 3" })],
      renderDetail: (p) => <p>Detail for {p.machineName}</p>,
    });
    const [first, second] = screen
      .getAllByRole("button", { expanded: false })
      .filter((b) => !/raw data/i.test(b.textContent ?? ""));
    await user.click(first);
    expect(first).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Detail for Press 1")).toBeInTheDocument();

    await user.click(second);
    expect(screen.queryByText("Detail for Press 1")).not.toBeInTheDocument();
    expect(screen.getByText("Detail for Arm 3")).toBeInTheDocument();

    await user.click(second);
    expect(screen.queryByText("Detail for Arm 3")).not.toBeInTheDocument();
  });

  it("has no expand toggle in compact mode", () => {
    setup({ compact: true, renderDetail: () => <p>Detail</p> });
    expect(screen.queryByRole("button", { expanded: false })).not.toBeInTheDocument();
  });

  it("shows a Data issue tag listing each issue in plain words, and a Live tag", () => {
    setup({
      problems: [problem({ source: "live", issues: ["missing_machine_name", "invalid_time"] })],
    });
    const tag = screen.getByText("Data issue");
    expect(tag.closest("[title]")).toHaveAttribute(
      "title",
      "Machine name missing in alert; taken from machine list\nAlert time is invalid",
    );
    expect(screen.getByText("Live")).toBeInTheDocument();
  });

  it("renders an empty list without rows or errors", () => {
    setup({ problems: [] });
    expect(screen.getByRole("list")).toBeInTheDocument();
    expect(screen.queryAllByTestId("problem-row")).toHaveLength(0);
  });
});
