import { Button } from "@chakra-ui/react";
import type { Problem } from "../lib/model";

/** Announces problems held back so the list doesn't jump; one click shows them. */
export function NewProblemsChip({ fresh, onShow }: { fresh: Problem[]; onShow: () => void }) {
  const open = fresh.filter((p) => !p.acknowledged);
  if (open.length === 0) return null;
  const critical = open.filter((p) => p.severity === "critical").length;
  const label = `${open.length} new problem${open.length > 1 ? "s" : ""}${critical ? ` (${critical} critical)` : ""}`;
  return (
    <Button
      onClick={onShow}
      size="xs"
      h="26px"
      px={3}
      variant="chip"
      borderRadius="full"
      fontSize="12px"
      {...(critical
        ? {
            bg: "alarm.criticalBg",
            borderColor: "alarm.critical",
            color: "alarm.critical",
            _hover: { bg: "alarm.criticalBg", color: "fg.primary" },
          }
        : {})}
      aria-live="polite"
      data-testid="new-problems-chip"
    >
      <span aria-hidden>↑&nbsp;</span>
      {label} · Show
    </Button>
  );
}
