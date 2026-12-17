import {
  Alert,
  AlertDescription,
  AlertIcon,
  AlertTitle,
  Box,
  Button,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";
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
        <Alert status="error" borderRadius="md" alignItems="flex-start">
          <AlertIcon />
          <Box flex="1">
            <AlertTitle fontSize="lg">Couldn't load {what}.</AlertTitle>
            <AlertDescription display="block" fontSize="md">
              Check the connection, then retry.
            </AlertDescription>
            {onRetry && (
              <Button mt={3} size="md" colorScheme="red" variant="outline" onClick={onRetry}>
                Retry
              </Button>
            )}
          </Box>
        </Alert>
      );
    }
    if (isLoading) {
      return (
        <Stack role="status" aria-live="polite" spacing={3}>
          <Text fontSize="md" color="gray.600">
            Loading {what}…
          </Text>
          <Skeleton height="48px" />
          <Skeleton height="48px" />
          <Skeleton height="48px" />
        </Stack>
      );
    }
  }

  if (data === undefined || (isEmpty ? isEmpty(data) : false)) {
    return (
      <Box borderWidth="1px" borderStyle="dashed" borderRadius="md" p={6} textAlign="center">
        <Text fontSize="lg" fontWeight="semibold">
          {emptyMessage ?? `No ${what} right now`}
        </Text>
        {emptyHint && (
          <Text mt={1} fontSize="md" color="gray.600">
            {emptyHint}
          </Text>
        )}
      </Box>
    );
  }

  return <>{children(data)}</>;
}
