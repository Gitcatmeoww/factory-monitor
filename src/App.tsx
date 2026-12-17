import type React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { Box, Flex } from "@chakra-ui/react";
import { Floor } from "./pages/Floor";
import { ShiftHistory } from "./pages/ShiftHistory";
import { StatusBar } from "./components/StatusBar";
import { FactoryDataProvider, useFactoryData } from "./state/FactoryData";
import { theme } from "./theme";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10000,
      retry: 1,
    },
  },
});

/** Old page links (e.g. a bookmarked /alerts?zone=welding) land on the one screen, filters kept. */
function ToFloor() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: "/", search }} replace />;
}

const TABS = [
  { to: "/", label: "Live floor" },
  { to: "/history", label: "Shift history" },
] as const;

/** Quiet tabs between the live floor (operators) and the shift history (plant manager). */
function ViewNav() {
  return (
    <Flex as="nav" aria-label="Views" gap={6} px={{ base: 4, md: 6 }} borderBottom="1px solid" borderColor="border.subtle" bg="bg.canvas">
      {TABS.map((t) => (
        <Box
          key={t.to}
          as={NavLink}
          to={t.to}
          end
          py="10px"
          fontSize="13px"
          fontWeight={600}
          color="fg.secondary"
          borderBottom="2px solid"
          borderColor="transparent"
          mb="-1px"
          _hover={{ color: "fg.primary" }}
          _focusVisible={{ outline: "2px solid", outlineColor: "accent", outlineOffset: "2px" }}
          sx={{ "&[aria-current='page']": { color: "fg.primary", borderColor: "accent" } }}
        >
          {t.label}
        </Box>
      ))}
    </Flex>
  );
}

/** While offline, the last data stays readable but visibly dimmed, so nobody mistakes it for live. */
function Main({ children }: { children: React.ReactNode }) {
  const { online } = useFactoryData();
  return (
    <Box as="main" opacity={online ? 1 : 0.55} filter={online ? undefined : "grayscale(0.6)"} transition="opacity 0.3s">
      {children}
    </Box>
  );
}

function App() {
  return (
    <ChakraProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <FactoryDataProvider>
          <Box minH="100vh" bg="bg.canvas">
            <StatusBar />
            <ViewNav />
            <Main>
              <Routes>
                <Route path="/" element={<Floor />} />
                <Route path="/history" element={<ShiftHistory />} />
                <Route path="*" element={<ToFloor />} />
              </Routes>
            </Main>
          </Box>
          </FactoryDataProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ChakraProvider>
  );
}

export default App;
