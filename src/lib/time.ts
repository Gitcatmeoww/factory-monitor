// Display formatting for times. Clock and date use the viewer's local time zone.

import type { Problem } from "./model";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const pad = (n: number) => String(n).padStart(2, "0");

/** Local "HH:MM:SS", 24-hour. */
export function formatClock(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Local "YYYY-MM-DD HH:MM". */
function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "just now", "45 s ago", "3 min ago", "2 h ago", "1 day ago", "3 days ago". Future times read "just now". */
export function formatAgo(ms: number, now: number): string {
  const diff = now - ms;
  if (diff < 10 * SECOND) return "just now";
  if (diff < MINUTE) return `${Math.floor(diff / SECOND)} s ago`;
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} h ago`;
  const days = Math.floor(diff / DAY);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

/**
 * Within a day (a shift): "12 min ago · 10:25:03". Older: the date only, because "459 days ago"
 * tells an operator nothing useful.
 */
export function formatWhen(ms: number, now: number): string {
  if (now - ms > DAY) return formatDateTime(ms);
  return `${formatAgo(ms, now)} · ${formatClock(ms)}`;
}

export function formatProblemTime(p: Problem, now: number): string {
  return p.time === null ? "Time unknown" : formatWhen(p.time, now);
}

/** "HH:MM" in UTC. The shift history is shown in UTC because the API's timestamps are UTC. */
export function formatUtcClock(ms: number): string {
  return new Date(ms).toISOString().slice(11, 16);
}

/** "YYYY-MM-DD HH:MM" in UTC, when the day matters too. */
export function formatUtcDateTime(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
}

/** "HH:00" in UTC, for hour axes. */
export function formatUtcHour(ms: number): string {
  return `${formatUtcClock(ms).slice(0, 2)}:00`;
}
