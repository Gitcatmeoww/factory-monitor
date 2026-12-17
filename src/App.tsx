import type React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Box, Flex, Heading } from "@chakra-ui/react";
import { Floor } from "./pages/Floor";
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

function NavBar() {
  return (
    <Box bg="gray.800" color="white" px={6} py={3}>
      <Flex justify="space-between" align="center">
        <Heading size="md">Factory Monitor</Heading>
      </Flex>
    </Box>
  );
}

/** Old page links (e.g. a bookmarked /alerts?zone=welding) land on the one screen, filters kept. */
function ToFloor() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: "/", search }} replace />;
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
            <NavBar />
            <StatusBar />
            <Main>
              <Routes>
                <Route path="/" element={<Floor />} />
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
