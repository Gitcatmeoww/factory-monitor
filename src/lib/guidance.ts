// "What to check" guidance so a new operator can act on an alert without outside knowledge (N10).
//
// ILLUSTRATIVE ONLY: the alert data has no error codes. The PM said in scoping that hypothetical
// codes are fine for the demo, so these codes, titles and steps are made up to show the idea; a real
// catalogue would come from the plant's maintenance procedures.
//
// Alerts are classified by keywords in their message (case-insensitive). Rules are checked in
// order and the first match wins, so more specific rules come first (e.g. "Coolant temperature"
// is a coolant problem, not a general temperature one; "Electrode wear" is a welding problem).

import type { Problem, Severity, TelemetryKey } from "./model";

export interface Guidance {
  code: string;
  title: string;
  steps: string[]; // 2-3 plain-language checks, safest first
  safety?: string;
  relatedReading?: TelemetryKey;
}

interface Rule extends Guidance {
  match: RegExp;
  severities?: Severity[]; // only applies to these severities; all when omitted
}

const LOCKOUT = "Stop the machine and lock out before opening panels.";

/** Shown on any critical alert whose rule has no safety line of its own. */
export const CRITICAL_SAFETY = "Keep clear of the machine until a supervisor says it is safe.";

const RULES: Rule[] = [
  {
    code: "E-STOP",
    title: "Emergency stop or collision",
    match: /emergency stop|e-stop|collision|interlock/i,
    steps: [
      "Keep everyone clear of the machine.",
      "Look for people, parts or tools in the work area.",
      "Call a supervisor before resetting the stop.",
    ],
    safety: "Do not reset or restart until the area is checked.",
  },
  {
    code: "I-LOG",
    title: "Status note, no action needed",
    severities: ["info"],
    match: /\b(passed|complete|completed|logged|loaded|updated|adjusted|cleaned|milestone|handover|idle)\b/i,
    steps: ["Read the note; no action is needed.", "Mention it at shift handover if unusual."],
  },
  {
    code: "I-MAINT",
    title: "Maintenance coming up",
    severities: ["info"],
    match: /maintenance|calibration|filter|lubrication|firmware|replacement|\bdue\b/i,
    steps: [
      "Note the due time in the shift log.",
      "Tell maintenance so they can plan it.",
    ],
  },
  {
    code: "E-COOL",
    title: "Coolant problem",
    match: /coolant|cooling/i,
    steps: [
      "Check the coolant level in the sight glass.",
      "Look under the machine for leaks or puddles.",
      "Watch the temperature reading for a rise.",
    ],
    relatedReading: "temperature",
  },
  {
    code: "E-TEMP",
    title: "Overheating",
    match: /overheat|temperature|thermal/i,
    steps: [
      "Do not touch hot surfaces.",
      "Check the temperature reading against its normal range.",
      "Check fans and vents are running and not blocked.",
    ],
    safety: LOCKOUT,
    relatedReading: "temperature",
  },
  {
    code: "E-AIR",
    title: "Booth air or paint conditions",
    match: /ventilation|fume|humidity|viscosity/i,
    steps: [
      "Check the booth extraction fan is running.",
      "Check the booth doors are closed.",
      "Ask a supervisor before spraying more parts.",
    ],
    safety: "Leave the booth if you smell fumes; do not re-enter.",
  },
  {
    code: "E-WELD",
    title: "Welding wear or supply problem",
    match: /electrode|\bweld|\barc\b|torch|wire feed|gas flow|spool/i,
    steps: [
      "Look at the electrode or tip for wear.",
      "Check the gas bottle and wire spool are not empty.",
      "Book a replacement with maintenance.",
    ],
  },
  {
    code: "E-BELT",
    title: "Belt, conveyor or jam",
    match: /belt|conveyor|\bjam|stall|clog|tension|\bchain\b/i,
    steps: [
      "Keep hands away from moving belts and rollers.",
      "Look for a jammed package or debris.",
      "Check the belt is centred and not slack.",
    ],
    safety: LOCKOUT,
    relatedReading: "throughput",
  },
  {
    code: "E-WEAR",
    title: "Tool wear",
    match: /\bwear\b|\bworn\b/i,
    steps: ["Check the wear figure in the alert.", "Book a tool change with maintenance."],
  },
  {
    code: "E-SENS",
    title: "Sensor or signal fault",
    match: /sensor|encoder|photo-eye|communication|signal|position unknown/i,
    steps: [
      "Check the sensor cable is plugged in.",
      "Wipe the sensor face if it is dirty.",
      "Tell maintenance if the alert repeats.",
    ],
  },
  {
    code: "E-HYD",
    title: "Hydraulic pressure",
    match: /hydraulic|pressure/i,
    steps: [
      "Stay clear of hoses and fittings.",
      "Look for oil leaks under the machine.",
      "Call maintenance; do not adjust the pressure yourself.",
    ],
    safety: LOCKOUT,
  },
  {
    code: "E-PWR",
    title: "Power or electrical",
    match: /power|voltage|current draw|electrical/i,
    steps: [
      "Do not open electrical cabinets.",
      "Check the power reading against its normal range.",
      "Call an electrician or maintenance.",
    ],
    safety: LOCKOUT,
    relatedReading: "powerDraw",
  },
  {
    code: "E-VIB",
    title: "Vibration or bearing wear",
    match: /vibration|bearing/i,
    steps: [
      "Listen for grinding or knocking noises.",
      "Check the vibration reading against its normal range.",
      "Check nothing is loose on the machine.",
    ],
    relatedReading: "vibration",
  },
  {
    code: "E-MOTN",
    title: "Position, alignment or load",
    match: /position error|\baxis\b|alignment|drift|payload|tolerance|capacity/i,
    steps: [
      "Check the part is seated in its fixture.",
      "Check the load is within the rated weight.",
      "Ask maintenance to recalibrate.",
    ],
  },
  {
    code: "E-PERF",
    title: "Running slow",
    match: /cycle time|slower|throughput/i,
    steps: [
      "Check the throughput reading against its normal range.",
      "Look for parts waiting or blocked upstream.",
    ],
    relatedReading: "throughput",
  },
];

export const FALLBACK_GUIDANCE: Guidance = {
  code: "GEN",
  title: "Unrecognised alert",
  steps: [
    "Check the machine's readings for anything out of range.",
    "Ask a supervisor or maintenance what to check.",
  ],
};

/** The catalogue's codes, for documentation and tests. */
export const GUIDANCE_CODES = RULES.map((r) => r.code);

export function guidanceFor(problem: Pick<Problem, "message" | "severity">): Guidance {
  const rule = RULES.find(
    (r) => (!r.severities || r.severities.includes(problem.severity)) && r.match.test(problem.message),
  );
  const guidance: Guidance = rule
    ? { code: rule.code, title: rule.title, steps: rule.steps, safety: rule.safety, relatedReading: rule.relatedReading }
    : FALLBACK_GUIDANCE;
  if (problem.severity === "critical" && !guidance.safety) {
    return { ...guidance, safety: CRITICAL_SAFETY };
  }
  return guidance;
}
