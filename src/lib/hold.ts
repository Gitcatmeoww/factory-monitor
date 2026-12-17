// "Don't move the list under the operator's eyes" (realtime ticket). Items the operator has already
// seen keep updating in place; items that arrived since are held back and announced instead.

export interface Held<T> {
  shown: T[]; // items already seen, in the incoming order
  fresh: T[]; // items not seen yet, in the incoming order
}

export function splitBySeen<T extends { id: string }>(items: T[], seen: ReadonlySet<string>): Held<T> {
  const shown: T[] = [];
  const fresh: T[] = [];
  for (const item of items) (seen.has(item.id) ? shown : fresh).push(item);
  return { shown, fresh };
}
