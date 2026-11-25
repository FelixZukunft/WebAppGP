// The one live connection of the website (Socket.IO). It is opened the first time a chat is shown
// and sends the session cookie by itself, because it talks to the same address as the API.
import type { ClientToServerEvents, ServerToClientEvents } from "@buju/shared";
import { io, type Socket } from "socket.io-client";

let socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;

export function liveConnection(): Socket<ServerToClientEvents, ClientToServerEvents> {
  socket ??= io({ withCredentials: true });
  return socket;
}

/** Called on sign-out, so the next student on this device does not get the last one's messages. */
export function closeLiveConnection(): void {
  socket?.close();
  socket = null;
}
