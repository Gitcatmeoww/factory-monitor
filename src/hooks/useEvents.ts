import { useQuery } from "@tanstack/react-query";
import type { FactoryEvent } from "../types";

export function useEvents() {
  return useQuery<FactoryEvent[]>({
    queryKey: ["events"],
    queryFn: async () => {
      const response = await fetch("/api/events");
      if (!response.ok) throw new Error("Failed to fetch events");
      return response.json();
    },
  });
}
