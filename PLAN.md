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
| N12 | See how the shift went, not just now | Added from review: the plant manager wants an overview of running status over time | Plant manager | Our design |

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
- The line runs Assembly → Welding → Painting → Packaging. The data has no positions or station order, so the layout config sets them.
- Acknowledged means someone is on it, not that it is fixed.

## 2. Proposed solution

### Screen order

One main screen. Faulty machines come first for operators; the live floor layout sits below for
supervisors and the plant manager. On a very wide wall screen the two sit side by side.

```
● Live · updated 3 s ago · 2 critical · 3 warning · 10/14 running    ← can I trust this? how bad?  N7 N1
Zones: [All 5] [Welding 3] [Packaging 1] [Assembly 1]                  ← narrow down                 N3

NEEDS SOMEONE NOW                                                      ← which machine first?        N3
 ⛔ Box Press #1    Packaging · Stopped · Hydraulic pressure    [Acknowledge]
 ⛔ Spot Welder #2  Welding · Stopped · 1 critical, 1 warning   [Acknowledge all]
WARNINGS (5 of 12)                                  Show 7 more
 ⚠ Arc Welder #1   Welding · Vibration above normal             [Acknowledge]
BEING HANDLED (2) ▸                                                    ← acknowledged, still faulty  N4

FLOOR LAYOUT (live)                                                    ← where is trouble?           N9
 [Assembly ✔ ■■■■] → [Welding ✖ ■□■] → [Painting ✔ ■■■] → [Packaging ✖ ■□■■]

Click any machine (list or layout) → side panel: problems, readings vs normal,
what to check, recent events, raw data                                                              N10 N11
```

Can wait (on the layout only, or one click away): machines with only info alerts, machines in
planned maintenance, readings, recent events, raw data.

### How it maps to user needs

| Need | Solution | Status |
| --- | --- | --- |
| N1 State within seconds | One status line with totals; live floor layout with each zone's health as symbol + word + colour | Built |
| N2 Trust the numbers | Counts and health computed from machines and alerts, not the zone config; mismatches shown (Painting: config 4, 3 reporting) | Built |
| N3 Find critical problems fast | Faulty machines on top in 3 bands: Needs someone now (all shown), Warnings (first 5, then Show more), Being handled (collapsed); zone chips with counts; new problems held behind a chip | Built |
| N4 Track what is handled | Being handled band: acknowledged machines that are still faulty stay visible until fixed | Built |
| N5 No unexplained blank screen | Loading, error and empty states say what happened and what to do; data kept on screen if a refresh fails | Built |
| N6 Trust each alert | Every alert normalized on arrival; name and zone taken from the machine list; bad data tagged "Data issue" | Built |
| N7 Know it is current | Status line: Connecting, Live, Waiting or Offline, plus "updated N s ago"; offline dims the screen | Built |
| N8 Live and loaded agree | REST and live alerts share one normalizer and one store; merged by id, no duplicates; list capped for long sessions | Built |
| N9 See clusters | Live floor layout in line order (Assembly → Welding → Painting → Packaging) with flow arrows; a stopped station stands out; clicking a zone filters the list | Built |
| N10 No outside knowledge | Side panel: readings against normal ranges, out-of-range ones in words; "what to check" steps and a safety line per alert type | Built |
| N11 Raw data | Raw alert payload and any corrections, on each problem in the side panel | Built |
| N12 How the shift went | Shift history tab: availability, stops, alerts; machine state timeline; alerts per hour, all derived from events and alerts. No OEE, since the API lacks planned time, cycle time and scrap counts | Built |

### Design decisions

| Question | Decision | Source |
| --- | --- | --- |
| What should an operator see first, and what can wait? | Faulty machines first, the floor layout second (see Screen order) | Factory overview |
| What counts as a faulty machine? | Stopped in error, or has an open critical or warning alert. Info-only and planned maintenance show on the layout only | Our design |
| What happens when data is loading, unavailable or empty? | Each state names what happened and the next step; a failed refresh keeps the last data | Factory overview |
| Should a zone link to its problems? | Yes: clicking a zone on the layout or a zone chip filters the list | Factory overview |
| What does "manage" mean? | Acknowledge (see Assumptions). Acknowledged is not fixed: the machine moves to Being handled and stays visible while still faulty | Active problems |
| How should filtering, grouping and sorting work at volume? | One row per machine; 3 bands by urgency; warnings capped at 5 with Show more; zone chips with counts | Active problems |
| What if an acknowledge request fails? | Revert the row and say it is still unacknowledged; a live alert the server doesn't know stays acknowledged "on this screen only" | Active problems |
| How do live events and REST data combine? | REST is the baseline; live merges in by id; names always from the lookup; an acknowledgement is never undone | Real-time |
| What does the operator see when the connection drops? | Status line "Offline, showing data from HH:MM"; nothing cleared; screen dimmed; full refetch on reconnect | Real-time |
| How to avoid distracting movement? | New problems held behind a chip; numbers update in place without animation | Real-time |
| Which visualization fits, and what does it leave out? | Zones left to right in line order with flow arrows, machines inside. Positions come from a small layout config marked as assumed; unknown zones and machines are placed automatically. Leaves out exact physical positions and distances | Topology |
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

1. Done: first version of all 4 tickets, grouping by machine, held updates, guidance, raw data, polish
2. Done: one main screen; status line with totals; Problems and Floor map tabs removed (old links redirect)
3. Done: faulty-machine list in 3 bands with zone chips (N3, N4)
4. Done: floor layout in line order from a layout config, linked to the list and the side panel (N1, N9)
5. Done: list and layout side by side on very wide screens
6. Next: README updated for the panel

### Out of scope

Resolve, assign and who-acknowledged (need a backend and login); alert history and trends;
thresholds from the backend; physical floor layout; sound alerts.
