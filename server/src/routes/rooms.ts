// Rooms and join requests: GET /rooms, POST /rooms/:id/requests, DELETE /requests/:id.
// A request can name one friend. The friend sees that as an invitation (routes/invitations.ts).
import {
  MATCHING_TIME,
  NOTICE_AFTER_EVENINGS,
  emailForStudentId,
  eveningsWaited,
  joinRequestInput,
  studentIdFromEmail,
  type MyRequest,
  type RoomSuggestion,
  type RoomType,
} from "@buju/shared";
import { Router } from "express";
import { isUniqueViolation, prisma } from "../db";
import { HttpError, parseId, parseInput, sendData } from "../http";
import { loadMe } from "../profile";
import { publishInvitationChange } from "../realtime";

export function toMyRequest(
  request: { id: number; createdAt: Date; friendDeclinedAt: Date | null; friend: { email: string } | null },
  busierRoom: RoomSuggestion | null = null,
  friendConfirmed = false,
): MyRequest {
  const evenings = eveningsWaited(request.createdAt);
  return {
    id: request.id,
    status: "waiting",
    createdAt: request.createdAt.toISOString(),
    friendStudentId: request.friend ? studentIdFromEmail(request.friend.email) : null,
    friendConfirmed,
    // a friend who said no and then typed this student's ID after all counts as together
    friendDeclined: request.friendDeclinedAt !== null && !friendConfirmed,
    matchingAt: MATCHING_TIME,
    eveningsWaited: evenings,
    tryRoom: evenings >= NOTICE_AFTER_EVENINGS ? busierRoom : null,
  };
}

/** Joining a room, also by accepting an invitation, needs the profile the matching works with. */
export async function requireCompleteProfile(userId: number) {
  const me = await loadMe(userId);
  if (!me.profileComplete) {
    throw new HttpError(
      422,
      "profile_incomplete",
      `Finish your profile before you join a room. Missing: ${me.missingFields.join(", ")}`,
      Object.fromEntries(me.missingFields.map((field) => [field, "missing"])),
    );
  }
  return me;
}

type RoomWithMyRequest = { id: number; type: RoomType; nameEn: string; nameZh: string; requests: { createdAt: Date }[] };

/**
 * For the notice after three evenings without a group: the active room with the most other students waiting,
 * among the rooms this student is not waiting in. Null if no such room has anyone waiting.
 */
async function busiestOtherRoom(userId: number, rooms: RoomWithMyRequest[]): Promise<RoomSuggestion | null> {
  const counts = await prisma.matchRequest.groupBy({
    by: ["roomId"],
    where: { status: "waiting", userId: { not: userId } },
    _count: { _all: true },
  });
  const waitingIn = new Map(counts.map((count) => [count.roomId, count._count._all]));
  let best: RoomSuggestion | null = null;
  for (const room of rooms) {
    if (room.requests.length > 0) continue; // the student waits here already
    const waiting = waitingIn.get(room.id) ?? 0;
    if (waiting > 0 && (best === null || waiting > best.waiting)) {
      best = { id: room.id, type: room.type, nameEn: room.nameEn, nameZh: room.nameZh, waiting };
    }
  }
  return best;
}

