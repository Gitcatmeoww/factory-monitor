import { describe, expect, it } from "vitest";
import { splitBySeen } from "./hold";

const items = [{ id: "a" }, { id: "b" }, { id: "c" }];

describe("splitBySeen", () => {
  it("keeps seen items in order and holds back the rest", () => {
    expect(splitBySeen(items, new Set(["a", "c"]))).toEqual({ shown: [{ id: "a" }, { id: "c" }], fresh: [{ id: "b" }] });
  });

  it("everything is fresh when nothing was seen", () => {
    expect(splitBySeen(items, new Set()).shown).toEqual([]);
  });

  it("seen ids that disappeared are simply absent", () => {
    expect(splitBySeen([{ id: "a" }], new Set(["a", "gone"]))).toEqual({ shown: [{ id: "a" }], fresh: [] });
  });

  it("handles an empty list", () => {
    expect(splitBySeen([], new Set(["a"]))).toEqual({ shown: [], fresh: [] });
  });
});
