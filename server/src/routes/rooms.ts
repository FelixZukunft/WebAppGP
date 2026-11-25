// Rooms and join requests: GET /rooms, POST /rooms/:id/requests, DELETE /requests/:id.
import { MATCHING_TIME, emailForStudentId, joinRequestInput, studentIdFromEmail, type MyRequest } from "@buju/shared";
import { Router } from "express";
import { isUniqueViolation, prisma } from "../db";
import { HttpError, parseId, parseInput, sendData } from "../http";
import { loadMe } from "../profile";

function toMyRequest(request: { id: number; createdAt: Date; friend: { email: string } | null }): MyRequest {
  return {
    id: request.id,
    status: "waiting",
    createdAt: request.createdAt.toISOString(),
    friendStudentId: request.friend ? studentIdFromEmail(request.friend.email) : null,
    matchingAt: MATCHING_TIME,
  };
}

export function roomRoutes(): Router {
  const router = Router();

  // All rooms, each with the student's own waiting request if there is one.
  router.get("/rooms", async (_req, res) => {
    const userId: number = res.locals.userId;
    const rooms = await prisma.room.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
      include: { requests: { where: { userId, status: "waiting" }, include: { friend: true } } },
    });
    sendData(
      res,
      rooms.map((room) => ({
        id: room.id,
        type: room.type,
        nameEn: room.nameEn,
        nameZh: room.nameZh,
        myRequest: room.requests[0] ? toMyRequest(room.requests[0]) : null,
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

    const me = await loadMe(userId);
    if (!me.profileComplete) {
      throw new HttpError(
        422,
        "profile_incomplete",
        `Finish your profile before you join a room. Missing: ${me.missingFields.join(", ")}`,
        Object.fromEntries(me.missingFields.map((field) => [field, "missing"])),
      );
    }

    let friendUserId: number | null = null;
    if (friendStudentId) {
      if (friendStudentId === me.studentId) {
        const message = "Enter your friend's student ID, not your own";
        throw new HttpError(400, "validation_failed", `friendStudentId: ${message}`, { friendStudentId: message });
      }
      const friend = await prisma.user.findUnique({ where: { email: emailForStudentId(friendStudentId) } });
      if (!friend) {
        throw new HttpError(422, "friend_not_found", "Your friend has to sign in to BUJIU once before you can bring them", {
          friendStudentId: "No BUJIU account with this student ID",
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
      sendData(res, toMyRequest(request), 201);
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
    }
    res.status(204).end();
  });

  return router;
}
