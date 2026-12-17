import { useCallback, useEffect, useMemo, useState } from "react";
import { splitBySeen } from "../lib/hold";

/**
 * Hold back items that arrive after the operator started looking, so the list doesn't reorder
 * under them. Everything present when the data first loads is shown. If nothing is shown at all
 * (empty screen), new items appear straight away: there is no list to disturb.
 */
export function useHoldNew<T extends { id: string }>(items: T[], ready: boolean) {
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const [recent, setRecent] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (ready && seen === null) setSeen(new Set(items.map((i) => i.id)));
  }, [ready, seen, items]);

  const { shown, fresh } = useMemo(
    () => (seen === null ? { shown: items, fresh: [] as T[] } : splitBySeen(items, seen)),
    [items, seen],
  );

  const reveal = useCallback(() => {
    setRecent(new Set(fresh.map((i) => i.id)));
    setSeen((prev) => new Set([...(prev ?? []), ...items.map((i) => i.id)]));
  }, [fresh, items]);

  // Nothing on screen to disturb: show new items immediately.
  useEffect(() => {
    if (seen !== null && shown.length === 0 && fresh.length > 0) reveal();
  }, [seen, shown.length, fresh.length, reveal]);

  return { shown, fresh, reveal, recent };
}
