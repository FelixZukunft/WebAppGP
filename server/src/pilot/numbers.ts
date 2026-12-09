// The numbers of the pilot, read from the database: how many students signed up, were matched, planned a
// meetup, said they would come, met, and would come again. Test accounts, the team and the placeholder
// internationals (placeholders.ts) are left out; how many groups had a placeholder is counted on its own.
import { PLACEHOLDER_ID_PREFIX, TEST_ACCOUNTS, emailForStudentId } from "@buju/shared";
import { prisma } from "../db";
import { env } from "../env";

export type PilotNumbers = {
  /** accounts with a finished profile */
  students: number;
  local: number;
  international: number;
  /** students with at least one open request right now */
  waitingNow: number;
  groupsFormed: number;
  /** students who were in at least one group */
  studentsInGroups: number;
  /** groups in which at least one message was written */
  groupsThatChatted: number;
  meetupsProposed: number;
  meetupsFixed: number;
  /** "I'm in" answers to a fixed plan */
  saidImIn: number;
  answeredDidWeMeet: number;
  met: number;
  answeredComeAgain: number;
  wouldComeAgain: number;
  reports: number;
  blocks: number;
  suspended: number;
  /** placeholder accounts (not in any number above) */
  placeholders: number;
  /** of the groups formed, those with at least one placeholder */
  groupsWithPlaceholders: number;
};

export async function pilotNumbers(): Promise<PilotNumbers> {
  const notCounted = [...TEST_ACCOUNTS.map((account) => account.studentId), ...env.adminStudentIds].map(emailForStudentId);
  const placeholder = { email: { startsWith: PLACEHOLDER_ID_PREFIX } };
  const student = { email: { notIn: notCounted }, NOT: placeholder };
  const withProfile = { ...student, displayName: { not: null }, studentType: { not: null } };

  const [students, local, international, waiting, groups, members, chatted, proposed, fixed, going, answeredMet, met, answeredAgain, again, reports, blocks, suspended, placeholders, groupsWithPlaceholders] =
    await Promise.all([
      prisma.user.count({ where: withProfile }),
      prisma.user.count({ where: { ...withProfile, studentType: "local" } }),
      prisma.user.count({ where: { ...withProfile, studentType: "international" } }),
      prisma.matchRequest.findMany({ where: { status: "waiting", user: student }, distinct: ["userId"], select: { userId: true } }),
      prisma.group.count({ where: { members: { some: { user: student } } } }),
      prisma.groupMember.findMany({ where: { user: student }, distinct: ["userId"], select: { userId: true } }),
      prisma.group.count({ where: { messages: { some: { sender: student } } } }),
      prisma.meetup.count({ where: { createdBy: student } }),
      prisma.meetup.count({ where: { createdBy: student, status: "fixed" } }),
      prisma.meetupResponse.count({ where: { user: student, going: true } }),
      prisma.meetupResponse.count({ where: { user: student, met: { not: null } } }),
      prisma.meetupResponse.count({ where: { user: student, met: true } }),
      prisma.meetupResponse.count({ where: { user: student, wouldComeAgain: { not: null } } }),
      prisma.meetupResponse.count({ where: { user: student, wouldComeAgain: true } }),
      prisma.report.count({ where: { reporter: student } }),
      prisma.block.count({ where: { blocker: student } }),
      prisma.user.count({ where: { ...student, suspendedAt: { not: null } } }),
      prisma.user.count({ where: placeholder }),
      prisma.group.count({ where: { AND: [{ members: { some: { user: student } } }, { members: { some: { user: placeholder } } }] } }),
    ]);

  return {
    students,
    local,
    international,
    waitingNow: waiting.length,
    groupsFormed: groups,
    studentsInGroups: members.length,
    groupsThatChatted: chatted,
    meetupsProposed: proposed,
    meetupsFixed: fixed,
    saidImIn: going,
    answeredDidWeMeet: answeredMet,
    met,
    answeredComeAgain: answeredAgain,
    wouldComeAgain: again,
    reports,
    blocks,
    suspended,
    placeholders,
    groupsWithPlaceholders,
  };
}
