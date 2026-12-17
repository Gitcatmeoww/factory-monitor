# Plan

## Who and what

**User:** floor operators on every shift, from new technicians learning on the job to experienced
people who want the raw numbers; shift supervisors at the start of a shift. They watch one shared
monitor for the whole floor. **Goal:** keep machines up. A stopped station backs up the line, so the
first question is always *what is wrong, where, and how bad*, then *why*, in as few clicks as
possible. The UI must work for a novice without outside knowledge (show normal ranges, plain
labels) and on a bad night (50+ alerts) as well as a calm one (0–10).

## Experience (what the operator sees, in order)

1. **Is this live?** A status bar on every page: connected / reconnecting / offline, and "updated
   N s ago". Stale data is labelled, never silently shown as current.
2. **Where do I look first?** Dashboard: a short floor summary (machines running / stopped, open
   critical and warning problems, unacknowledged count), then zones **sorted worst first**. Each
   zone shows health as icon + word + colour (not colour alone), its open problems and machine
   states, and links to its problems.
3. **What exactly is wrong?** Problems list (Alerts page, plus the top few on the Dashboard):
   unacknowledged before acknowledged, then critical > warning > info, then newest first. Each row:
   severity (icon + word), machine, zone, message, time (absolute + relative).
4. **Why?** Clicking a problem expands it in place (no page change): the machine's current
   telemetry with units and a normal range, out-of-range values flagged, and the machine's recent
   events.
5. **Manage it:** acknowledge from the row. Acknowledged problems stay visible, dimmed, with a
   "handled" tag, and sort below unhandled ones.

## Decisions on the tickets' open questions

- **"Manage" = acknowledge** for today (assumption). Resolve/assign would need backend support.
- **Volume:** filter by severity and zone, toggle "show acknowledged", counts on each filter.
  Default view hides nothing important: on a bad night the critical unacknowledged ones are on top.
- **Acknowledge failure:** optimistic update, roll back on error, say so in a toast with a retry;
  button disabled while pending (no double-acknowledge).
- **Zone links to its problems:** yes, via the zone filter (`/alerts?zone=welding`).
- **Live + REST:** one normalized alert store keyed by id. REST is the baseline; live alerts merge
  in, deduplicated, and the list is capped. Names come from the machine/zone lookup by id, not from
  the denormalized fields (the live feed sends zone ids as names).
- **Connection drops:** banner says "Offline: showing data from HH:MM", data dims, nothing clears.
- **Movement:** new problems don't reorder the list under the operator's cursor; a "N new" chip
  appears and the list updates when they click it or scroll to top. Telemetry numbers update in
  place without animation.
- **Topology (stretch):** a grid of zone panels with machine tiles (status icon + word); trusts
  machine data over zone summaries when they disagree.

## Data I will not trust as-is (found in the starter)

| Problem | Handling |
| --- | --- |
| alt-004 uses `machine_name` (no `machineName`) | Normalize: fill from machine lookup; else "Unknown machine" |
| alt-005 timestamp is 1969 (epoch) | Flag as "time unknown", sort last within its group |
| alt-006 zoneName "Welding Bay" for an assembly machine | Zone name from zone lookup by `zoneId` |
| Live alerts send `zoneName` = zone id | Same lookup |
| Painting zone says 4 machines, has 3 | Count from machines; note the mismatch |
| Zone health is static | Derive from machine status + open alerts |
| Telemetry can go negative, unrounded | Clamp to 0, round for display, units shown |
| Live-only alerts can't be acknowledged (404) and vanish on refetch | Keep them in the store; acknowledge failure handled; documented |
| WebSocket hook never disconnects; stale callback | Fix with a ref + disconnect on last unsubscribe |

## Architecture

- `src/lib/` pure, tested functions: `normalizeAlert`, `sortAlerts`, `mergeAlerts`,
  `zoneHealth`, `telemetryStatus` (ranges), `formatTime`.
- `src/hooks/`: existing hooks plus `useMachines` (all zones) and `useEvents`; a `useLiveAlerts`
  layer that merges the WebSocket feed into the React Query cache; `useConnection` for status and
  freshness.
- `src/components/`: `StatusBar`, `SeverityBadge`, `ZoneCard`, `AlertList`, `AlertRow`,
  `MachineDetail`, `DataState` (loading / error / empty with a next step).
- Pages: Dashboard (summary + zones + top problems), Alerts (full list + filters), Topology.

## Milestones and check-ins with Lily

| # | Ticket | Done when |
| --- | --- | --- |
| 1 | Data layer | Normalizer, sorting, merge, health derivation with unit tests |
| 2 | Active problems | List with filters, acknowledge with rollback, 0 / 6 / 50+ and error states |
| 3 | Factory overview | Status bar, summary, zones worst first, links to problems |
| 4 | Real-time | Live merge, freshness, offline banner, "N new" chip |
| 5 | Topology (stretch) | Zone grid with machine tiles |

**Cut order if behind:** topology → "N new" chip (update in place instead) → events in the detail
panel → zone filter counts.

## Verification

Unit tests for every `src/lib` function (bad data, empty, 50+, ties). Component tests for the
problem list states and acknowledge rollback. Manual check of each scenario with
`window.__setAlertScenario("stress" | "empty" | "default")`.
