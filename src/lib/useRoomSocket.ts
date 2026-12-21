import { useEffect, useRef, useState } from 'react';
import type { WsServerMessage } from './types.ts';

interface UseRoomSocketOptions {
  roomCode: string;
  role: 'teacher' | 'student' | 'viewer';
  token?: string;
  enabled?: boolean;
  onMessage: (msg: WsServerMessage) => void;
}

export function useRoomSocket({
  roomCode,
  role,
  token,
  enabled = true,
  onMessage,
}: UseRoomSocketOptions) {
  const [connected, setConnected] = useState(false);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (!enabled || !roomCode) return;
    if ((role === 'teacher' || role === 'student') && !token) return;

    let cancelled = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    function connect() {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({ room: roomCode, role });
      if (token) qs.set('token', token);
      const url = `${protocol}//${window.location.host}/ws?${qs.toString()}`;

      socket = new WebSocket(url);

      socket.onopen = () => {
        if (cancelled) return;
        attempt = 0;
        setConnected(true);
      };

      socket.onmessage = (event) => {
        if (cancelled) return;
        try {
          const parsed = JSON.parse(event.data) as WsServerMessage;
          onMessageRef.current(parsed);
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onclose = () => {
        if (cancelled) return;
        setConnected(false);
        attempt++;
        const delay = Math.min(8000, 800 * Math.pow(1.4, attempt));
        reconnectTimer = window.setTimeout(connect, delay);
      };

      socket.onerror = () => {
        socket?.close();
      };
    }

    connect();

    return () => {
      cancelled = true;
      setConnected(false);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (socket) socket.close();
    };
  }, [roomCode, role, token, enabled]);

  return { connected };
}
