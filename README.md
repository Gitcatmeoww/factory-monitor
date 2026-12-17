# 🏭 Factory Monitor

One screen that answers an operator's first question on a bad shift — **"which machine needs me, and what do I do about it?"** — plus a shift overview for the plant manager.

Built on the provided starter (React 18 · TypeScript strict · Vite · Chakra UI v2 · React Query · MSW). Planning and decisions live in [`PLAN.md`](PLAN.md) and [`NOTES.md`](NOTES.md).

![Live floor](docs/screenshots/live-floor.png)

---

## 🚀 Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run check    # typecheck + all tests
```

**Demo switches** (browser console):

| Call | What it shows |
| --- | --- |
| `__setAlertScenario("stress")` | A bad day: ~50 alerts; new ones are held behind an "N new problems" chip |
| `__setAlertScenario("empty")` / `("default")` | Calm floor / back to normal |
| `__dropConnection()` / `__restoreConnection()` | Live feed lost: banner, dimmed screen, data kept |

---

## 🧭 Design thinking

**Users** (from the scoping conversation): floor operators (novice to experienced), shift supervisors, the plant manager. A bad day is 50–60 alerts; the ask is fewest clicks and a UI that explains itself.

**From needs to decisions** — each need has an ID (N1–N12) traced through [`PLAN.md`](PLAN.md):

| User need | Decision | Why |
| --- | --- | --- |
| Find the machine that needs me *now* (N3) | Group alerts **by machine**, in 3 bands: *Needs someone now* (all shown) · *Warnings* (first 5) · *Being handled* (collapsed) | 50 alerts collapse to ~14 machines; the worst are never below the fold |
| Don't lose track of handled work (N4) | Acknowledged ≠ fixed: acknowledged machines stay visible until they recover | Avoids "someone acked it, nobody fixed it" |
| See where trouble clusters (N9) | Live **floor plan** in line order with the conveyor, equipment shapes and a "queue" marker before a stopped station | Shows downstream impact, not just a list |
| Trust the screen (N7, N8) | Connection state in the header; offline banner + dimmed data; one store merges REST and live feed | A stale screen that looks live is worse than none |
| Fix it without outside knowledge (N10, N11) | Side panel: readings as **range gauges**, "what to check" steps + safety line per error code, raw payload | Self-sufficient UI, as asked in scoping |
| How did the shift go? (N12) | **Shift history** tab: availability, stops, state timeline, alerts per hour | Plant manager needs trends, not just *now* |

**Visual language — ISA-101 "high-performance HMI".** Grey is normal; colour only means something is wrong (red critical, amber warning). Running machines get just a small green lamp, so 10 healthy machines never drown out 2 faulted ones. Text clears WCAG AA contrast; status is never colour alone (word + symbol too).

**Things deliberately *not* built:** OEE donuts — OEE needs planned time, ideal cycle time and scrap counts the API doesn't have, so the numbers would be invented. Zone colours — hue is reserved for status.

---

## 🏗️ Architecture

```
MSW (REST + WebSocket mock)
   │
   ▼
src/hooks/*            React Query fetchers + one shared WebSocket subscription
   │
   ▼
src/state/FactoryData  ONE store: merges REST + live alerts, normalizes them,
   │                   optimistic acknowledge with rollback, connection state
   ▼
src/lib/*              PURE functions — all the logic, no React:
   │                   alerts (normalize/sort/merge) · bands · groups · telemetry ranges
   │                   layout · history · guidance · time
   ▼
src/components/*       Presentational; props in, events out
src/pages/             Floor (live) · ShiftHistory
```

Key choices:
- **Logic in `lib/`, not components.** Banding, normalization, the floor layout and shift history are plain functions over data — easy to test, easy to reuse.
- **Normalize at the edge.** Every alert passes one `normalizeAlert` on arrival (REST or live). The starter data's planted problems — a `machine_name` field, a 1969 timestamp, wrong zone names, live alerts with zone ids as names — are fixed or flagged *"Data issue"* once, not in each component.
- **Theme tokens only.** Components use semantic tokens (`alarm.critical`, `fg.muted`, …) from [`src/theme.ts`](src/theme.ts); a palette change is one file.
- **URL holds view state.** `?zone=` and `?machine=` make any view shareable; old starter routes redirect with their filters.
- **Assumptions are config, not code.** Floor order and machine positions ([`src/config/floorLayout.ts`](src/config/floorLayout.ts)) and normal operating ranges ([`src/lib/telemetry.ts`](src/lib/telemetry.ts)) are marked as assumptions; unknown zones/machines still render.

---

## 🧪 Testing

`npm run check` runs the TypeScript compiler and the full Vitest suite (Vitest + Testing Library + jsdom).

| Layer | What's covered | Where |
| --- | --- | --- |
| Pure logic | Normalization of every planted data issue, banding, sorting, merging, telemetry ranges, gauge scale, floor layout, shift history (incl. a test against the real mock data) | `src/lib/*.test.ts` |
| State | Store merging, optimistic acknowledge + rollback, connection states, WebSocket subscribe/unsubscribe | `src/state`, `src/hooks` |
| Components | Rendering, keyboard access, aria labels, empty/error/loading states | `src/components/**/*.test.tsx` |
| Pages | Real user flows: filter by zone (chip or floor plan), open a machine, acknowledge, deep links | `src/pages/*.test.tsx` |

Tests assert on what the user sees and on accessible names (`getByRole`), not on implementation details.

---

## 🔭 Next steps

- Real operating limits and floor layout from plant engineering (currently assumed).
- One time zone across the app (live view is local time, history is UTC).
- Acknowledge for live-feed alerts needs API support (the mock returns 404 for them; the UI rolls back and says so).
- Escalation: notify a supervisor when a critical machine stays unacknowledged.

**Maintainability follow-ups** (from a code review at the end of the session; quick wins already done):
- One status map (`lib/status.ts`) for label + colour per machine state, shared by the floor plan, the side panel and the history view; today they are three maps and the wording differs ("Fault" vs "Stopped (error)").
- Move the floor-plan geometry (`planFloor` and its constants) out of `FloorLayout.tsx` into `lib/layout.ts` so it gets unit tests; split `Bay` and `MachineNode` into their own files.
- Split `MachineDetail` into a data container and a pure view, like the rest of the components.
- Text styles in the theme (caption, muted) instead of repeated `fontSize="12px"`.

---

<details>
<summary>📎 Starter reference: API endpoints</summary>

| Endpoint | Method | Returns |
|---|---|---|
| `/api/factory/status` | GET | `FactoryStatus` |
| `/api/zones` | GET | `Zone[]` |
| `/api/zones/:zoneId/machines` | GET | `Machine[]` for that zone |
| `/api/machines/:machineId` | GET | Single `Machine` |
| `/api/alerts` | GET | `Alert[]` (`?severity=`, `?zone=`) |
| `/api/events` | GET | `FactoryEvent[]` |
| `/api/alerts/:alertId/acknowledge` | POST | `{ success: true }` |

The WebSocket mock pushes telemetry every ~3 s and a new alert ~every 15 s (30% chance). Types are in `src/types.ts`.

</details>
