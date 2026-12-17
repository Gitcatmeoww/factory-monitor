import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Reading } from "../lib/model";
import { renderWithChakra } from "../test/render";
import { ReadingGauges } from "./ReadingGauges";

const readings: Reading[] = [
  { key: "temperature", label: "Temperature", value: 95.2, unit: "°C", min: 20, max: 80, status: "high" },
  { key: "throughput", label: "Throughput", value: 3, unit: "units/hr", min: 10, max: 60, status: "low" },
  { key: "vibration", label: "Vibration", value: 1.2, unit: "mm/s", min: 0, max: 5, status: "normal" },
];

function rowOf(label: string) {
  return screen.getByRole("meter", { name: label }).closest("[data-status]") as HTMLElement;
}

describe("ReadingGauges", () => {
  it("renders one meter per reading, described in words for screen readers", () => {
    renderWithChakra(<ReadingGauges readings={readings} />);
    expect(screen.getAllByRole("meter")).toHaveLength(3);
    const temp = screen.getByRole("meter", { name: "Temperature" });
    expect(temp).toHaveAttribute("aria-valuenow", "95.2");
    expect(temp).toHaveAttribute("aria-valuetext", "95.2 °C, high (normal 20–80 °C)");
    expect(screen.getByRole("meter", { name: "Vibration" })).toHaveAttribute(
      "aria-valuetext",
      "1.2 mm/s (normal 0–5 mm/s)",
    );
  });

  it("shows the value, the range ends and High/Low as text, not colour alone", () => {
    renderWithChakra(<ReadingGauges readings={readings} />);
    const temp = rowOf("Temperature");
    expect(temp).toHaveAttribute("data-status", "high");
    expect(temp).toHaveTextContent("95.2");
    expect(temp).toHaveTextContent("20");
    expect(temp).toHaveTextContent("80");
    expect(temp).toHaveTextContent("High");
    expect(rowOf("Throughput")).toHaveTextContent("Low");
    expect(rowOf("Vibration")).not.toHaveTextContent(/High|Low|expected/);
  });

  it("explains a below-range value that is not flagged (machine stopped)", () => {
    renderWithChakra(
      <ReadingGauges
        readings={[{ key: "throughput", label: "Throughput", value: 0, unit: "units/h", min: 20, max: 60, status: "normal" }]}
      />,
    );
    expect(rowOf("Throughput")).toHaveTextContent("expected, stopped");
  });
});
