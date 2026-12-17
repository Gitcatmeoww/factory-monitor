# Plan

Status markers: ✅ built · ⏳ planned next · ✂ out of scope (see the end).

## 1. Who uses this, and when

One shared monitor showing the whole floor, not software on a machine. The floor is a sequential
line: when one station stops, work piles up in front of it, so **the job is to find the faulty
machine fast and get it running again.**

| Person | Experience | Needs |
| --- | --- | --- |
| New operator | Learning on the job | Plain words, normal ranges shown, a clear next step. Must not need outside knowledge. |
| Experienced operator | Close to an engineer | The exact numbers and the raw alert behind the summary. |
| Shift supervisor | Starts each shift | Overall floor state and where to send people. |

They use it at three moments, and the design has to serve all three:

1. **Start of shift** (supervisor): Is the screen live? How is the floor? Which zone first?
2. **Incident** (operator): Which machine, how bad, why, and what do I do? Then acknowledge it.
3. **Bad night** (everyone): 50+ alerts. The critical ones must still be on top, and the screen
   must stay calm enough to read.

## 2. The screens, in reading order

Three views, one per job. They read from a single shared data layer, so they can't disagree.

```
┌ Factory Monitor        Dashboard · Problems · Floor map ──────────────────┐
│ ● Live · updated 3 s ago (09:41:07)                                       │ ← 1 Can I trust this screen?
├───────────────────────────────────────────────────────────────────────────┤
│ [ 2 Critical ] [ 2 Warnings ] [ 10/14 running ] [ 4 zones, 2 need help ]  │ ← 2 How bad is it, overall?
│ Zones, worst first                                                        │
│ ┃✖ Welding  2/3 running  1 crit 2 warn [View] ┃✖ Packaging … ┃✔ … ┃✔ …   │ ← 3 Where do I look?
│ Needs attention now                                          All (6) →    │
│ ⛔ Spot Welder #2 · Welding · 2 problems · 12 min ago          [Ack] ▸     │ ← 4 Which machine?
│   └ Temp 92 °C ▲ High (normal 20–88) · events · raw data                  │ ← 5 Why? (expands in place)
└───────────────────────────────────────────────────────────────────────────┘
```

**Why this order.** Each line answers the question the reader asks next, and nothing below it
makes sense until the line above is answered. Trust comes first: a stale screen is worse than none.

**What can wait** (shown smaller, lower, or one click away): healthy zones, info alerts,
acknowledged problems, the readings of machines that are running normally, and the floor map.

**Problems page:** the full list with filters for severity and zone, kept in the URL so a zone card
can link to it. **Floor map:** the spatial view, for spotting where trouble clusters.

**Rules on every view:**
- Severity and health are shown as symbol + word + colour, never colour alone.
- Large numbers and plain words, readable from a distance.
- Loading, error and empty states say what happened and what to do next.
- Nothing jumps while someone is reading it.

## 3. Tickets

### FE-TICKET-factory-overview

| Expected outcome | How | Status |
| --- | --- | --- |
| Within seconds: connected? how many machines and zones? zone health | Status bar + 4 numbers + zone cards | ✅ |
| Most urgent areas stand out first | Zones sorted faulted → degraded → healthy, then by open criticals | ✅ |
| Zone health doesn't rely on colour alone | Symbol + word + coloured edge | ✅ |
| Numbers shown are trustworthy | Counts and health are computed from machines and open problems, not taken from `zones.json`; disagreements are shown | ✅ |

Open questions:
- **What first, what can wait?** See §2.
- **Loading, unavailable, empty?**
  - Loading: skeleton plus "Loading the factory floor…".
  - Error: "Couldn't load…, check the connection" with a Retry button.
  - Data stays on screen if a background refresh fails.
  - Empty: says so and who to ask.
- **Link a zone to its problems?** Yes. "View problems" opens `/alerts?zone=<id>`.

**Verify:** unit tests for zone health and counts; the Painting zone shows "config says 4, 3
reporting".

### FE-TICKET-active-problems

| Expected outcome | How | Status |
| --- | --- | --- |
| What, where, how severe, worst first | Sort: unacknowledged → critical → warning → info → newest | ✅ |
| Acknowledge; handled stays visible and distinct | Dimmed, "Acknowledged" tag, sorted below | ✅ |
| Works with 0, ~6, 50+ | Empty state, filters with counts, grouping by machine | ✅ / ⏳ grouping |
| Loading, error, empty say what to do next | Shared `DataState` component | ✅ |
| Bad data handled deliberately | Normalized at the boundary, corrected from the machine list, tagged "Data issue" | ✅ |

Open questions:
- **What does "manage" mean?** Acknowledge, meaning "someone is on it". Resolve, assign or
  comment need backend support (✂).
- **Filtering, grouping, sorting at volume?**
  - ⏳ **Group by machine.** People fix machines, not alerts. 50 alerts come from at most 14
    machines, so the list shows one row per machine with its worst severity and a count, and
    expands to that machine's alerts.
  - Severity and zone filters, each with a count.
  - Acknowledged problems collapse into an "Acknowledged (N)" section at the bottom.
