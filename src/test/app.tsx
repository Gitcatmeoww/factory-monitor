// Page-level test harness: renders the real <App /> (routes, providers, nav) against the real
// MSW request handlers, with no network and no live feed.
//
// - fetch is stubbed to resolve each request through src/mocks/handlers.ts (msw's getResponse),
//   so tests exercise the same API contract the browser demo uses.
// - Modules are reset per render, so App's module-level QueryClient and the handlers' in-memory
//   alert store start fresh in every test (acknowledging in one test can't leak into the next).
// - The test file must vi.mock("../mocks/websocket") itself (vi.mock is only hoisted in the
//   file that calls it); see `fakeWebSocketModule` below.

import { render, screen, waitFor } from "@testing-library/react";
import { getResponse } from "msw";
import { expect, vi } from "vitest";


/** Factory for vi.mock("../mocks/websocket"): a socket that never pushes anything. */
export function fakeWebSocketModule() {
  const socket = { connect: () => {}, disconnect: () => {}, onMessage: () => () => {} };
  return { mockWebSocket: socket, MockWebSocketServer: class {} };
}

/** Route fetch through the real MSW handlers. Returns the spy so tests can assert calls. */
async function stubFetchWithHandlers({ apiDown = false } = {}) {
  const { handlers } = await import("../mocks/handlers");
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (apiDown) return new Response(null, { status: 500 });
    const url = new URL(typeof input === "string" ? input : input.toString(), window.location.origin); // MSW resolves its relative paths against location
    const response = await getResponse(handlers, new Request(url, init));
    return response ?? new Response(null, { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** Render the whole app at `path` (BrowserRouter reads window.location). `apiDown`: every request 500s. */
export async function renderApp(path = "/", { apiDown = false } = {}) {
  vi.resetModules();
  window.history.replaceState(null, "", path);
  const fetchMock = await stubFetchWithHandlers({ apiDown });
  const { default: App } = await import("../App");
  const utils = render(<App />);
  return { ...utils, fetchMock };
}

/** Wait until the floor has loaded its machines, zones and alerts. */
export async function waitForFloor() {
  await screen.findByRole("heading", { name: "Machines needing attention" });
  await waitFor(() => expect(screen.getAllByTestId("faulty-row").length).toBeGreaterThan(0));
}

export function cleanupApp() {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
}
