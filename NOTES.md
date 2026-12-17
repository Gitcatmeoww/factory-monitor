# Notes

Running log of decisions, assumptions, surprises and next steps. The plan is in `PLAN.md`
(needs N1–N11 are defined there).

## Log

| Time | What happened | Why |
| --- | --- | --- |
| 09:33 | Read the tickets and audited the starter's data and code before designing | The tickets hint at planted data problems ("odd dates", "wrong area"); finding them first shaped the data layer |
| 09:36 | Built a first slice of all four tickets on one shared data layer | Get a runnable baseline early, then iterate on the experience |
| 09:49 | Paused building to rework the design; rewrote the plan around the tickets | The PM stressed UX and product thinking; the first plan listed features but didn't map them to ticket asks |
| 10:15 | Restructured the plan as user understanding → needs (N1–N11) → solution mapped to needs | Every design choice should trace to a user need or a ticket quote |
| 10:15 | Made "group by machine" and "freeze order while reading" the next priorities | N3: 50+ alerts come from at most 14 machines, and operators fix machines; the realtime ticket asks to avoid distracting movement |
| 10:18 | Problems list is now one row per machine; 50 alerts fit on about 14 rows | Operators fix machines; one click acknowledges a machine's problems |
| 10:18 | New problems are held behind a chip ("27 new problems (4 critical) · Show") instead of reordering the list | Realtime ticket: avoid distracting movement. Trade-off: a new critical waits for one click. Mitigations: the chip turns red and counts criticals, and the headline numbers and zone cards update immediately. If nothing is on screen, new problems appear directly |
| 10:18 | Added hypothetical error codes with 2–3 "what to check" steps and a safety line | N10: new operators shouldn't need outside knowledge. The PM confirmed hypothetical codes are fine; real ones would come from the machine documentation |
| 10:18 | Each alert has a "Raw data" view showing the payload as received and any corrections made | N11: experienced operators want the raw data; it also explains every "Data issue" tag, which a hover tooltip couldn't do on a touch screen |
| 10:18 | After first load, a failed refresh keeps the last data; offline dims the screen; startup shows "Connecting…" | N5, N7: never a blank or misleading screen |
| 10:24 | Floor map tiles open a side panel with that machine's problems, readings and guidance | N9: the map should be a way into the problem, not a dead end; it reuses the same components, so it can't disagree |
| 10:24 | Times older than a day show the date only ("2025-09-14 03:28"), not "459 days ago" | Relative time is only useful within a shift; the mock data is from 2025 |
| 10:35 | Moved to one main screen: faulty machines on top in 3 bands (Needs someone now, Warnings, Being handled), live floor layout below in line order | Primary goal is finding the faulty machine; three views showed the same data three times. Acknowledged is not fixed, so handled-but-still-faulty machines stay visible. The layout follows the sequential line the PM described; positions are an assumed config |
| 10:42 | Built the one screen; removed the Dashboard, Problems and Floor map pages, the unused starter hooks and the sample card | One place to look; old URLs redirect with their filters. Zone and machine selection live in the URL so a view can be shared. 50 alerts land as 9 / 4 / 1 machines across the 3 bands |
| 10:50 | Visual redesign: dark control-room theme following ISA-101 high-performance HMI (grey is normal, colour only for abnormal); compact alarm-table rows; one header with live status and headline numbers; the floor drawn as a plan view | Feedback: the UI looked naive and everything competed for attention. Industrial operator screens solve this by keeping normal equipment grey, so the one red machine is the brightest thing on screen. Dark reads well on a shared wall monitor |
| 10:58 | Raised text contrast: muted grey 3.7:1 to 7.7:1, secondary 7.0:1 to 11.2:1 on panels; smallest text 11px | Feedback: grey on black was hard to read. Grey-is-normal must not mean low contrast; all text now clears WCAG AA (4.5:1) with room to spare for a wall screen seen from a distance |
| 11:03 | Live readings shown as range gauges instead of a table: grey normal band, marker at the current value, overshoot tinted red/amber; value, range ends and High/Low stay as text | Feedback: numbers alone made people compare value to range in their head. The gauge shows how far out and which way at a glance; screen readers get the same as a sentence (role meter) |
| 11:06 | Running machines get a small green status lamp (machine drawing stays grey); each machine-panel section is its own card | Feedback: operators expect green for "running OK". Kept it to the lamp so 10 green machines don't drown out 2 red ones, a deliberate departure from strict ISA-101 grey. Cards make Problems / Readings / What to check / Events easy to tell apart |
| 11:09 | Zones told apart by zone codes 01–04 (same on the floor and the list chips), a header strip per bay, alternating floor shade and solid bay walls; a red edge on a faulted bay header | Feedback: bays blurred together. Did not give zones their own colours, because red/amber/green/blue already mean status; numbers and structure separate zones without competing with alarms |
| 11:15 | Larger panel titles for the two main areas. Added a Shift history tab for the plant manager: availability, stops, alerts, a machine state timeline and alerts per hour, all derived from the event and alert feeds | Plant manager needs trends, not just now. Deliberately no OEE donuts: OEE needs planned time, ideal cycle time and scrap counts the API does not have, so those numbers would be invented. Availability here = share of known machine-time running |
| 11:30 | Code review for maintainability: fixed the quick wins (shared UTC time helpers with tests, theme tokens for the last raw colours, removed dead `HealthBadge` and `FactoryStatus`, an outdated comment); added page-level tests for real user flows; README rewritten around design thinking, architecture and testing | Hiring manager stressed design thinking, maintainability and testing. Bigger refactors (one status map, splitting `FloorLayout`, container/view split for `MachineDetail`) listed in the README as next steps rather than rushed in the last minutes |

