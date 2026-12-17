// One place where REST data, the live feed and acknowledgements meet. Every page reads from
// useFactoryData(), so the dashboard, problem list and topology always agree.
//
// - REST is the baseline (refetched every 30 s); live alerts merge in by id and survive a
//   refetch (the mock server never stores them); live telemetry patches the machines cache.
// - Every alert goes through normalizeAlert, so names and zones come from the machine and zone
//   lists, and bad data is flagged rather than shown as-is.
// - Acknowledge is optimistic and rolls back on failure.

import { useToast } from "@chakra-ui/react";
import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFactoryWebSocket } from "../hooks/useFactoryWebSocket";
import { useMachines } from "../hooks/useMachines";
import { useZones } from "../hooks/useZones";
import { buildLookup, mergeProblems, normalizeAlert, sortProblems } from "../lib/alerts";
import type { Lookup, Problem, ZoneSummary } from "../lib/model";
import { summarizeZones } from "../lib/zones";
import { mockWebSocket } from "../mocks/websocket";
import type { Alert, Machine, MachineTelemetry, WebSocketMessage, Zone } from "../types";

const LIVE_CAP = 200;
export const STALE_AFTER_MS = 10_000; // telemetry arrives every ~3 s

export type ConnectionState = "connecting" | "live" | "stale" | "offline";

export interface FactoryData {
  zones: UseQueryResult<Zone[]>;
  machines: UseQueryResult<Machine[]>;
  alerts: UseQueryResult<Alert[]>;
  lookup: Lookup | null;
  problems: Problem[]; // merged, normalized, sorted worst first
  zoneSummaries: ZoneSummary[]; // worst first
  online: boolean;
  lastMessageAt: number | null;
  lastSyncAt: number | null; // latest REST or live update
  pendingIds: Set<string>;
  acknowledge: (id: string) => void;
  refetchAll: () => void;
}

const FactoryDataContext = createContext<FactoryData | null>(null);

export function useFactoryData(): FactoryData {
  const value = useContext(FactoryDataContext);
  if (!value) throw new Error("useFactoryData must be used inside <FactoryDataProvider>");
  return value;
}

/**
 * True once zones, machines and alerts have each loaded at least once. After that, a failed
 * background refresh keeps the last data on screen (N5); the status bar shows it is behind.
 */
export function isReady(data: Pick<FactoryData, "zones" | "machines" | "alerts">): boolean {
  return data.zones.data !== undefined && data.machines.data !== undefined && data.alerts.data !== undefined;
}

/** live / stale / offline, given the current time. */
export function connectionState(data: Pick<FactoryData, "online" | "lastMessageAt">, now: number): ConnectionState {
  if (!data.online) return "offline";
  if (data.lastMessageAt === null) return "connecting";
  if (now - data.lastMessageAt > STALE_AFTER_MS) return "stale";
  return "live";
}

function isTelemetryPayload(p: unknown): p is { machineId: string; telemetry: MachineTelemetry; timestamp: string } {
  if (!p || typeof p !== "object") return false;
  const t = (p as { telemetry?: unknown }).telemetry;
  return typeof (p as { machineId?: unknown }).machineId === "string" && !!t && typeof t === "object";
}

class AcknowledgeError extends Error {
  constructor(public status: number) {
    super(`Acknowledge failed (${status})`);
  }
}

async function postAcknowledge(id: string) {
  const response = await fetch(`/api/alerts/${encodeURIComponent(id)}/acknowledge`, { method: "POST" });
  if (!response.ok) throw new AcknowledgeError(response.status);
}

