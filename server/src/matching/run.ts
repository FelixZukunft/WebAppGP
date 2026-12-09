// Runs the matching against the database: reads everyone who is waiting, lets rules.ts form
// the groups, and saves them. Called every evening at 20:00 (index.ts) or by hand: npm run match
import { prisma } from "../db";
import { env } from "../env";
import { topUpPlaceholders } from "../pilot/placeholders";
import type { FormedGroup, GroupNotifier } from "./notify";
import { toCandidate } from "./candidate";
import { formGroups } from "./rules";

export type RoomSummary = {
  room: string;
  waitingBefore: number;
  groupsFormed: number;
  studentsMatched: number;
  stillWaiting: number;
};

let running: Promise<RoomSummary[]> | null = null;
let notifying: Promise<void> = Promise.resolve();

/**
 * Forms tonight's groups. Online, two timers can start it at 20:00 at the same moment (the server's own
 * and cron-job.org, which also wakes the sleeping server); a second call while one runs gets the same result
 * instead of forming groups from the same requests twice.
 *
 * With `notify`, the members of every new group are told by email. The emails go out after the groups are
 * saved and are not waited for: the caller (the outside timer has 30 seconds) gets its answer at once.
 *
 * With `placeholders` (PILOT_PLACEHOLDERS=on), the rooms where local students wait first get the placeholder
 * internationals they need for a group (pilot/placeholders.ts).
 */
export function runMatching(
  notify?: GroupNotifier,
  { placeholders = env.pilotPlaceholders }: { placeholders?: boolean } = {},
): Promise<RoomSummary[]> {
  running ??= matchAllRooms(notify, placeholders).finally(() => {
    running = null;
  });
  return running;
}

/** Resolves when the emails of the matching runs so far have been handed to the mail server (or have failed). */
export function notificationsSettled(): Promise<void> {
  return notifying;
}

async function matchAllRooms(notify: GroupNotifier | undefined, placeholders: boolean): Promise<RoomSummary[]> {
  const summaries: RoomSummary[] = [];
  const formed: FormedGroup[] = [];
  const rooms = await prisma.room.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });

  // suspended students are not matched; their open requests end
  await prisma.matchRequest.updateMany({
    where: { status: "waiting", user: { suspendedAt: { not: null } } },
    data: { status: "cancelled" },
  });

  if (placeholders) {
    const added = (await topUpPlaceholders({ write: true })).filter((row) => row.adding > 0);
    for (const row of added) console.log(`[pilot] ${row.adding} placeholder(s) added to ${row.room} for ${row.locals} local student(s)`);
  }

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

    const candidates = requests.map(toCandidate).filter((candidate) => candidate !== null);

    const { groups, stillWaiting } = formGroups(candidates);

    const emailOf = new Map(requests.map((request) => [request.userId, request.user.email]));
    for (const members of groups) {
      // one transaction per group: the group, its members and the request status change together
      const groupId = await prisma.$transaction(async (tx) => {
        const group = await tx.group.create({ data: { roomId: room.id } });
        await tx.groupMember.createMany({
          data: members.map((member) => ({ groupId: group.id, userId: member.userId })),
        });
        await tx.matchRequest.updateMany({
          where: { id: { in: members.map((member) => member.requestId) } },
          data: { status: "matched" },
        });
        return group.id;
      });
      formed.push({
        groupId,
        roomNameEn: room.nameEn,
        roomNameZh: room.nameZh,
        memberEmails: members.map((member) => emailOf.get(member.userId)!),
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
  if (notify && formed.length > 0) {
    // after everything is saved; a failing mail server must never undo or delay the matching
    notifying = notifying.then(() => notify(formed)).catch((error: unknown) => console.error("[mail] group-ready mails failed", error));
  }
  return summaries;
}
