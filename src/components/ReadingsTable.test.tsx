import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Reading } from "../lib/model";
import { renderWithChakra } from "../test/render";
import { ReadingsTable } from "./ReadingsTable";

const readings: Reading[] = [
  { key: "temperature", label: "Temperature", value: 95.2, unit: "°C", min: 20, max: 80, status: "high" },
  { key: "throughput", label: "Throughput", value: 3, unit: "units/hr", min: 10, max: 60, status: "low" },
  { key: "vibration", label: "Vibration", value: 1.2, unit: "mm/s", min: 0, max: 5, status: "normal" },
];

function row(label: string) {
  return screen.getByText(label).closest("tr") as HTMLElement;
}

describe("ReadingsTable", () => {
  it("shows value, unit, range and status in words", () => {
    renderWithChakra(<ReadingsTable readings={readings} />);
    const temp = row("Temperature");
    expect(within(temp).getByText("95.2 °C")).toBeInTheDocument();
    expect(within(temp).getByText("20–80 °C")).toBeInTheDocument();
    expect(temp).toHaveTextContent("High");
    expect(row("Throughput")).toHaveTextContent("Low");
    expect(within(row("Vibration")).getByText("Normal")).toBeInTheDocument();
  });
});
