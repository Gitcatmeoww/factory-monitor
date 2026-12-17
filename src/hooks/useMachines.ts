import { useQuery } from "@tanstack/react-query";
import type { Machine, Zone } from "../types";

async function getJson<T>(url: string, what: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch ${what}`);
  return response.json() as Promise<T>;
}

/** Every machine on the floor (the API only lists machines per zone). */
export function useMachines() {
  return useQuery<Machine[]>({
    queryKey: ["machines"],
    queryFn: async () => {
      const zones = await getJson<Zone[]>("/api/zones", "zones");
      const perZone = await Promise.all(
        zones.map((z) => getJson<Machine[]>(`/api/zones/${encodeURIComponent(z.id)}/machines`, "machines")),
      );
      return perZone.flat();
    },
  });
}