- **Acknowledge fails?**
  - The row updates at once and the button is disabled while the request is pending.
  - If the server refuses, the row reverts and a message says the problem is still
    unacknowledged and to retry.
  - A live alert the server doesn't know yet (404) stays acknowledged with an "on this screen
    only" note.

**The novice path:** expanding a problem shows the machine's readings against normal ranges, with
the out-of-range ones called out in words ("Temperature high: 92 °C, normal 20–88"), plus recent
events. ⏳ A one-line "what to check" per alert type.

**The expert path:** the exact values with units. ⏳ A "Raw data" disclosure showing the original
alert payload and any corrections made to it.

**Verify:** component tests for the list, acknowledge rollback and empty states; a manual pass
with each of the 3 scenarios.

### FE-TICKET-realtime-awareness

| Expected outcome | How | Status |
| --- | --- | --- |
| New alerts and status changes without reload | WebSocket merged into the shared store; REST refetched every 30 s | ✅ |
| Live data matches REST (fields, labels, no duplicates) | Both go through the same normalizer; merged by id | ✅ |
| Operators can tell how fresh the data is | Status bar: Live / Waiting / Offline + "updated N s ago (clock)" | ✅ |
| Stays correct over a long session | Live list capped at 200, dropping acknowledged and info first; socket disconnects on unmount; timers cleaned up | ✅ / ⏳ test for the cap |

Open questions:
- **How do live and REST combine?**
  - REST is the baseline.
  - Live alerts merge in by id and survive a refetch.
  - Names always come from the machine and zone lists, because the live feed sends zone ids as
    names.
  - An acknowledgement is never undone by a merge.
- **Connection drops?**
  - A red banner: "Offline, showing data from HH:MM".
  - Nothing is cleared.
  - On reconnect, everything is refetched.
  - ⏳ The data dims while offline.
- **Avoid distracting movement?**
  - ⏳ While someone is reading the list, its order is frozen. New problems show as a
    "3 new problems · Show" chip. A new critical briefly highlights its zone.
  - Telemetry numbers update in place, without animation.

**Verify:** provider tests for merge, dedupe, rollback and telemetry; a manual drop and restore
with `__dropConnection()` and `__restoreConnection()`.

### FE-TICKET-topology (stretch)

| Expected outcome | How | Status |
| --- | --- | --- |
| Zones and their machines | One panel per zone, one tile per machine (symbol + word + open count) | ✅ |
| Health at a glance | Zone badge + coloured tile edges | ✅ |
| Adapts when zones or machines are added | Grid built from the data, nothing hard-coded | ✅ |
| Agrees with the rest | Same shared store as the other views | ✅ |

Open questions:
- **Which visualization, and what does it leave out?**
  - It's a grouped grid, because the data has zones and machines but no positions and no links
    between stations.
  - It leaves out the physical layout and the flow of work down the line, which matter because
    the line is sequential.
  - With station order from the backend, the next version would be a flow diagram showing where
    work is piling up.
- **Which source wins when they disagree?** The machine list. Zone membership and counts come
  from the machines; `zones.json` is used for zone names only, and a count mismatch is shown, not
  hidden.

## 4. Data I don't trust as-is (found in the starter)

| Problem | Handling |
| --- | --- |
| alt-004 uses `machine_name`, with no `machineName` | Name from the machine list; tagged |
| alt-005 timestamp is 1969 (before the epoch) | "Time unknown", sorted last in its group; tagged |
| alt-006: zone "Welding Bay" for an assembly machine | Zone from the machine's real zone; tagged |
| Live alerts send the zone id as `zoneName` | Zone name from the zone list |
| Painting zone says 4 machines, has 3 | Counted from machines; the mismatch is shown |
| Zone health is a static field | Derived from machine status + open problems |
| Telemetry can go negative and isn't rounded | Clamped to 0, rounded for display, units shown |
| Live alerts can't be acknowledged (404) and vanish on refetch | Kept on the client; "on this screen only" |
| WebSocket hook never disconnects and keeps a stale callback | Callback through a ref; disconnects when the last subscriber leaves |
| `__setAlertScenario` doesn't tell the UI | Wrapped to refetch and clear state tied to the old ids |

## 5. Build order from here

1. ⏳ Calm movement: frozen order + "N new" chip. This is the only ticket outcome not yet met.
2. ⏳ Group problems by machine; collapse acknowledged problems.
3. ⏳ Raw data disclosure (expert path); dim data while offline; test for the long-session cap.
4. ⏳ "What to check" per alert type (novice path). Lily offered hypothetical error codes.
5. Polish: the critical count gets the most weight; dates older than a day show as a clock date.

Cut from the bottom up if time runs short.

## 6. Out of scope (✂)

- Resolve, assign or comment on problems, and who acknowledged. Needs backend and auth.
- Alert history and trends over time. The API returns only current alerts and has no history.
- Thresholds from the backend. The ranges here are demo assumptions per machine type.
- A physical floor layout or station flow. No position or sequence data.
- Sound or desktop notifications.
- Login and roles.