export function roomRoutes(): Router {
  const router = Router();

  // All rooms, each with the student's own waiting request if there is one. A request that has waited three
  // evenings also names a busier room to try.
  router.get("/rooms", async (_req, res) => {
    const userId: number = res.locals.userId;
    const rooms = await prisma.room.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
      include: { requests: { where: { userId, status: "waiting" }, include: { friend: true } } },
    });
    // only a student who has waited three evenings somewhere needs the extra query
    const overdue = rooms.some((room) => room.requests[0] && eveningsWaited(room.requests[0].createdAt) >= NOTICE_AFTER_EVENINGS);
    const busierRoom = overdue ? await busiestOtherRoom(userId, rooms) : null;
    // friends count only if each named the other: who is waiting somewhere and has entered this student's ID?
    const namingMe = rooms.some((room) => room.requests[0]?.friendUserId)
      ? await prisma.matchRequest.findMany({ where: { status: "waiting", friendUserId: userId }, select: { roomId: true, userId: true } })
      : [];
    const namedBackIn = (roomId: number, friendUserId: number | null) =>
      namingMe.some((request) => request.roomId === roomId && request.userId === friendUserId);
    sendData(
      res,
      rooms.map((room) => ({
        id: room.id,
        type: room.type,
        nameEn: room.nameEn,
        nameZh: room.nameZh,
        myRequest: room.requests[0]
          ? toMyRequest(room.requests[0], busierRoom, namedBackIn(room.id, room.requests[0].friendUserId))
          : null,
      })),
    );
  });

  // "Put me into tonight's matching for this room", optionally together with one friend.
  router.post("/rooms/:id/requests", async (req, res) => {
    const userId: number = res.locals.userId;
    const roomId = parseId(req.params.id);
    const { friendStudentId } = parseInput(joinRequestInput, req.body);

    const room = await prisma.room.findUnique({ where: { id: roomId } });
    if (!room || !room.active) throw new HttpError(404, "not_found", "This room does not exist");

    const me = await requireCompleteProfile(userId);

    let friendUserId: number | null = null;
    if (friendStudentId) {
      if (friendStudentId === me.studentId) {
        const message = "Enter your friend's student ID, not your own";
        throw new HttpError(400, "validation_failed", `friendStudentId: ${message}`, { friendStudentId: message });
      }
      const friend = await prisma.user.findUnique({ where: { email: emailForStudentId(friendStudentId) } });
      if (!friend) {
        throw new HttpError(422, "friend_not_found", "Your friend has to sign in to BUJU once before you can bring them", {
          friendStudentId: "No BUJU account with this student ID",
        });
      }
      friendUserId = friend.id;
    }

    const alreadyWaiting = new HttpError(409, "already_waiting", "You are already waiting in this room");
    const open = await prisma.matchRequest.findFirst({ where: { userId, roomId, status: "waiting" } });
    if (open) throw alreadyWaiting;

    try {
      const request = await prisma.matchRequest.create({
        data: { userId, roomId, friendUserId },
        include: { friend: true },
      });
      const namedBack =
        friendUserId !== null &&
        (await prisma.matchRequest.count({ where: { status: "waiting", roomId, userId: friendUserId, friendUserId: userId } })) > 0;
      // the friend's screen shows the invitation (or, if they had invited this student, that the two are together)
      publishInvitationChange([friendUserId]);
      sendData(res, toMyRequest(request, null, namedBack), 201);
    } catch (error) {
      // two taps at the same moment: the unique index in the database catches the second one
      if (isUniqueViolation(error)) throw alreadyWaiting;
      throw error;
    }
  });

  // Leave the queue again. Only the student's own waiting request can be cancelled.
  router.delete("/requests/:id", async (req, res) => {
    const userId: number = res.locals.userId;
    const request = await prisma.matchRequest.findFirst({ where: { id: parseId(req.params.id), userId } });
    if (!request) throw new HttpError(404, "not_found", "This request does not exist");
    if (request.status === "matched") {
      throw new HttpError(409, "already_matched", "This request already has a group");
    }
    if (request.status === "waiting") {
      await prisma.matchRequest.update({ where: { id: request.id }, data: { status: "cancelled" } });
      // the invitation goes from the friend's screen; whoever had named this student for the room waits alone again
      const namingMe = await prisma.matchRequest.findMany({
        where: { status: "waiting", roomId: request.roomId, friendUserId: userId },
        select: { userId: true },
      });
      publishInvitationChange([request.friendUserId, ...namingMe.map((other) => other.userId)]);
    }
    res.status(204).end();
  });

  return router;
}
