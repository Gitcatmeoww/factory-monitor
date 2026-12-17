import {
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerHeader,
  DrawerOverlay,
  Flex,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useMemo } from "react";
import { groupByMachine } from "../lib/groups";
import { formatProblemTime } from "../lib/time";
import { useFactoryData, useNow } from "../state/FactoryData";
import { GroupDetail } from "./GroupDetail";
import { MachineDetail, MachineStatusPill } from "./MachineDetail";
import { ProblemList } from "./ProblemList";
import { PanelSection, SectionLabel } from "./SectionLabel";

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
      <DrawerOverlay bg="blackAlpha.600" />
      <DrawerContent>
        <DrawerCloseButton top={3} color="fg.secondary" _hover={{ bg: "bg.hover", color: "fg.primary" }} />
        <DrawerHeader px={5} py={3} pr={12}>
          <Flex align="center" gap={3} wrap="wrap">
            <Text as="span" fontSize="16px" fontWeight={600} color="fg.primary">
              {machine?.name}
            </Text>
            <Text as="span" fontSize="13px" fontWeight={400} color="fg.muted">
              {machine && (data.lookup?.zones.get(machine.zoneId)?.name ?? machine.zoneId)}
            </Text>
            {machine && <MachineStatusPill status={machine.status} />}
          </Flex>
        </DrawerHeader>
        <DrawerBody px={4} py={4} bg="bg.canvas">
          {machine && (
            <Stack spacing={4}>
              <PanelSection>
                <SectionLabel count={problems.length}>Problems</SectionLabel>
                {problems.length > 0 ? (
                  <ProblemList
                    problems={problems}
                    now={now}
                    formatTime={formatProblemTime}
                    onAcknowledge={data.acknowledge}
                    pendingIds={data.pendingIds}
                  />
                ) : (
                  <Text fontSize="13px" color="fg.muted">
                    <span aria-hidden="true">✓ </span>No problems reported for this machine.
                  </Text>
                )}
              </PanelSection>
              {group ? <GroupDetail group={group} now={now} /> : <MachineDetail machineId={machine.id} now={now} />}
            </Stack>
          )}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}
