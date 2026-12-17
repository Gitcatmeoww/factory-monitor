# Plan

Primary goal: help operators find the faulty machine fast and get it running again.

Secondary goals:

- Give supervisors and the plant manager a shared, trustworthy picture of floor health (N1, N2, N9).
- Help new operators learn on the job: guidance and normal ranges make them self-sufficient over time (N10).
- Keep the screen calm enough to watch for a whole shift (N3, N7).

This file mirrors the living plan doc and is updated as the plan changes. Decisions made along the
way, with times, are logged in `NOTES.md`.

## 1. User understanding

### Target users

| User | Context | Main job on this screen | Tickets |
| --- | --- | --- | --- |
| Floor operator, new | Learning on the job | Find the faulty machine and know what to check, without outside knowledge | Active problems, Real-time |
| Floor operator, experienced | Close to an engineer | Dig into exact readings and raw data | Active problems |
| Shift supervisor | Starts each shift, sends people | See the floor state and where to look first | Factory overview |
| Plant manager | Oversees the whole floor | Trust the data is current; see where trouble clusters | Real-time, Topology |

All of them watch one shared monitor for the whole floor. The line is sequential: when one station
stops, work piles up in front of it.

### Needs and pain points

Grouped by what the user is trying to do. IDs are referenced in the solution.

#### A. Understand the floor at a glance

| ID | Need | Pain point (quoted) | Who | Source |
| --- | --- | --- | --- | --- |
| N1 | Know the floor's state within seconds | "I have to click around to figure out whether the floor is connected and where I should look first" | Supervisor | Factory overview |
| N2 | Trust the numbers | "A few of the numbers and labels on our screens don't match what we see on the floor" | Supervisor | Factory overview |
| N9 | See where trouble clusters | "See the floor as a map of zones and the machines inside them" | Plant manager | Topology |

#### B. Find and handle problems

| ID | Need | Pain point (quoted) | Who | Source |
| --- | --- | --- | --- | --- |
| N3 | Find critical problems fast, on a calm day or a bad one | "We had 50+ alerts and couldn't find the critical ones" | Operators | Active problems |
| N4 | Track what is already being handled | "Acknowledge problems they're working on" | Operators | Active problems |
| N5 | Never face a blank or broken screen without an explanation | "We were left looking at a blank page" | Operators | Active problems |
| N6 | Trust each alert's details | "Missing information, odd dates, or a machine in the wrong area" | Operators | Active problems |

#### C. Trust that the screen is live

| ID | Need | Pain point (quoted) | Who | Source |
| --- | --- | --- | --- | --- |
| N7 | Know the screen is current | "The screen feels frozen. I don't know if I'm looking at current data" | Operators, plant manager | Real-time |
| N8 | Live and loaded data agree | "Live alerts don't always look like the ones already on the screen" | Operators | Real-time |

#### D. Diagnose and fix

| ID | Need | Pain point (quoted) | Who | Source |
| --- | --- | --- | --- | --- |
| N10 | Diagnose without outside knowledge | PM in scoping: relying on experience designs only for the experienced | New operators | Scoping |
| N11 | See the raw data behind a summary | PM in scoping: experienced people want to dig into the raw data | Experienced operators | Scoping |

### Assumptions

- One shared monitor, read from a distance: large numbers, plain words.
- "Manage" means acknowledge (someone is on it). Resolve and assign need a backend.
- A calm day has about 10 alerts; a bad night 50 to 60.
- Operators fix machines, not alerts, so the machine is the main unit on screen.
- The data has no normal ranges, so we set them per machine type from the mock data.
- Telemetry units are inferred: °C, mm/s, units/h, kW.
- The machine list is the source of truth when it disagrees with the zone config.
- The live feed is healthy if a message arrived in the last 10 s (telemetry comes every 3 s).

## 2. Proposed solution

### Screen order

Top to bottom, each line answers the next question: trust, overall state, where, which machine, why.

```
● Live · updated 3 s ago                                   ← can I trust this?       N7
[2 Critical] [2 Warnings] [10/14 running] [2 of 4 zones]   ← how bad overall?        N1 N2
✖ Welding  ✖ Packaging  ✔ Assembly  ✔ Painting              ← where? (click = filter) N1 N9
⛔ Spot Welder #2 · Welding · 2 problems   [Acknowledge] ▸  ← which machine?          N3 N4
   Temp 92 °C, high (normal 20–88) · events · raw data    ← why? (expands in place) N10 N11
```

Can wait (smaller, lower or one click away): healthy zones, info alerts, acknowledged problems,
normal readings, the floor map.

