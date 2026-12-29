// One live connection to the server's streaming API, shared by every screen.
//
// Screens subscribe to the streams they need ("user" for the home timeline and
// notifications, "public:local", "public"). The connection is closed while the
// app is in the background, and opened again, with back-off, when it returns.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useStore } from './store';

export type StreamName = 'user' | 'public:local' | 'public';
export type StreamEvent = { event: string; payload: string; stream: string[] };
type Handler = (e: StreamEvent) => void;

type StreamState = {
  connected: boolean;
  // Goes up each time the connection (re)opens, so screens can catch up on what they missed
  generation: number;
  subscribe: (stream: StreamName, handler: Handler) => () => void;
};

const StreamContext = createContext<StreamState>({ connected: false, generation: 0, subscribe: () => () => {} });

export function StreamProvider({ children }: { children: ReactNode }) {
  const { client } = useStore();
  const [connected, setConnected] = useState(false);
  const [generation, setGeneration] = useState(0);
  const socket = useRef<WebSocket | null>(null);
  const handlers = useRef(new Map<StreamName, Set<Handler>>());
  const retries = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wanted = useRef(true);

  const send = (msg: object) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(msg));
  };

  const connect = useCallback(async () => {
    if (!client || !wanted.current || socket.current) return;
    let ws: WebSocket;
    try {
      ws = await client.openStream();
    } catch {
      return;
    }
    socket.current = ws;
    ws.onopen = () => {
      retries.current = 0;
      setConnected(true);
      setGeneration((g) => g + 1);
      handlers.current.forEach((set, stream) => {
        if (set.size > 0) ws.send(JSON.stringify({ type: 'subscribe', stream }));
      });
    };
    ws.onmessage = (m) => {
      try {
        const e = JSON.parse(String(m.data)) as StreamEvent;
        const name = e.stream?.[0] as StreamName | undefined;
        if (!name) return;
        handlers.current.get(name)?.forEach((h) => h(e));
      } catch {
        // ignore anything that isn't an event
      }
    };
    ws.onclose = () => {
      if (socket.current === ws) socket.current = null;
      setConnected(false);
      if (!wanted.current) return;
      const delay = Math.min(30000, 1000 * 2 ** retries.current);
      retries.current += 1;
      retryTimer.current = setTimeout(connect, delay);
    };
    ws.onerror = () => ws.close();
  }, [client]);

  const disconnect = useCallback(() => {
    if (retryTimer.current) clearTimeout(retryTimer.current);
    const ws = socket.current;
    socket.current = null;
    ws?.close();
    setConnected(false);
  }, []);

  // A new account (or signing out) means a new connection
  useEffect(() => {
    wanted.current = true;
    retries.current = 0;
    connect();
    return () => {
      wanted.current = false;
      disconnect();
    };
  }, [connect, disconnect]);

  // iOS drops sockets in the background anyway; close cleanly and come back on return
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        wanted.current = true;
        retries.current = 0;
        connect();
      } else if (state === 'background') {
        wanted.current = false;
        disconnect();
      }
    });
    return () => sub.remove();
  }, [connect, disconnect]);

  const subscribe = useCallback((stream: StreamName, handler: Handler) => {
    let set = handlers.current.get(stream);
    if (!set) handlers.current.set(stream, (set = new Set()));
    const first = set.size === 0;
    set.add(handler);
    if (first) send({ type: 'subscribe', stream });
    return () => {
      set!.delete(handler);
      if (set!.size === 0) send({ type: 'unsubscribe', stream });
    };
  }, []);

  return <StreamContext.Provider value={{ connected, generation, subscribe }}>{children}</StreamContext.Provider>;
}

export function useStream() {
  return useContext(StreamContext);
}

// Subscribe for as long as the calling screen is mounted
export function useStreamEvents(stream: StreamName | null, handler: Handler) {
  const { subscribe } = useStream();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!stream) return;
    return subscribe(stream, (e) => ref.current(e));
  }, [stream, subscribe]);
}
