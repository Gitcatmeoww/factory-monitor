import { useEffect, useRef } from "react";
import type { WebSocketMessage } from "../types";
import { mockWebSocket } from "../mocks/websocket";

let subscribers = 0;

/**
 * Subscribe to real-time factory events via WebSocket.
 *
 * Fixes two starter bugs: the callback is read through a ref, so it always sees current
 * state (the starter captured the first one forever); and the socket disconnects when the
 * last subscriber unmounts (the starter left its timers running).
 */
export function useFactoryWebSocket(onMessage: (message: WebSocketMessage) => void) {
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;

  useEffect(() => {
    subscribers += 1;
    mockWebSocket.connect();
    const unsubscribe = mockWebSocket.onMessage((message) => handlerRef.current(message));
    return () => {
      unsubscribe();
      subscribers -= 1;
      if (subscribers === 0) mockWebSocket.disconnect();
    };
  }, []);
}
