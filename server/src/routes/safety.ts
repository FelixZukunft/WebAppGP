// Safety for students: POST /reports, GET/POST /blocks, DELETE /blocks/:userId, POST /groups/:id/leave.
// One can only report or block someone one has shared a group with, so nobody can target strangers.
// The one exception: a student may block someone who invited them by student ID (routes/invitations.ts),
// because that student has already reached them.
import { blockInput, reportInput, type BlockedUser } from "@buju/shared";
import { Router } from "express";
import { prisma } from "../db";
import { requireMember } from "../groups";
import { HttpError, parseId, parseInput, sendData } from "../http";
import { stopWatching } from "../realtime";

/** A group (also a past one) both students were members of, or null. */
async function sharedGroupId(a: number, b: number): Promise<number | null> {
  const group = await prisma.group.findFirst({
    where: { AND: [{ members: { some: { userId: a } } }, { members: { some: { userId: b } } }] },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  return group?.id ?? null;
}

async function requireOtherMember(userId: number, otherId: number): Promise<number> {
  if (otherId === userId) throw new HttpError(422, "invalid_target", "You cannot do this to yourself");
  const groupId = await sharedGroupId(userId, otherId);
  if (groupId === null) throw new HttpError(422, "invalid_target", "You can only do this for students from your groups");
  return groupId;
}

export function safetyRoutes(): Router {
  const router = Router();

  router.post("/reports", async (req, res) => {
    const userId: number = res.locals.userId;
    const input = parseInput(reportInput, req.body);
    let groupId: number;
    if (input.messageId !== undefined) {
      // a report about a message: it must be from a group of the reporter, and written by the reported student
      const message = await prisma.message.findUnique({ where: { id: input.messageId } });
      if (!message || message.senderId !== input.userId) throw new HttpError(404, "not_found", "This message does not exist");
      const member = await prisma.groupMember.findFirst({ where: { groupId: message.groupId, userId } });
      if (!member) throw new HttpError(403, "not_a_member", "You are not a member of this group");
      if (message.senderId === userId) throw new HttpError(422, "invalid_target", "You cannot do this to yourself");
      groupId = message.groupId;
    } else {
      groupId = await requireOtherMember(userId, input.userId);
    }

    // the same student reporting the same thing again adds nothing new for the team
    const existing = await prisma.report.findFirst({
      where: { reporterId: userId, reportedUserId: input.userId, messageId: input.messageId ?? null, status: "open" },
    });
    if (existing) {
      sendData(res, { id: existing.id }, 200);
      return;
    }
    const report = await prisma.report.create({
      data: {
        reporterId: userId,
        reportedUserId: input.userId,
        messageId: input.messageId ?? null,
        groupId,
        reason: input.reason,
        details: input.details,
      },
    });
    sendData(res, { id: report.id }, 201);
  });

  router.get("/blocks", async (_req, res) => {
    const userId: number = res.locals.userId;
    const rows = await prisma.block.findMany({
      where: { blockerId: userId },
      orderBy: { createdAt: "desc" },
      include: { blocked: { select: { displayName: true } } },
    });
    const list: BlockedUser[] = rows.map((row) => ({
      userId: row.blockedId,
      displayName: row.blocked.displayName ?? "Student",
      blockedAt: row.createdAt.toISOString(),
    }));
    sendData(res, list);
  });

  router.post("/blocks", async (req, res) => {
    const userId: number = res.locals.userId;
    const { userId: blockedId } = parseInput(blockInput, req.body);
    const invitedMe = (await prisma.matchRequest.count({ where: { userId: blockedId, friendUserId: userId } })) > 0;
    if (!invitedMe) await requireOtherMember(userId, blockedId);
    await prisma.block.upsert({
      where: { blockerId_blockedId: { blockerId: userId, blockedId } },
      update: {},
      create: { blockerId: userId, blockedId },
    });
    res.status(204).end();
  });

  router.delete("/blocks/:userId", async (req, res) => {
    const userId: number = res.locals.userId;
    await prisma.block.deleteMany({ where: { blockerId: userId, blockedId: parseId(req.params.userId) } });
    res.status(204).end();
  });

  // Leave a group for good: the chat is closed for this student; the others go on.
  router.post("/groups/:id/leave", async (req, res) => {
    const userId: number = res.locals.userId;
    const groupId = parseId(req.params.id);
    await requireMember(groupId, userId);
    await prisma.groupMember.update({ where: { groupId_userId: { groupId, userId } }, data: { leftAt: new Date() } });
    await stopWatching(groupId, userId);
    res.status(204).end();
  });

  return router;
}
