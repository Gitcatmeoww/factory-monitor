import type { CSSProperties, ReactElement } from "react";
import type { Machine } from "../types";

export interface MachineGlyphProps {
  type: Machine["type"];
  /** Outline colour (any CSS colour, including var(--chakra-colors-...)). */
  stroke: string;
  /** Body fill colour. */
  fill: string;
  /** Rendered size in SVG user units; the drawings are authored in a 64x64 box centred on 0,0. */
  size?: number;
}

const BASE = 64;

/**
 * Top-down plan-view symbols for each machine type, centred on the current origin. Purely
 * decorative: the surrounding button carries the accessible name.
 */
export function MachineGlyph({ type, stroke, fill, size = BASE }: MachineGlyphProps) {
  const body = { stroke, fill, strokeWidth: 1.6 };
  const line = { stroke, fill: "none", strokeWidth: 1.6, strokeLinecap: "round" as const };
  return (
    <g transform={`scale(${size / BASE})`} aria-hidden="true" data-glyph={type}>
      {SHAPES[type]?.(body, line) ?? <rect x={-26} y={-22} width={52} height={44} rx={4} style={body} />}
    </g>
  );
}

type Style = CSSProperties;

const SHAPES: Record<Machine["type"], (body: Style, line: Style) => ReactElement> = {
  // Enclosed machining centre: cabinet, viewing window, spindle head, control pendant.
  cnc_mill: (body, line) => (
    <>
      <rect x={-27} y={-22} width={54} height={44} rx={6} style={body} />
      <rect x={-19} y={-14} width={26} height={28} rx={2} style={line} />
      <circle cx={-6} cy={0} r={7} style={line} />
      <circle cx={-6} cy={0} r={2.5} style={{ ...line, fill: line.stroke as string }} />
      <rect x={14} y={-14} width={8} height={12} rx={1.5} style={line} />
      <path d="M14 6h8M14 10h8" style={line} />
    </>
  ),
  // Six-axis robot in a guarded cell: dashed fence, base, two arm segments, gripper.
  robotic_arm: (body, line) => (
    <>
      <rect x={-29} y={-29} width={58} height={58} rx={3} style={{ ...line, strokeDasharray: "3 3", opacity: 0.6 }} />
      <circle cx={-10} cy={10} r={12} style={body} />
      <path d="M-10 10L8 -8" style={{ ...line, strokeWidth: 6 }} />
      <path d="M8 -8L21 -2" style={{ ...line, strokeWidth: 4 }} />
      <circle cx={-10} cy={10} r={4} style={line} />
      <circle cx={8} cy={-8} r={3.5} style={{ ...body, strokeWidth: 1.4 }} />
      <path d="M21 -2l4 -4M21 -2l4 4" style={line} />
    </>
  ),
  // Short belt section with end drums and rollers.
  conveyor: (body, line) => (
    <>
      <rect x={-28} y={-11} width={56} height={22} rx={11} style={body} />
      <path d="M-14 -11v22M-6 -11v22M2 -11v22M10 -11v22M18 -11v22" style={{ ...line, opacity: 0.55 }} />
      <circle cx={-19} cy={0} r={4} style={line} />
      <circle cx={19} cy={0} r={4} style={line} />
      <path d="M-4 -18l6 3l-6 3" style={{ ...line, opacity: 0.7 }} />
    </>
  ),
  // Heavy frame press: four columns and the ram in the centre.
  press: (body, line) => (
    <>
      <rect x={-25} y={-25} width={50} height={50} rx={3} style={{ ...body, strokeWidth: 2.6 }} />
      <rect x={-12} y={-12} width={24} height={24} rx={1.5} style={line} />
      <path d="M-12 -12L12 12M12 -12L-12 12" style={{ ...line, opacity: 0.45 }} />
      {[-19, 19].flatMap((x) =>
        [-19, 19].map((y) => <rect key={`${x}${y}`} x={x - 3.5} y={y - 3.5} width={7} height={7} style={{ ...line, fill: line.stroke as string }} />),
      )}
    </>
  ),
  // Power-source cabinet, torch lead to the fixture, spark mark at the arc.
  welder: (body, line) => (
    <>
      <rect x={-28} y={-18} width={18} height={36} rx={2} style={body} />
      <path d="M-24 -10h10M-24 -5h10" style={line} />
      <rect x={6} y={-4} width={22} height={20} rx={2} style={body} />
      <path d="M-10 6C-2 6 2 -14 14 -12" style={line} />
      <path d="M17 -10l4 -4M18 -7h6M15 -14l1 -5" style={{ ...line, strokeWidth: 1.3 }} />
    </>
  ),
  // Booth enclosure with an exhaust grille and a nozzle fanning spray across the part.
  spray_booth: (body, line) => (
    <>
      <rect x={-27} y={-24} width={54} height={48} rx={4} style={body} />
      <path d="M-21 -24v-4h42v4" style={line} />
      <circle cx={-15} cy={0} r={4} style={{ ...line, fill: line.stroke as string }} />
      <path d="M-11 0L20 -15M-11 0L21 0M-11 0L20 15" style={{ ...line, strokeDasharray: "2 3" }} />
      <path d="M22 -17v34" style={{ ...line, strokeWidth: 2.4 }} />
    </>
  ),
};