### How it maps to user needs

| Need | Solution | Status |
| --- | --- | --- |
| N1 State within seconds | Status bar, 4 headline numbers, zones sorted worst first; health as symbol + word + colour | Built |
| N2 Trust the numbers | Counts and health computed from machines and alerts, not the zone config; mismatches shown (Painting: config 4, 3 reporting) | Built |
| N3 Find critical problems fast | Sorted unacknowledged, then critical, warning, info, newest; filters with counts; group by machine (50 alerts become at most 14 rows); order frozen while reading, with a "N new problems" chip | Built |
| N4 Track what is handled | Acknowledge updates at once; acknowledged rows dimmed, tagged and kept below open ones | Built |
| N5 No unexplained blank screen | Loading, error and empty states say what happened and what to do; data kept on screen if a refresh fails | Built |
| N6 Trust each alert | Every alert normalized on arrival; name and zone taken from the machine list; bad data tagged "Data issue" | Built |
| N7 Know it is current | Status bar: Live, Waiting or Offline, plus "updated N s ago" | Built |
| N8 Live and loaded agree | REST and live alerts share one normalizer and one store; merged by id, no duplicates; list capped for long sessions | Built |
| N9 See clusters | Floor map: a panel per zone, a tile per machine, from the same store | Built |
| N10 No outside knowledge | Readings against normal ranges, out-of-range ones in words; one "what to check" line per alert type | Built |
| N11 Raw data | Raw alert payload and any corrections, one click away | Built |

### Design decisions on the ticket questions

| Ticket question | Decision | Ticket |
| --- | --- | --- |
| What should an operator see first, and what can wait? | See Screen order | Factory overview |
| What happens when data is loading, unavailable or empty? | Each state names what happened and the next step; a failed refresh keeps the last data | Factory overview |
| Should a zone link to its problems? | Yes: "View problems" opens the list filtered to that zone | Factory overview |
| What does "manage" mean? | Acknowledge (see Assumptions) | Active problems |
| How should filtering, grouping and sorting work at volume? | Group by machine, filter by severity and zone with counts, collapse acknowledged | Active problems |
| What if an acknowledge request fails? | Revert the row and say it is still unacknowledged; a live alert the server doesn't know stays acknowledged "on this screen only" | Active problems |
| How do live events and REST data combine? | REST is the baseline; live merges in by id; names always from the lookup; an acknowledgement is never undone | Real-time |
| What does the operator see when the connection drops? | Red banner "Offline, showing data from HH:MM"; nothing cleared; data dimmed; full refetch on reconnect | Real-time |
| How to avoid distracting movement? | Freeze the list order while someone reads; numbers update in place without animation | Real-time |
| Which visualization fits, and what does it leave out? | Grouped grid. Leaves out physical layout and line flow: the data has no positions or station order | Topology |
| Which source wins when they disagree? | The machine list; the zone config only for names | Topology |

## 3. Appendix

### Starter data issues

| Finding | Need | Handling |
| --- | --- | --- |
| alt-004 sends `machine_name`, not `machineName` | N6 | Name from the machine list; tagged |
| alt-005 timestamp is 1969 | N6 | "Time unknown", sorted last in its group; tagged |
| alt-006 lists an Assembly machine under Welding Bay | N6 | Zone from the machine's real zone; tagged |
| Painting config says 4 machines, 3 report | N2 | Counted from machines; both numbers shown |
| Zone health is a fixed field | N2 | Derived from machines and open problems |
| Live alerts send the zone id as the zone name | N8 | Zone name from the zone list |
| Live alerts unknown to the server (acknowledge 404) | N8 | Kept on screen; "acknowledged on this screen only" |
| WebSocket hook never disconnects, keeps a stale callback | N7, N8 | Fixed; disconnects with the last subscriber |
| Live telemetry can go negative | N2 | Clamped to 0, rounded, units shown |

### Build order

1. ~~Calm updates: frozen order and "N new problems" chip (N3)~~ done
2. ~~Group by machine; collapse acknowledged (N3)~~ done
3. ~~Keep data on screen when a refresh fails; dim it while offline (N5, N7)~~ done
4. ~~Raw data view (N11)~~ done
5. ~~"What to check" per alert type (N10)~~ done
6. Polish: dates older than a day as a date, not "459 days ago"; floor map uses the same machine detail

### Out of scope

Resolve, assign and who-acknowledged (need a backend and login); alert history and trends;
thresholds from the backend; physical floor layout; sound alerts.
