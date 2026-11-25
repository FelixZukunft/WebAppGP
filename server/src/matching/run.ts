// Runs the matching against the database: reads everyone who is waiting, lets rules.ts form
// the groups, and saves them. Called every evening at 20:00 (index.ts) or by hand: npm run match
import { prisma } from "../db";
import { formGroups, type Candidate } from "./rules";

export type RoomSummary = {
  room: string;
  waitingBefore: number;
  groupsFormed: number;
  studentsMatched: number;
  stillWaiting: number;
};

let running: Promise<RoomSummary[]> | null = null;

/**
 * Forms tonight's groups. Online, two timers can start it at 20:00 at the same moment (the server's own
 * and cron-job.org, which also wakes the sleeping server); a second call while one runs gets the same result
 * instead of forming groups from the same requests twice.
 */
export function runMatching(): Promise<RoomSummary[]> {
  running ??= matchAllRooms().finally(() => {
    running = null;
  });
  return running;
}

async function matchAllRooms(): Promise<RoomSummary[]> {
  const summaries: RoomSummary[] = [];
  const rooms = await prisma.room.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });

  // suspended students are not matched; their open requests end
  await prisma.matchRequest.updateMany({
    where: { status: "waiting", user: { suspendedAt: { not: null } } },
    data: { status: "cancelled" },
  });

  for (const room of rooms) {
    const requests = await prisma.matchRequest.findMany({
      where: { roomId: room.id, status: "waiting" },
      orderBy: { createdAt: "asc" },
      include: {
        user: {
          include: {
            languages: true,
            interests: true,
            blocking: { select: { blockedId: true } },
            blockedBy: { select: { blockerId: true } },
          },
        },
      },
    });
    if (requests.length === 0) continue;

    const candidates: Candidate[] = [];
    for (const request of requests) {
      const { user } = request;
      if (!user.studentType) continue; // cannot happen: joining a room needs a complete profile
      candidates.push({
        requestId: request.id,
        userId: user.id,
        studentType: user.studentType,
        friendUserId: request.friendUserId,
        nativeLanguages: user.languages.filter((l) => l.kind === "native").map((l) => l.languageCode),
        learningLanguages: user.languages.filter((l) => l.kind === "learning").map((l) => l.languageCode),
        interestIds: user.interests.map((i) => i.interestId),
        waitingSince: request.createdAt,
        avoidUserIds: [...user.blocking.map((b) => b.blockedId), ...user.blockedBy.map((b) => b.blockerId)],
      });
    }

    const { groups, stillWaiting } = formGroups(candidates);

    for (const members of groups) {
      // one transaction per group: the group, its members and the request status change together
      await prisma.$transaction(async (tx) => {
        const group = await tx.group.create({ data: { roomId: room.id } });
        await tx.groupMember.createMany({
          data: members.map((member) => ({ groupId: group.id, userId: member.userId })),
        });
        await tx.matchRequest.updateMany({
          where: { id: { in: members.map((member) => member.requestId) } },
          data: { status: "matched" },
        });
      });
    }

    summaries.push({
      room: room.nameEn,
      waitingBefore: requests.length,
      groupsFormed: groups.length,
      studentsMatched: groups.flat().length,
      stillWaiting: stillWaiting.length,
    });
  }
  return summaries;
}
