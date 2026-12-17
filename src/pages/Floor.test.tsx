// Page-level tests for the live floor: the real App, routes and providers against the real MSW
// handlers (src/mocks/handlers.ts + data/*.json). Expectations come from the mock data:
//   critical: Box Press #1 (alt-001), Spot Welder #2 (alt-002) -> "Needs someone now"
//   warning:  Arc Welder #1 (alt-003)                          -> "Warnings"

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanupApp, renderApp, waitForFloor } from "../test/app";

vi.mock("../mocks/websocket", async () => (await import("../test/app")).fakeWebSocketModule());

afterEach(cleanupApp);

const band = (name: string) => screen.getByRole("region", { name });
const queryBand = (name: string) => screen.queryByRole("region", { name });
const rowNames = (name: string) =>
  within(band(name))
    .getAllByTestId("faulty-row")
    .map((r) => r.getAttribute("data-machine"));
const allRowIds = () => screen.getAllByTestId("faulty-row").map((r) => r.getAttribute("data-machine"));
const zoneChip = (name: RegExp) => within(screen.getByLabelText("Filter by zone")).getByRole("button", { name });

describe("Floor page", () => {
  it("lists critical machines under 'Needs someone now' and the warning under 'Warnings'", async () => {
    await renderApp("/");
    await waitForFloor();

    expect(rowNames("Needs someone now").sort()).toEqual(["press-01", "welder-02"]);
    expect(rowNames("Warnings")).toContain("welder-01");
    expect(rowNames("Warnings")).not.toContain("welder-02"); // a machine appears once, in its worst band
    expect(screen.getByRole("link", { name: "Live floor" })).toHaveAttribute("aria-current", "page");
  });

  it("filters the list by zone chip and clears it on a second click", async () => {
    const user = userEvent.setup();
    await renderApp("/");
    await waitForFloor();

    await user.click(zoneChip(/Welding Bay/));
    expect(zoneChip(/Welding Bay/)).toHaveAttribute("aria-pressed", "true");
    expect(allRowIds()).not.toContain("press-01");
    expect(allRowIds()).toEqual(expect.arrayContaining(["welder-02", "welder-01"]));
    expect(window.location.search).toBe("?zone=welding");

    await user.click(zoneChip(/Welding Bay/));
    expect(zoneChip(/Welding Bay/)).toHaveAttribute("aria-pressed", "false");
    expect(allRowIds()).toContain("press-01");
    expect(window.location.search).toBe("");
  });

  it("filters the list from the floor plan, and the chip reflects it", async () => {
    const user = userEvent.setup();
    await renderApp("/");
    await waitForFloor();

    await user.click(screen.getByRole("button", { name: "Filter list to Welding Bay" }));
    expect(allRowIds()).not.toContain("press-01");
    expect(allRowIds()).toContain("welder-02");
    expect(zoneChip(/Welding Bay/)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Filter list to Welding Bay" })).toHaveAttribute("aria-pressed", "true");

    // "All zones" resets both
    await user.click(zoneChip(/All zones/));
    expect(allRowIds()).toContain("press-01");
    expect(screen.getByRole("button", { name: "Filter list to Welding Bay" })).toHaveAttribute("aria-pressed", "false");
  });

  it("opens the machine panel from a row with problems, live readings and what to check, and closes it", async () => {
    const user = userEvent.setup();
    await renderApp("/");
    await waitForFloor();

    await user.click(screen.getByRole("button", { name: "Open details for Spot Welder #2" }));
    const panel = await screen.findByRole("dialog", { name: /Spot Welder #2/ });
    expect(within(panel).getAllByText(/overheating detected/).length).toBeGreaterThan(0); // alt-002
    expect(within(panel).getAllByText(/Electrode wear/).length).toBeGreaterThan(0); // alt-004 (machine_name quirk)
    expect(within(panel).getAllByRole("meter").length).toBeGreaterThan(0);
    expect(within(panel).getByLabelText("What to check")).toBeInTheDocument();
    expect(window.location.search).toBe("?machine=welder-02");

    await user.click(within(panel).getByRole("button", { name: /close/i }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(window.location.search).toBe("");
  });

  it("opens the same panel from a machine on the floor plan", async () => {
    const user = userEvent.setup();
    await renderApp("/");
    await waitForFloor();

    await user.click(screen.getByRole("button", { name: /^Box Press #1: .*Show details$/ }));
    const panel = await screen.findByRole("dialog", { name: /Box Press #1/ });
    expect(within(panel).getAllByText(/Hydraulic pressure/).length).toBeGreaterThan(0);
  });

  it("acknowledging moves a machine from Warnings to Being handled and posts to the API", async () => {
    const user = userEvent.setup();
    const { fetchMock } = await renderApp("/");
    await waitForFloor();

    await user.click(
      within(band("Warnings")).getByRole("button", { name: /^Acknowledge Arc Welder #1: Vibration levels/ }),
    );

    // Optimistic: leaves Warnings before the server round-trip settles.
    await waitFor(() => {
      const warnings = queryBand("Warnings");
      expect(warnings ? within(warnings).queryAllByTestId("faulty-row").map((r) => r.dataset.machine) : []).not.toContain(
        "welder-01",
      );
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/alerts/alt-003/acknowledge", { method: "POST" });

    const handledToggle = screen.getByRole("button", { name: /Being handled · \d+/ });
    await user.click(handledToggle);
    const handled = document.getElementById("being-handled")!;
    expect(within(handled).getByText("Arc Welder #1")).toBeInTheDocument();
    expect(within(handled).getAllByText("Acknowledged").length).toBeGreaterThan(0);

    // Still acknowledged after the alerts refetch the mutation triggers (server stored it).
    await waitFor(() => expect(fetchMock.mock.calls.filter(([u]) => u === "/api/alerts").length).toBeGreaterThan(1));
    expect(within(document.getElementById("being-handled")!).getByText("Arc Welder #1")).toBeInTheDocument();
  });

  describe("deep links", () => {
    it("?machine= opens that machine's panel on load", async () => {
      await renderApp("/?machine=welder-02");
      expect(await screen.findByRole("dialog", { name: /Spot Welder #2/ })).toBeInTheDocument();
    });

    it("?zone= on load starts filtered", async () => {
      await renderApp("/?zone=welding");
      await waitForFloor();
      expect(allRowIds()).not.toContain("press-01");
      expect(zoneChip(/Welding Bay/)).toHaveAttribute("aria-pressed", "true");
    });

    it("an old /alerts?zone= link redirects to the floor and keeps the filter", async () => {
      await renderApp("/alerts?zone=welding");
      await waitForFloor();
      expect(window.location.pathname).toBe("/");
      expect(window.location.search).toBe("?zone=welding");
      expect(allRowIds()).not.toContain("press-01");
    });

    it("an unknown machine id opens no panel", async () => {
      await renderApp("/?machine=does-not-exist");
      await waitForFloor();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("shows an error with a retry when the API is down", async () => {
    await renderApp("/", { apiDown: true });
    // App retries once (retry: 1) before giving up, hence the longer timeout.
    expect(await screen.findByRole("button", { name: "Retry" }, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.queryByTestId("faulty-row")).not.toBeInTheDocument();
  });
});
