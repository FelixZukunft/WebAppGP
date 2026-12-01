// Live updates for the group chat and for invitations (Socket.IO).
// Sending a message goes through the normal API (POST /groups/:id/messages), where it is checked
// and filtered. This connection only delivers new messages to the members who have the chat open:
// the browser says "watch group 5", the server checks membership and puts it into the room "group:5".
import type { Server as HttpServer } from "node:http";
import type { ChatMessage, ClientToServerEvents, ServerToClientEvents } from "@buju/shared";
import { Server } from "socket.io";
import { COOKIE_NAME, userIdFromToken } from "./auth";
import { prisma } from "./db";
import { isActiveMember } from "./groups";

type Io = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, { userId: number }>;

let io: Io | null = null;

function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

export function startRealtime(server: HttpServer): Io {
  io = new Server(server, { serveClient: false });

  // the same session cookie as the API; without it the connection is refused
  io.use(async (socket, next) => {
    const userId = await userIdFromToken(readCookie(socket.handshake.headers.cookie, COOKIE_NAME));
    if (userId === null) return next(new Error("not_signed_in"));
    socket.data.userId = userId;
    next();
  });

  io.on("connection", (socket) => {
    // every connection of a student is in the room "user:7", for news that concern only that student
    void socket.join(`user:${socket.data.userId}`);
    socket.on("watch", async (groupId, done) => {
      const ok = Number.isInteger(groupId) && (await isActiveMember(groupId, socket.data.userId));
      if (ok) await socket.join(`group:${groupId}`);
      if (typeof done === "function") done(ok);
    });
    socket.on("unwatch", (groupId) => {
      void socket.leave(`group:${groupId}`);
    });
  });
  return io;
}

/**
 * Sends a new message to everyone watching the group, except those who blocked the sender.
 * Does nothing when the live chat is not started (tests).
 */
export async function publishMessage(message: Omit<ChatMessage, "isMine">): Promise<void> {
  if (!io) return;
  const sockets = await io.in(`group:${message.groupId}`).fetchSockets();
  const blockers = new Set(
    (
      await prisma.block.findMany({
        where: { blockedId: message.sender.userId, blockerId: { in: sockets.map((s) => s.data.userId) } },
        select: { blockerId: true },
      })
    ).map((b) => b.blockerId),
  );
  for (const socket of sockets) {
    if (!blockers.has(socket.data.userId)) socket.emit("message", message);
  }
}

/** Tells everyone watching the group that a meetup plan changed. */
export function publishMeetupChange(groupId: number): void {
  io?.to(`group:${groupId}`).emit("meetup", { groupId });
}

/** Tells these students that an invitation to or from them was made, answered or withdrawn. */
export function publishInvitationChange(userIds: (number | null)[]): void {
  for (const userId of new Set(userIds)) {
    if (userId !== null) io?.to(`user:${userId}`).emit("invitations");
  }
}

/** Closes every live connection of a student, for example after a suspension. */
export async function disconnectUser(userId: number): Promise<void> {
  if (!io) return;
  for (const socket of await io.fetchSockets()) {
    if (socket.data.userId === userId) socket.disconnect(true);
  }
}

/** Takes a student out of a group's live room, for example after leaving the group or a suspension. */
export async function stopWatching(groupId: number, userId: number): Promise<void> {
  if (!io) return;
  for (const socket of await io.in(`group:${groupId}`).fetchSockets()) {
    if (socket.data.userId === userId) socket.leave(`group:${groupId}`);
  }
}
