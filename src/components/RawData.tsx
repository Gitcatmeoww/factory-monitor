import { Box, Button, ListItem, Text, UnorderedList } from "@chakra-ui/react";
import { useId, useState } from "react";
import type { Problem } from "../lib/model";
import { DATA_ISSUE_TEXT } from "./ProblemList";

const SOURCE_LABEL: Record<Problem["source"], string> = { api: "API", live: "Live" };

/** Pretty JSON, or a readable string when the payload can't be serialized (cycles, BigInt). */
export function formatRaw(raw: unknown): string {
  try {
    return JSON.stringify(raw, null, 2) ?? String(raw);
  } catch {
    return String(raw);
  }
}

/** The alert exactly as received plus any corrections made, one click away (N11). */
export function RawData({ problem }: { problem: Problem }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <Box>
      <Button
        size="xs"
        variant="ghost"
        color="fg.muted"
        fontWeight={500}
        px={1}
        _hover={{ bg: "bg.hover", color: "fg.primary" }}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">{open ? "▾" : "▸"}&nbsp;</span>
        Raw data
      </Button>
      {open && (
        <Box id={panelId} mt={1} fontSize="12px">
          {problem.issues.length > 0 && (
            <Box mb={2}>
              <Text fontWeight={600} color="fg.secondary">
                Corrections made
              </Text>
              <UnorderedList color="fg.secondary">
                {problem.issues.map((issue) => (
                  <ListItem key={issue}>{DATA_ISSUE_TEXT[issue]}</ListItem>
                ))}
              </UnorderedList>
            </Box>
          )}
          <Text color="fg.muted">
            Source: {SOURCE_LABEL[problem.source]} · Received timestamp: {problem.timestamp}
          </Text>
          <Box
            as="pre"
            mt={1}
            p={2}
            bg="bg.canvas"
            color="fg.secondary"
            border="1px solid"
            borderColor="border.subtle"
            borderRadius="6px"
            fontFamily="mono"
            fontSize="12px"
            overflowX="auto"
            whiteSpace="pre"
          >
            {formatRaw(problem.raw)}
          </Box>
        </Box>
      )}
    </Box>
  );
}
