import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { HourBucket } from "../../lib/history.types";
import { renderWithChakra } from "../../test/render";
import { AlertsPerHour, niceMax } from "./AlertsPerHour";

const H = 3_600_000;
const T0 = Date.UTC(2026, 11, 17, 8);
const bucket = (i: number, critical: number, warning: number, info: number): HourBucket => ({
  hourStart: T0 + i * H,
  counts: { critical, warning, info },
});

describe("AlertsPerHour", () => {
  it("draws one bar per hour with its total above and hour labels below", () => {
    renderWithChakra(<AlertsPerHour buckets={[bucket(0, 1, 2, 0), bucket(1, 0, 0, 0), bucket(2, 0, 0, 4)]} />);
    expect(screen.getAllByTestId("hour-bar")).toHaveLength(3);
    expect(screen.getAllByTestId("bar-count").map((c) => c.textContent)).toEqual(["3", "4"]);
    expect(screen.getByText("08:00")).toBeInTheDocument();
    expect(screen.getByText("10:00")).toBeInTheDocument();
    for (const word of ["Critical", "Warning", "Info"]) expect(screen.getByText(word)).toBeInTheDocument();
  });

  it("stacks only non-zero severities, critical first", () => {
    const { container } = renderWithChakra(<AlertsPerHour buckets={[bucket(0, 1, 3, 0)]} />);
    const parts = [...container.querySelectorAll("[data-severity]")] as HTMLElement[];
    expect(parts.map((p) => p.dataset.severity)).toEqual(["critical", "warning"]);
    expect(parts[0].style.height).toBe("25%");
  });

  it("summarises every hour for screen readers", () => {
    renderWithChakra(<AlertsPerHour buckets={[bucket(0, 1, 2, 0), bucket(1, 0, 0, 0)]} />);
    expect(
      screen.getByRole("img", { name: "Alerts per hour, UTC: 08:00 3 (1 critical, 2 warning); 09:00 0" }),
    ).toBeInTheDocument();
  });

  it("shows an empty state when no hour has alerts", () => {
    renderWithChakra(<AlertsPerHour buckets={[bucket(0, 0, 0, 0)]} />);
    expect(screen.getByText("No alerts in this window.")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("shows an empty state with no buckets at all", () => {
    renderWithChakra(<AlertsPerHour buckets={[]} />);
    expect(screen.getByText("No alerts in this window.")).toBeInTheDocument();
  });
});

describe("niceMax", () => {
  it("rounds the axis up to 1/2/5 × 10^n", () => {
    expect([0, 1, 3, 7, 10, 11, 43].map(niceMax)).toEqual([1, 1, 5, 10, 10, 20, 50]);
  });
});
