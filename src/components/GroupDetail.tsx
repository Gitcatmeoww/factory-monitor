import { Stack } from "@chakra-ui/react";
import type { MachineGroup } from "../lib/groups";
import { MachineDetail } from "./MachineDetail";
import { WhatToCheck } from "./WhatToCheck";

/**
 * Everything behind one machine's row, in the order an operator needs it:
 * readings and recent events (why), then what to check for its worst problem (what next, N10).
 * Raw alert data (N11) sits on each problem line.
 */
export function GroupDetail({ group, now }: { group: MachineGroup; now: number }) {
  const worst = group.open[0] ?? group.acknowledged[0];
  return (
    <MachineDetail machineId={group.machineId} now={now}>
      <Stack spacing={4}>
        {worst && <WhatToCheck problem={worst} />}
      </Stack>
    </MachineDetail>
  );
}
