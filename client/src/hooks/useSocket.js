import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:4000';

/**
 * Owns the single Socket.IO connection for the app and exposes connection
 * status plus a stable `socket` ref. Components attach/detach their own
 * event listeners via the returned socket -- this hook does not know
 * about game-specific events, only connection lifecycle.
 *
 * Note: there's no reconnect-to-same-seat flow here. If a player's
 * connection drops, the server removes them from the room immediately
 * (see README -- this is a deliberate tradeoff, not an oversight). On
 * reconnect they'll get a fresh socket id and need to rejoin via the
 * room code like any new player.
 */
export function useSocket() {
  const socketRef = useRef(null);
  const [status, setStatus] = useState('connecting'); // connecting | online | offline

  useEffect(() => {
    const socket = io(SERVER_URL, {
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
    });
    socketRef.current = socket;

    socket.on('connect', () => setStatus('online'));
    socket.on('disconnect', () => setStatus('offline'));
    socket.on('connect_error', () => setStatus('offline'));

    return () => {
      socket.disconnect();
    };
  }, []);

  return { socket: socketRef, status };
}
