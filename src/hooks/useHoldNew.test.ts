import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useHoldNew } from "./useHoldNew";

type Item = { id: string };
const ids = (xs: Item[]) => xs.map((x) => x.id);

describe("useHoldNew", () => {
  it("shows everything present at first load, holds later arrivals", () => {
    const { result, rerender } = renderHook(({ items, ready }) => useHoldNew<Item>(items, ready), {
      initialProps: { items: [{ id: "a" }, { id: "b" }], ready: true },
    });
    expect(ids(result.current.shown)).toEqual(["a", "b"]);

    rerender({ items: [{ id: "new" }, { id: "a" }, { id: "b" }], ready: true });
    expect(ids(result.current.shown)).toEqual(["a", "b"]);
    expect(ids(result.current.fresh)).toEqual(["new"]);

    act(() => result.current.reveal());
    expect(ids(result.current.shown)).toEqual(["new", "a", "b"]);
    expect(result.current.fresh).toEqual([]);
    expect([...result.current.recent]).toEqual(["new"]);
  });

  it("shows new items straight away when the screen was empty", () => {
    const { result, rerender } = renderHook(({ items }) => useHoldNew<Item>(items, true), {
      initialProps: { items: [] as Item[] },
    });
    rerender({ items: [{ id: "x" }] });
    expect(ids(result.current.shown)).toEqual(["x"]);
  });

  it("before data is ready, nothing is held", () => {
    const { result } = renderHook(() => useHoldNew<Item>([{ id: "a" }], false));
    expect(ids(result.current.shown)).toEqual(["a"]);
  });
});