export function FactoryDataProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const zones = useZones();
  const machines = useMachines();
  const alerts = useQuery<Alert[]>({
    queryKey: ["alerts", undefined],
    queryFn: async () => {
      const response = await fetch("/api/alerts");
      if (!response.ok) throw new Error("Failed to fetch alerts");
      return response.json();
    },
    refetchInterval: 30_000,
  });

  const [liveRaw, setLiveRaw] = useState<unknown[]>([]);
  const [lastMessageAt, setLastMessageAt] = useState<number | null>(null);
  const [online, setOnline] = useState(true);
  const [localAck, setLocalAck] = useState<Set<string>>(new Set());
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const inFlight = useRef(new Set<string>()); // synchronous guard; state alone lags a render

  useFactoryWebSocket((message: WebSocketMessage) => {
    if (!online) return;
    setLastMessageAt(Date.now());
    if (message.type === "alert") {
      setLiveRaw((prev) => [message.payload, ...prev].slice(0, LIVE_CAP));
    } else if (message.type === "telemetry" && isTelemetryPayload(message.payload)) {
      const { machineId, telemetry, timestamp } = message.payload;
      queryClient.setQueryData<Machine[]>(["machines"], (current) =>
        current?.map((m) => (m.id === machineId ? { ...m, telemetry, lastUpdated: timestamp } : m)),
      );
    }
  });

  // Demo switches (browser console), next to the starter's __setAlertScenario:
  // __dropConnection() / __restoreConnection() simulate the live feed going away and back.
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    const originalScenario = w.__setAlertScenario as ((name: string) => void) | undefined;
    w.__dropConnection = () => {
      mockWebSocket.disconnect();
      setOnline(false);
    };
    w.__restoreConnection = () => {
      mockWebSocket.connect();
      setOnline(true);
      void queryClient.invalidateQueries(); // resync everything after a gap
    };
    if (originalScenario) {
      // The starter's switch swaps server data without telling the UI; refetch right away
      // and drop state that belonged to the previous data set (ids are reused across sets).
      w.__setAlertScenario = (name: string) => {
        originalScenario(name);
        setLiveRaw([]);
        setLocalAck(new Set());
        void queryClient.invalidateQueries({ queryKey: ["alerts"] });
      };
    }
    return () => {
      delete w.__dropConnection;
      delete w.__restoreConnection;
      if (originalScenario) w.__setAlertScenario = originalScenario;
    };
  }, [queryClient]);

  const lookup = useMemo(
    () => (machines.data && zones.data ? buildLookup(machines.data, zones.data) : null),
    [machines.data, zones.data],
  );

  const problems = useMemo(() => {
    if (!lookup) return [];
    const fromApi = (alerts.data ?? [])
      .map((a) => normalizeAlert(a, lookup, "api"))
      .filter((p): p is Problem => p !== null);
    const fromLive = liveRaw
      .map((a) => normalizeAlert(a, lookup, "live"))
      .filter((p): p is Problem => p !== null);
    const merged = mergeProblems(fromApi, fromLive, LIVE_CAP + fromApi.length);
    return sortProblems(merged.map((p) => (localAck.has(p.id) ? { ...p, acknowledged: true } : p)));
  }, [lookup, alerts.data, liveRaw, localAck]);

  const zoneSummaries = useMemo(
    () => (zones.data && machines.data ? summarizeZones(zones.data, machines.data, problems) : []),
    [zones.data, machines.data, problems],
  );

  const acknowledge = useCallback(
    (id: string) => {
      if (inFlight.current.has(id)) return; // no double submit
      inFlight.current.add(id);
      const problem = problems.find((p) => p.id === id);
      setPendingIds((s) => new Set(s).add(id));
      setLocalAck((s) => new Set(s).add(id)); // optimistic
      postAcknowledge(id)
        .then(() => queryClient.invalidateQueries({ queryKey: ["alerts"] }))
        .catch((error: unknown) => {
          if (problem?.source === "live" && error instanceof AcknowledgeError && error.status === 404) {
            // The mock server never stores live alerts, so it can't acknowledge them.
            toast({
              status: "info",
              title: "Acknowledged on this screen only",
              description: "This live alert isn't on the server yet.",
            });
            return;
          }
          setLocalAck((s) => {
            const next = new Set(s);
            next.delete(id);
            return next;
          });
          toast({
            status: "error",
            title: "Couldn't acknowledge",
            description: `${problem?.machineName ?? "Alert"}: still unacknowledged. Check the connection and try again.`,
          });
        })
        .finally(() => {
          inFlight.current.delete(id);
          setPendingIds((s) => {
            const next = new Set(s);
            next.delete(id);
            return next;
          });
        });
    },
    [problems, queryClient, toast],
  );

  const lastSyncAt = Math.max(alerts.dataUpdatedAt || 0, machines.dataUpdatedAt || 0, lastMessageAt ?? 0) || null;

  const value: FactoryData = {
    zones,
    machines,
    alerts,
    lookup,
    problems,
    zoneSummaries,
    online,
    lastMessageAt,
    lastSyncAt,
    pendingIds,
    acknowledge,
    refetchAll: () => {
      void zones.refetch();
      void machines.refetch();
      void alerts.refetch();
    },
  };
  return <FactoryDataContext.Provider value={value}>{children}</FactoryDataContext.Provider>;
}

/** Current time, ticking every `intervalMs` (for "updated N s ago" and staleness). */
export function useNow(intervalMs = 5_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
