// The groups a student was matched into: GET /groups and GET /groups/:id.
import type { Group } from "@buju/shared";
import { Router } from "express";
import { prisma } from "../db";
import { HttpError, parseId, sendData } from "../http";
import { blockedIdsOf, publicProfileInclude, toPublicProfile } from "../profile";

// a group with its room and its current members (those who have not left)
const groupInclude = {
  room: true,
  members: {
    where: { leftAt: null },
    orderBy: { userId: "asc" },
    include: { user: { include: publicProfileInclude } },
  },
} as const;

async function findGroup(id: number) {
  return prisma.group.findUnique({ where: { id }, include: groupInclude });
}
type GroupRow = NonNullable<Awaited<ReturnType<typeof findGroup>>>;

function toGroup(group: GroupRow, viewerId: number, blocked: ReadonlySet<number>): Group {
  return {
    id: group.id,
    room: { id: group.room.id, type: group.room.type, nameEn: group.room.nameEn, nameZh: group.room.nameZh },
    createdAt: group.createdAt.toISOString(),
    members: group.members.map((member) => toPublicProfile(member.user, viewerId, blocked)),
  };
}

export function groupRoutes(): Router {
  const router = Router();

  router.get("/groups", async (_req, res) => {
    const userId: number = res.locals.userId;
    const groups = await prisma.group.findMany({
      where: { status: "active", members: { some: { userId, leftAt: null } } },
      orderBy: { createdAt: "desc" },
      include: groupInclude,
    });
    const blocked = await blockedIdsOf(userId);
    sendData(res, groups.map((group) => toGroup(group, userId, blocked)));
  });

  // Only members may look into a group; everyone else gets 403.
  router.get("/groups/:id", async (req, res) => {
    const userId: number = res.locals.userId;
    const group = await findGroup(parseId(req.params.id));
    if (!group) throw new HttpError(404, "not_found", "This group does not exist");
    if (!group.members.some((member) => member.userId === userId)) {
      throw new HttpError(403, "not_a_member", "You are not a member of this group");
    }
    sendData(res, toGroup(group, userId, await blockedIdsOf(userId)));
  });

  return router;
}
