import type React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { Box, Flex, Heading, HStack, Button } from "@chakra-ui/react";
import { Dashboard } from "./pages/Dashboard";
import { Alerts } from "./pages/Alerts";
import { Topology } from "./pages/Topology";
import { StatusBar } from "./components/StatusBar";
import { FactoryDataProvider, useFactoryData } from "./state/FactoryData";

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
        <HStack spacing={4}>
          <Button as={Link} to="/" variant="ghost" colorScheme="whiteAlpha" size="sm">
            Dashboard
          </Button>
          <Button as={Link} to="/alerts" variant="ghost" colorScheme="whiteAlpha" size="sm">
            Problems
          </Button>
          <Button as={Link} to="/topology" variant="ghost" colorScheme="whiteAlpha" size="sm">
            Floor map
          </Button>
        </HStack>
      </Flex>
    </Box>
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
    <ChakraProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <FactoryDataProvider>
          <Box minH="100vh" bg="gray.50">
            <NavBar />
            <StatusBar />
            <Main>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/alerts" element={<Alerts />} />
                <Route path="/topology" element={<Topology />} />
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
