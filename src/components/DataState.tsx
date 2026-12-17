import { Box, Button, Skeleton, Stack, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";

interface DataStateProps<T> {
  what: string; // plain noun, e.g. "problems"
  isLoading: boolean;
  error: unknown;
  data: T | undefined;
  isEmpty?: (d: T) => boolean;
  emptyMessage?: string;
  emptyHint?: string;
  onRetry?: () => void;
  children: (data: T) => ReactNode;
}

/** One place for loading / error / empty / data, so every view words them the same way. */
export function DataState<T>({
  what,
  isLoading,
  error,
  data,
  isEmpty,
  emptyMessage,
  emptyHint,
  onRetry,
  children,
}: DataStateProps<T>) {
  // Data already on screen wins over a background refetch error/loading: never clear what the operator sees.
  if (data === undefined) {
    if (error) {
      return (
        <Box
          role="alert"
          bg="bg.panel"
          border="1px solid"
          borderColor="border.subtle"
          borderLeft="4px solid"
          borderLeftColor="alarm.critical"
          borderRadius="6px"
          px={4}
          py={3}
        >
          <Text fontSize="14px" fontWeight={600} color="fg.primary">
            <Box as="span" aria-hidden="true" color="alarm.critical">
              ◆{" "}
            </Box>
            Couldn't load {what}.
          </Text>
          <Text mt={1} fontSize="13px" color="fg.secondary">
            Check the connection, then retry.
          </Text>
          {onRetry && (
            <Button mt={3} size="sm" variant="ack" onClick={onRetry}>
              Retry
            </Button>
          )}
        </Box>
      );
    }
    if (isLoading) {
      return (
        <Stack role="status" aria-live="polite" spacing={2}>
          <Text fontSize="11px" fontWeight={600} letterSpacing="0.08em" textTransform="uppercase" color="fg.muted">
            Loading {what}…
          </Text>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height="56px" borderRadius="6px" startColor="bg.raised" endColor="bg.hover" />
          ))}
        </Stack>
      );
    }
  }

  if (data === undefined || (isEmpty ? isEmpty(data) : false)) {
    return (
      <Box
        bg="bg.panel"
        border="1px solid"
        borderColor="border.subtle"
        borderRadius="6px"
        px={4}
        py={5}
        textAlign="center"
      >
        <Text fontSize="14px" fontWeight={500} color="fg.secondary">
          {emptyMessage ?? `No ${what} right now`}
        </Text>
        {emptyHint && (
          <Text mt={1} fontSize="12px" color="fg.muted">
            {emptyHint}
          </Text>
        )}
      </Box>
    );
  }

  return <>{children(data)}</>;
}
