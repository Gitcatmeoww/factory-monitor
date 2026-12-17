import { Box, Flex, Text, type BoxProps, type FlexProps } from "@chakra-ui/react";
import type { ReactNode } from "react";

/**
 * Small uppercase section label with an optional count and a hairline divider, e.g.
 * "NEEDS SOMEONE NOW · 2". The one heading style for lists and panels, so sections read alike.
 */
export function SectionLabel({
  children,
  count,
  as = "h3",
  aside,
  ...rest
}: { children: ReactNode; count?: number; as?: "h2" | "h3" | "h4"; aside?: ReactNode } & Omit<FlexProps, "as">) {
  return (
    <Flex align="center" gap={3} mb={2} {...rest}>
      <Text
        as={as}
        fontSize="11px"
        fontWeight={600}
        letterSpacing="0.08em"
        textTransform="uppercase"
        color="fg.secondary"
        whiteSpace="nowrap"
        m={0}
      >
        {children}
        {count !== undefined && ` · ${count}`}
      </Text>
      <Flex flex="1" h="1px" bg="border.subtle" aria-hidden="true" />
      {aside}
    </Flex>
  );
}

/** Small outlined uppercase tag (STOPPED, NEW, LIVE, ACKNOWLEDGED). Colour defaults to muted grey. */
export function StateTag({ children, color = "fg.muted", ...rest }: { children: ReactNode; color?: string } & FlexProps) {
  return (
    <Flex
      as="span"
      display="inline-flex"
      align="center"
      h="18px"
      px="6px"
      border="1px solid"
      borderColor={color}
      color={color}
      borderRadius="4px"
      fontSize="11px"
      fontWeight={600}
      letterSpacing="0.06em"
      textTransform="uppercase"
      whiteSpace="nowrap"
      flexShrink={0}
      {...rest}
    >
      {children}
    </Flex>
  );
}

/**
 * One card per panel section (Problems, Live readings, What to check, Recent events), so each
 * reads as its own block on the darker drawer background instead of one long scroll of text.
 */
export function PanelSection({ children, ...rest }: { children: ReactNode } & BoxProps) {
  return (
    <Box
      as="section"
      bg="bg.panel"
      border="1px solid"
      borderColor="border.subtle"
      borderRadius="8px"
      px={4}
      pt={3}
      pb={4}
      {...rest}
    >
      {children}
    </Box>
  );
}

/**
 * Title of a top-level panel ("Machines needing attention", "Floor"): larger and brighter than the
 * small uppercase section labels inside, so the two main areas of the screen are found first.
 */
export const PANEL_TITLE = {
  as: "h2",
  fontSize: "18px",
  lineHeight: "24px",
  fontWeight: 600,
  letterSpacing: "-0.01em",
  color: "fg.primary",
  m: 0,
} as const;
