import type { MachineGroup } from "../lib/groups";
import { MachineDetail } from "./MachineDetail";
import { PanelSection, SectionLabel } from "./SectionLabel";
import { WhatToCheck } from "./WhatToCheck";

/**
 * Everything behind one machine's row, in the order an operator needs it:
 * readings (why), what to check for its worst problem (what next, N10), then recent events.
 * Raw alert data (N11) sits on each problem line.
 */
export function GroupDetail({ group, now }: { group: MachineGroup; now: number }) {
  const worst = group.open[0] ?? group.acknowledged[0];
  return (
    <MachineDetail machineId={group.machineId} now={now}>
      {worst && (
        <PanelSection>
          <SectionLabel>What to check</SectionLabel>
          <WhatToCheck problem={worst} />
        </PanelSection>
      )}
    </MachineDetail>
  );
}
