import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Problem } from "../lib/model";
import { renderWithChakra } from "../test/render";
import { formatRaw, RawData } from "./RawData";
import { DATA_ISSUE_TEXT } from "./ProblemList";

function problem(overrides: Partial<Problem> = {}): Problem {
  return {
    id: "alt-1",
    machineId: "press-01",
    machineName: "Box Press #1",
    zoneId: "packaging",
    zoneName: "Packaging & Shipping",
    severity: "critical",
    message: "Hydraulic pressure exceeded safe limit",
    timestamp: "2025-09-14T10:25:00Z",
    time: Date.parse("2025-09-14T10:25:00Z"),
    acknowledged: false,
    source: "api",
    issues: [],
    raw: { id: "alt-1", machine_name: "Box Press #1", zoneId: "welding" },
    ...overrides,
  };
}

describe("RawData", () => {
  it("is collapsed by default", () => {
    renderWithChakra(<RawData problem={problem()} />);
    const button = screen.getByRole("button", { name: "Raw data" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(/machine_name/)).toBeNull();
  });

  it("expands to show the raw payload, source and received time", () => {
    renderWithChakra(<RawData problem={problem({ source: "live" })} />);
    const button = screen.getByRole("button", { name: "Raw data" });
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/"machine_name": "Box Press #1"/)).toBeTruthy();
    expect(screen.getByText(/Source: Live/)).toBeTruthy();
    expect(screen.getByText(/2025-09-14T10:25:00Z/)).toBeTruthy();
    expect(screen.queryByText("Corrections made")).toBeNull();
  });

  it("lists corrections when the alert had data issues", () => {
    renderWithChakra(
      <RawData problem={problem({ issues: ["missing_machine_name", "zone_mismatch"] })} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Raw data" }));
    expect(screen.getByText("Corrections made")).toBeTruthy();
    expect(screen.getByText(DATA_ISSUE_TEXT.missing_machine_name)).toBeTruthy();
    expect(screen.getByText(DATA_ISSUE_TEXT.zone_mismatch)).toBeTruthy();
  });

  it("collapses again on a second click", () => {
    renderWithChakra(<RawData problem={problem()} />);
    const button = screen.getByRole("button", { name: "Raw data" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(/machine_name/)).toBeNull();
  });
});

describe("formatRaw", () => {
  it("handles payloads JSON can't serialize", () => {
    const cyclic: Record<string, unknown> = { a: 1 };
    cyclic.self = cyclic;
    expect(formatRaw(cyclic)).toBe("[object Object]");
    expect(formatRaw(10n)).toBe("10");
    expect(formatRaw(undefined)).toBe("undefined");
    expect(formatRaw("text")).toBe('"text"');
  });
});
