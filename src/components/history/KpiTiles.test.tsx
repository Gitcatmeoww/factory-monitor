import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithChakra } from "../../test/render";
import { availabilityTone, formatPercent, KpiTiles } from "./KpiTiles";

const base = { availability: 0.873, stops: 5, faultStops: 2, totalAlerts: 14, skippedAlerts: 0 };

describe("KpiTiles", () => {
  it("formats availability, stops, alerts and machines running", () => {
    renderWithChakra(<KpiTiles history={base} running={7} total={9} />);
    expect(within(screen.getByTestId("kpi-Availability")).getByText("87%")).toHaveAttribute("data-tone", "ok");
    expect(within(screen.getByTestId("kpi-Stops")).getByText("5")).toBeInTheDocument();
    expect(screen.getByText("2 from faults")).toBeInTheDocument();
    expect(within(screen.getByTestId("kpi-Alerts")).getByText("14")).toBeInTheDocument();
    expect(screen.queryByText(/skipped/)).not.toBeInTheDocument();
    expect(screen.getByText("7/9")).toBeInTheDocument();
  });

  it("shows a dash when availability is unknown and notes skipped alerts", () => {
    renderWithChakra(<KpiTiles history={{ ...base, availability: null, skippedAlerts: 1 }} running={0} total={0} />);
    expect(within(screen.getByTestId("kpi-Availability")).getByText("—")).toHaveAttribute("data-tone", "none");
    expect(screen.getByText("1 skipped: bad timestamp")).toBeInTheDocument();
  });
});

describe("availability formatting", () => {
  it("rounds to a whole percent", () => {
    expect(formatPercent(0.873)).toBe("87%");
    expect(formatPercent(1)).toBe("100%");
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(null)).toBe("—");
  });

  it("uses tone thresholds at 85% and 60%", () => {
    expect(availabilityTone(0.85)).toBe("ok");
    expect(availabilityTone(0.849)).toBe("warning");
    expect(availabilityTone(0.6)).toBe("warning");
    expect(availabilityTone(0.599)).toBe("critical");
    expect(availabilityTone(null)).toBe("none");
  });
});
