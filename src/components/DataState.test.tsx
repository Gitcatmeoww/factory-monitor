import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithChakra } from "../test/render";
import { DataState } from "./DataState";

const base = {
  what: "problems",
  isLoading: false,
  error: null,
  data: undefined as string[] | undefined,
  isEmpty: (d: string[]) => d.length === 0,
  children: (d: string[]) => <ul>{d.map((x) => <li key={x}>{x}</li>)}</ul>,
};

describe("DataState", () => {
  it("shows a loading status", () => {
    renderWithChakra(<DataState {...base} isLoading />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading problems…");
  });

  it("shows an error with a retry button that calls onRetry", async () => {
    const onRetry = vi.fn();
    renderWithChakra(<DataState {...base} error={new Error("boom")} onRetry={onRetry} />);
    expect(screen.getByText("Couldn't load problems.")).toBeInTheDocument();
    expect(screen.getByText("Check the connection, then retry.")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows no retry button when onRetry is not given", () => {
    renderWithChakra(<DataState {...base} error={new Error("boom")} />);
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("shows the default empty message and the hint", () => {
    renderWithChakra(<DataState {...base} data={[]} emptyHint="New problems appear here." />);
    expect(screen.getByText("No problems right now")).toBeInTheDocument();
    expect(screen.getByText("New problems appear here.")).toBeInTheDocument();
  });

  it("uses a custom empty message", () => {
    renderWithChakra(<DataState {...base} data={[]} emptyMessage="All clear" />);
    expect(screen.getByText("All clear")).toBeInTheDocument();
  });

  it("renders children with data", () => {
    renderWithChakra(<DataState {...base} data={["a", "b"]} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("keeps showing data when a background refetch fails", () => {
    renderWithChakra(<DataState {...base} data={["a"]} error={new Error("boom")} />);
    expect(screen.getByText("a")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load problems.")).not.toBeInTheDocument();
  });
});