## How to run and check

```bash
npm install
npm run dev     # http://localhost:5173
npm run check   # typecheck + all tests
```

Demo switches in the browser console:

- `__setAlertScenario("stress" | "empty" | "default")`: 50, 0 or 6 alerts (from the starter; I made it refetch right away).
- `__dropConnection()` / `__restoreConnection()`: simulate the live feed dropping and coming back.

## Decisions

1. **One data layer every page reads from** (`src/state/FactoryData.tsx`). The dashboard, problem
   list and floor map all read the same merged, normalized data, so they can't disagree. *Gave up:*
   pages can't pick their own fetch settings. *Fine at this size:* 14 machines, at most a few
   hundred alerts.
2. **Normalize at the boundary** (`src/lib/alerts.ts`). Raw alerts (REST or live) never reach a
   component. Names and zones come from the machine and zone lists by id; bad data gets a "Data
   issue" tag explaining what was corrected. *Why:* operators said labels didn't match the floor;
   hiding bad alerts would be worse than flagging them, because a real fault might be behind one.
3. **Derive, don't trust, the summary fields.** Zone health and machine counts are computed from
   machines and open problems. `zones.json` says Painting has 4 machines, but 3 report: the card
   shows both numbers instead of picking one silently.
4. **Worst first, everywhere.** Sort: needs attention → critical → warning → info → newest. On a
   bad night (50 alerts) the open criticals are still the first rows.
5. **Acknowledged stays visible, dimmed, below unhandled.** The ticket asks for it to remain
   distinguishable; a toggle hides it when the list is long.
6. **Acknowledge is optimistic with rollback.** The row updates at once; if the server refuses, it
   goes back and a toast says so. The button is disabled while pending (no double submit).
7. **Detail expands in place** (telemetry against a normal range, plus recent events). One click
   from "what" to "why", no page change: the PM asked for few clicks and a self-sufficient UI for
   new operators.
8. **Normal ranges are mine, not the data's.** The API has no thresholds, so `src/lib/telemetry.ts`
   sets per-machine-type ranges, chosen from the mock data. In production these would come from
   the machine spec or the backend.
9. **Severity and health never rely on colour alone:** symbol + word + colour.
10. **Filters live in the URL** (`/alerts?zone=welding&severity=critical`), so a zone card links
    straight to its problems and a view can be shared.

## Assumptions

- "Manage" = acknowledge. Resolve or assign would need backend support.
- One shared monitor on the floor, readable from a distance: large numbers, plain words.
- Telemetry units: °C, mm/s, units/h, kW (inferred from the values; the types have none).
- The live feed is healthy if a message arrived in the last 10 s (telemetry arrives every ~3 s).

## Surprises in the starter, and how I handled them

| Found | Handling |
| --- | --- |
| alt-004 sends `machine_name`, not `machineName` | Name from the machine list; tagged |
| alt-005 timestamp is 1969-12-31 (before epoch) | "Time unknown", sorted last in its group; tagged |
| alt-006 says "Welding Bay" for an Assembly machine | Zone from the machine's real zone; tagged |
| Live alerts send the zone id as `zoneName` | Zone name from the zone list |
| Painting: config 4 machines, 3 report | Counted from machines; mismatch shown on the card |
| `zone.health` is static | Derived from machines and open problems |
| Live telemetry can go negative | Clamped to 0, rounded for display |
| `useFactoryWebSocket` captured the first callback forever, never disconnected | Callback via ref; disconnect when last subscriber leaves |
| Live alerts never reach the mock server: acknowledge returns 404, refetch drops them | Kept in the client store; a 404 on a live alert = "acknowledged on this screen only" |
| `__setAlertScenario` swapped data without telling the UI | Wrapped to refetch and clear state tied to old ids |
| All mock timestamps are from 2025-09-14 | Shown as-is with the date; flagged as a demo artifact, not hidden |

## Next

- A "N new problems" chip, so the list doesn't reorder under the operator during a burst.
- Server-side acknowledgement of live alerts (a backend change), plus who acknowledged and when.
- Thresholds and error codes from the backend, with a short "what to check" per code for new
  operators.
- Group repeated alerts from the same machine during a storm.
- End-to-end test (Playwright) for the 0 / 6 / 50 scenarios.
