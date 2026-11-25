// Who may see and write in a group: current members (no left_at) of a group that is still active.
import { prisma } from "./db";
import { HttpError } from "./http";

export async function isActiveMember(groupId: number, userId: number): Promise<boolean> {
  const member = await prisma.groupMember.findFirst({
    where: { groupId, userId, leftAt: null, group: { status: "active" } },
    select: { userId: true },
  });
  return member !== null;
}

/** 404 if the group does not exist, 403 if the student is not (or no longer) a member. */
export async function requireMember(groupId: number, userId: number): Promise<void> {
  if (await isActiveMember(groupId, userId)) return;
  const exists = await prisma.group.findUnique({ where: { id: groupId }, select: { id: true } });
  if (!exists) throw new HttpError(404, "not_found", "This group does not exist");
  throw new HttpError(403, "not_a_member", "You are not a member of this group");
}
