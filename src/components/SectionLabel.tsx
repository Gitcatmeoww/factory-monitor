import { Flex, Text, type FlexProps } from "@chakra-ui/react";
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
      fontSize="10px"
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
