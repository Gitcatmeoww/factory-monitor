import {
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerHeader,
  DrawerOverlay,
  HStack,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useMemo } from "react";
import { groupByMachine } from "../lib/groups";
import { formatProblemTime } from "../lib/time";
import { useFactoryData, useNow } from "../state/FactoryData";
import { GroupDetail } from "./GroupDetail";
import { MachineDetail } from "./MachineDetail";
import { ProblemList } from "./ProblemList";

/**
 * One machine, everything an operator needs to act: its problems (acknowledge here), live
 * readings against normal ranges, what to check, recent events and raw data. Opened from the
 * faulty-machine list and from the floor layout, so both lead to the same place.
 */
export function MachinePanel({ machineId, onClose }: { machineId: string | null; onClose: () => void }) {
  const data = useFactoryData();
  const now = useNow();
  const machine = machineId ? data.lookup?.machines.get(machineId) : undefined;
  const group = useMemo(() => {
    if (!machineId) return undefined;
    const { active, handled } = groupByMachine(data.problems.filter((p) => p.machineId === machineId));
    return active[0] ?? handled[0];
  }, [data.problems, machineId]);
  const problems = group ? [...group.open, ...group.acknowledged] : [];

  return (
    <Drawer isOpen={!!machine} onClose={onClose} placement="right" size="lg">
      <DrawerOverlay />
      <DrawerContent>
        <DrawerCloseButton />
        <DrawerHeader>
          <HStack spacing={3}>
            <Text>{machine?.name}</Text>
            <Text fontSize="md" fontWeight="normal" color="gray.600">
              {machine && (data.lookup?.zones.get(machine.zoneId)?.name ?? machine.zoneId)}
            </Text>
          </HStack>
        </DrawerHeader>
        <DrawerBody>
          {machine && (
            <Stack spacing={5}>
              {problems.length > 0 ? (
                <ProblemList
                  problems={problems}
                  now={now}
                  formatTime={formatProblemTime}
                  onAcknowledge={data.acknowledge}
                  pendingIds={data.pendingIds}
                />
              ) : (
                <Text>✔ No problems reported for this machine.</Text>
              )}
              {group ? <GroupDetail group={group} now={now} /> : <MachineDetail machineId={machine.id} now={now} />}
            </Stack>
          )}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}
