// Invitations: GET /invitations, POST /invitations/:id/accept, POST /invitations/:id/decline.
// A student who joins a room can name one friend by student ID (routes/rooms.ts). That waiting request is the
// invitation: the friend sees it in BUJU and joins the same room with one tap, or says no. Nothing new is stored
// for it except the "no" (match_requests.friend_declined_at).
//
// Who can make their name appear on another student's screen this way: anyone who knows the student ID. So
//   - the invitation shows the student ID next to the display name, which is free text;
//   - nothing is shown between two students where one has blocked the other;
//   - an invited student may block the one who invited them, without having shared a group (routes/safety.ts).
import { studentIdFromEmail, type Invitation } from "@buju/shared";
import { Router } from "express";
import { isUniqueViolation, prisma } from "../db";
import { HttpError, parseId, sendData } from "../http";
import { publishInvitationChange } from "../realtime";
import { requireCompleteProfile, toMyRequest } from "./rooms";

/**
 * The open invitations for a student, oldest first; with `requestId` only that one.
 * Open means: the one who invited still waits in an active room, the invited student has not said no, neither has
 * blocked the other, and the invited student is not already in that room's matching with a friend.
 */
async function openInvitations(userId: number, requestId?: number) {
  const requests = await prisma.matchRequest.findMany({
    where: {
      id: requestId,
      status: "waiting",
      friendUserId: userId,
      friendDeclinedAt: null,
      room: { active: true },
      user: { suspendedAt: null, blocking: { none: { blockedId: userId } }, blockedBy: { none: { blockerId: userId } } },
    },
    orderBy: { createdAt: "asc" },
    include: { user: { select: { id: true, email: true, displayName: true } }, room: true },
  });
  if (requests.length === 0) return [];
  const mine = await prisma.matchRequest.findMany({
    where: { userId, status: "waiting", roomId: { in: requests.map((request) => request.roomId) } },
    select: { id: true, roomId: true, friendUserId: true },
  });
  return requests.flatMap((request) => {
    const own = mine.find((mineInRoom) => mineInRoom.roomId === request.roomId) ?? null;
    // already there with a friend: either this one (then the two are together) or another one (then that choice stands)
    if (own && own.friendUserId !== null) return [];
    return [{ request, own }];
  });
}

async function requireOpenInvitation(userId: number, requestId: number) {
  const [invitation] = await openInvitations(userId, requestId);
  if (!invitation) throw new HttpError(404, "not_found", "This invitation is no longer open");
  return invitation;
}

export function invitationRoutes(): Router {
  const router = Router();

  router.get("/invitations", async (_req, res) => {
    const userId: number = res.locals.userId;
    const list: Invitation[] = (await openInvitations(userId)).map(({ request }) => ({
      id: request.id,
      from: { userId: request.user.id, displayName: request.user.displayName ?? "Student", studentId: studentIdFromEmail(request.user.email) },
      room: { id: request.room.id, type: request.room.type, nameEn: request.room.nameEn, nameZh: request.room.nameZh },
    }));
    sendData(res, list);
  });

  // "Join with Mei": the invited student joins the room's matching and names the friend back, so the two are kept together.
  router.post("/invitations/:id/accept", async (req, res) => {
    const userId: number = res.locals.userId;
    const { request, own } = await requireOpenInvitation(userId, parseId(req.params.id));
    await requireCompleteProfile(userId);

    const friend = { friendUserId: request.userId, friendDeclinedAt: null };
    try {
      const mine = own
        ? await prisma.matchRequest.update({ where: { id: own.id }, data: friend, include: { friend: true } })
        : await prisma.matchRequest.create({ data: { userId, roomId: request.roomId, ...friend }, include: { friend: true } });
      publishInvitationChange([request.userId, userId]);
      sendData(res, toMyRequest(mine, null, true), own ? 200 : 201);
    } catch (error) {
      // two taps at the same moment: the unique index in the database catches the second one
      if (isUniqueViolation(error)) throw new HttpError(409, "already_waiting", "You are already waiting in this room");
      throw error;
    }
  });

  // "No thanks": the invitation goes, and the one who invited sees that they take part alone.
  router.post("/invitations/:id/decline", async (req, res) => {
    const userId: number = res.locals.userId;
    const { request } = await requireOpenInvitation(userId, parseId(req.params.id));
    await prisma.matchRequest.update({ where: { id: request.id }, data: { friendDeclinedAt: new Date() } });
    publishInvitationChange([request.userId, userId]);
    res.status(204).end();
  });

  return router;
}
