import { ChakraProvider } from "@chakra-ui/react";
import { theme } from "../theme";
import { cleanup, render, type RenderOptions } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach } from "vitest";

// Vitest globals are off, so Testing Library can't register its own cleanup: do it here.
afterEach(cleanup);

/** Render inside ChakraProvider so Chakra components get their theme. */
export function renderWithChakra(ui: ReactElement, options?: RenderOptions) {
  return render(<ChakraProvider theme={theme}>{ui}</ChakraProvider>, options);
}
