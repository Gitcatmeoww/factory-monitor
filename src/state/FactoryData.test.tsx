import { ChakraProvider } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import alertsData from "../mocks/data/alerts.json";
import machinesData from "../mocks/data/machines.json";
import zonesData from "../mocks/data/zones.json";
import { mockWebSocket } from "../mocks/websocket";
import type { Machine, WebSocketMessage } from "../types";
import { connectionState, FactoryDataProvider, STALE_AFTER_MS, useFactoryData } from "./FactoryData";

// ---- fetch stub --------------------------------------------------------------------------

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let ackStatus = 200;

function stubFetch() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method ?? "GET";
    if (method === "POST" && /^\/api\/alerts\/[^/]+\/acknowledge$/.test(url)) {
      return ackStatus === 200 ? json({ ok: true }) : json({ error: "nope" }, ackStatus);
    }
    if (url === "/api/zones") return json(zonesData);
    const machinesMatch = url.match(/^\/api\/zones\/([^/]+)\/machines$/);
    if (machinesMatch) {
      const zoneId = decodeURIComponent(machinesMatch[1]);
      return json(machinesData.filter((m) => m.zoneId === zoneId));
    }
    if (url === "/api/alerts") return json(alertsData);
    return json({ error: "not found" }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// ---- websocket capture -------------------------------------------------------------------

let handlers: Array<(m: WebSocketMessage) => void> = [];

function push(message: WebSocketMessage) {
  act(() => {
    for (const h of handlers) h(message);
  });
}

// ---- harness -----------------------------------------------------------------------------

let queryClient: QueryClient;

function Consumer() {
  const { problems, pendingIds, online, acknowledge } = useFactoryData();
  return (
    <div>
      <div data-testid="online">{String(online)}</div>
      <div data-testid="pending">{[...pendingIds].join(",")}</div>
      <div data-testid="count">{problems.length}</div>
      <ul>
        {problems.map((p) => (
          <li key={p.id} data-testid={`problem-${p.id}`}>
            <span data-testid={`zone-${p.id}`}>{p.zoneName}</span>
            <span data-testid={`machine-${p.id}`}>{p.machineName}</span>
            <span data-testid={`source-${p.id}`}>{p.source}</span>
            <span data-testid={`ack-${p.id}`}>{String(p.acknowledged)}</span>
            <span data-testid={`severity-${p.id}`}>{p.severity}</span>
            <button onClick={() => acknowledge(p.id)}>ack {p.id}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

async function renderProvider() {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ChakraProvider>
        <FactoryDataProvider>
          <Consumer />
        </FactoryDataProvider>
      </ChakraProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByTestId("count")).not.toHaveTextContent("0"));
}

const ackText = (id: string) => screen.getByTestId(`ack-${id}`).textContent;

beforeEach(() => {
  ackStatus = 200;
  handlers = [];
  stubFetch();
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
  queryClient?.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ---- tests -------------------------------------------------------------------------------

describe("FactoryDataProvider", () => {
  it("normalizes and sorts problems", async () => {
    await renderProvider();
    expect(screen.getByTestId("count")).toHaveTextContent(String(alertsData.length));
    // zone name comes from the machine's zone, not the bad raw zoneName
    expect(screen.getByTestId("zone-alt-006")).toHaveTextContent("Assembly Line");
    // machine name resolved even though the raw payload used machine_name
    expect(screen.getByTestId("machine-alt-004")).toHaveTextContent("Spot Welder #2");

    const items = screen.getAllByRole("listitem");
    const firstId = items[0].getAttribute("data-testid")!.replace("problem-", "");
    expect(ackText(firstId)).toBe("false");
    expect(screen.getByTestId(`severity-${firstId}`)).toHaveTextContent("critical");
    // acknowledged alert sorts last
    const lastId = items[items.length - 1].getAttribute("data-testid")!.replace("problem-", "");
    expect(lastId).toBe("alt-005");
  });

  it("acknowledges optimistically and stays acknowledged on 200", async () => {
    let resolvePost!: () => void;
    const gate = new Promise<void>((r) => (resolvePost = r));
    const base = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (init?.method === "POST") await gate;
      return base(input, init);
    });

    await renderProvider();
    expect(ackText("alt-001")).toBe("false");
    fireEvent.click(screen.getByText("ack alt-001"));

    // before the POST resolves
    expect(ackText("alt-001")).toBe("true");
    expect(screen.getByTestId("pending")).toHaveTextContent("alt-001");

    resolvePost();
    await waitFor(() => expect(screen.getByTestId("pending")).toHaveTextContent(""));
    expect(ackText("alt-001")).toBe("true");
    expect(fetch).toHaveBeenCalledWith("/api/alerts/alt-001/acknowledge", { method: "POST" });
  });

  it("rolls back and shows an error toast when acknowledge fails", async () => {
    ackStatus = 500;
    await renderProvider();
    fireEvent.click(screen.getByText("ack alt-002"));
    expect(ackText("alt-002")).toBe("true");

    expect(await screen.findByText(/Couldn't acknowledge/)).toBeInTheDocument();
    await waitFor(() => expect(ackText("alt-002")).toBe("false"));
    expect(screen.getByTestId("pending")).toHaveTextContent("");
  });

  it("merges live alerts by id with the zone name from the lookup", async () => {
    await renderProvider();
    const live = {
      type: "alert" as const,
      payload: {
        id: "ws-alt-1",
        machineId: "welder-01",
        machineName: "Arc Welder #1",
        zoneId: "welding",
        zoneName: "welding", // live feed quirk: id as name
        severity: "critical",
        message: "Emergency stop triggered",
        timestamp: new Date().toISOString(),
        acknowledged: false,
      },
    };
    push(live);
    expect(screen.getByTestId("zone-ws-alt-1")).toHaveTextContent("Welding Bay");
    expect(screen.getByTestId("source-ws-alt-1")).toHaveTextContent("live");

    push(live);
    expect(screen.getAllByTestId("problem-ws-alt-1")).toHaveLength(1);
    expect(screen.getByTestId("count")).toHaveTextContent(String(alertsData.length + 1));
  });

  it("keeps a live alert acknowledged locally when the server returns 404", async () => {
    ackStatus = 404;
    await renderProvider();
    push({
      type: "alert",
      payload: {
        id: "ws-alt-2",
        machineId: "press-01",
        machineName: "Box Press #1",
        zoneId: "packaging",
        zoneName: "packaging",
        severity: "warning",
        message: "Coolant level running low",
        timestamp: new Date().toISOString(),
        acknowledged: false,
      },
    });
    fireEvent.click(screen.getByText("ack ws-alt-2"));

    expect(await screen.findByText("Acknowledged on this screen only")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("pending")).toHaveTextContent(""));
    expect(ackText("ws-alt-2")).toBe("true");
    expect(screen.queryByText(/Couldn't acknowledge/)).not.toBeInTheDocument();
  });

  it("patches the machines cache from telemetry messages", async () => {
    await renderProvider();
    await waitFor(() => expect(queryClient.getQueryData<Machine[]>(["machines"])).toBeDefined());
    const telemetry = { temperature: 99.9, vibration: 9.9, throughput: 1, powerDraw: 2 };
    push({
      type: "telemetry",
      payload: { machineId: "welder-02", telemetry, timestamp: "2025-09-14T11:00:00Z" },
    });
    const machines = queryClient.getQueryData<Machine[]>(["machines"])!;
    const welder = machines.find((m) => m.id === "welder-02")!;
    expect(welder.telemetry).toEqual(telemetry);
    expect(welder.lastUpdated).toBe("2025-09-14T11:00:00Z");
    // other machines untouched
    const other = machines.find((m) => m.id === "welder-01")!;
    expect(other.telemetry).toEqual(machinesData.find((m) => m.id === "welder-01")!.telemetry);
  });

  it("ignores malformed telemetry payloads", async () => {
    await renderProvider();
    await waitFor(() => expect(queryClient.getQueryData<Machine[]>(["machines"])).toBeDefined());
    const before = queryClient.getQueryData<Machine[]>(["machines"]);
    push({ type: "telemetry", payload: { machineId: "welder-02" } });
    expect(queryClient.getQueryData<Machine[]>(["machines"])).toBe(before);
  });
});

describe("connectionState", () => {
  const now = 1_000_000;
  it("is offline when not online, regardless of messages", () => {
    expect(connectionState({ online: false, lastMessageAt: now }, now)).toBe("offline");
  });
  it("is connecting until the first message arrives", () => {
    expect(connectionState({ online: true, lastMessageAt: null }, now)).toBe("connecting");
  });
  it("is stale when the last message is older than the threshold", () => {
    expect(connectionState({ online: true, lastMessageAt: now - STALE_AFTER_MS - 1 }, now)).toBe("stale");
  });
  it("is live at exactly the threshold and for recent messages", () => {
    expect(connectionState({ online: true, lastMessageAt: now - STALE_AFTER_MS }, now)).toBe("live");
    expect(connectionState({ online: true, lastMessageAt: now - 1 }, now)).toBe("live");
  });
});
