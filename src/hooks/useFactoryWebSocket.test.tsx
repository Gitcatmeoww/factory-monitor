import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockWebSocket } from "../mocks/websocket";
import type { WebSocketMessage } from "../types";
import { useFactoryWebSocket } from "./useFactoryWebSocket";

let handlers: Array<(m: WebSocketMessage) => void> = [];
const message: WebSocketMessage = { type: "event", payload: { n: 1 } };

beforeEach(() => {
  handlers = [];
  vi.spyOn(mockWebSocket, "connect").mockImplementation(() => {});
  vi.spyOn(mockWebSocket, "disconnect").mockImplementation(() => {});
  vi.spyOn(mockWebSocket, "onMessage").mockImplementation((h) => {
    handlers.push(h);
    return () => {
      handlers = handlers.filter((x) => x !== h);
    };
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useFactoryWebSocket", () => {
  it("calls the latest callback after rerender (no stale closure)", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender, unmount } = renderHook(({ cb }) => useFactoryWebSocket(cb), {
      initialProps: { cb: first },
    });
    rerender({ cb: second });
    handlers.forEach((h) => h(message));

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(message);
    // subscribes once, not on every render
    expect(mockWebSocket.onMessage).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("disconnects only when the last subscriber unmounts", () => {
    const a = renderHook(() => useFactoryWebSocket(vi.fn()));
    const b = renderHook(() => useFactoryWebSocket(vi.fn()));
    expect(mockWebSocket.connect).toHaveBeenCalledTimes(2);
    expect(handlers).toHaveLength(2);

    a.unmount();
    expect(mockWebSocket.disconnect).not.toHaveBeenCalled();
    expect(handlers).toHaveLength(1);

    b.unmount();
    expect(mockWebSocket.disconnect).toHaveBeenCalledTimes(1);
    expect(handlers).toHaveLength(0);
  });
});
