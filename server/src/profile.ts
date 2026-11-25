// Turns database rows into the shapes the API sends out.
import type { LanguageEntry, LearningGoal, Me, PublicProfile } from "@buju/shared";
import { LEARNING_GOAL_CODES, studentIdFromEmail } from "@buju/shared";
import { isAdminEmail } from "./auth";
import { prisma } from "./db";

/** What the matching needs before a student can join a room. Returns the names of the missing fields. */
export function missingProfileFields(user: {
  displayName: string | null;
  studentType: string | null;
  goal: string | null;
  languages: { kind: string }[];
  interests: unknown[];
}): string[] {
  const missing: string[] = [];
  if (!user.displayName) missing.push("displayName");
  if (!user.studentType) missing.push("studentType");
  if (!user.goal) missing.push("goal");
  if (!user.languages.some((l) => l.kind === "native")) missing.push("languages");
  if (user.interests.length === 0) missing.push("interestIds");
  return missing;
}

/** The signed-in student's own data, private fields included. */
export async function loadMe(userId: number): Promise<Me> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { languages: true, interests: true },
  });
  const missingFields = missingProfileFields(user);
  return {
    id: user.id,
    studentId: studentIdFromEmail(user.email),
    email: user.email,
    displayName: user.displayName,
    studentType: user.studentType,
    goal: user.goal,
    realName: user.realName,
    homeCountry: user.homeCountry,
    showRealName: user.showRealName,
    showHomeCountry: user.showHomeCountry,
    languages: user.languages.map(toLanguageEntry),
    interestIds: user.interests.map((i) => i.interestId),
    isAdmin: isAdminEmail(user.email),
    profileComplete: missingFields.length === 0,
    missingFields,
  };
}

type LanguageRow = { languageCode: string; kind: "native" | "learning"; level: LanguageEntry["level"]; goals: string[] };

function toLanguageEntry(row: LanguageRow): LanguageEntry {
  const known = new Set<string>(LEARNING_GOAL_CODES);
  return {
    code: row.languageCode,
    kind: row.kind,
    level: row.level,
    goals: row.goals.filter((goal): goal is LearningGoal => known.has(goal)),
  };
}

/** Which related rows to load for a public profile. */
export const publicProfileInclude = {
  languages: true,
  interests: { include: { interest: true } },
} as const;

type UserForPublicProfile = {
  id: number;
  displayName: string | null;
  studentType: "local" | "international" | null;
  realName: string;
  homeCountry: string;
  showRealName: boolean;
  showHomeCountry: boolean;
  languages: LanguageRow[];
  interests: { interest: { id: number; nameEn: string; nameZh: string } }[];
};

/**
 * What other group members get to see. The real name and the home country are only
 * included if the student switched them to public; the email is never included.
 */
export function toPublicProfile(
  user: UserForPublicProfile,
  viewerId: number,
  blockedByViewer: ReadonlySet<number> = new Set(),
): PublicProfile {
  return {
    userId: user.id,
    displayName: user.displayName ?? "Student",
    studentType: user.studentType ?? "local",
    languages: user.languages.map(toLanguageEntry),
    interests: user.interests.map((i) => i.interest),
    realName: user.showRealName && user.realName ? user.realName : null,
    homeCountry: user.showHomeCountry && user.homeCountry ? user.homeCountry : null,
    isMe: user.id === viewerId,
    blockedByMe: blockedByViewer.has(user.id),
  };
}

/** The students `userId` has blocked. */
export async function blockedIdsOf(userId: number): Promise<Set<number>> {
  const rows = await prisma.block.findMany({ where: { blockerId: userId }, select: { blockedId: true } });
  return new Set(rows.map((row) => row.blockedId));
}
