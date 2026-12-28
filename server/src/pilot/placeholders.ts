// Placeholder internationals for the pilot. Many local students take part in the pilot and few international
// ones, and every group needs both (rules.ts). So that the locals can still be matched, the team adds made-up
// international students to the rooms where locals wait:
//
//   npm run placeholders              shows per room how many would be added; changes nothing
//   npm run placeholders -- --add     adds them (before the matching at 20:00)
//   npm run placeholders -- --stop    takes every placeholder out of the rooms again
//   npm run placeholders -- --leave   takes every placeholder out of the groups it is in (after the pilot)
//
// The local students are told before they join that some international profiles are placeholders run by
// the team and will not answer. A placeholder has "(test)" in its name and a student ID that no NTU student
// has (z99ph0001, ...); it cannot sign in, never gets email, and npm run pilot counts it apart.
// Its languages, goal and interests are drawn from the same made-up population as npm run simulate
// (simulate.ts), so they were fixed before anyone saw the profiles of the local students.
import { PLACEHOLDER_ID_PREFIX, emailForStudentId, isPlaceholderEmail, type Goal, type LanguageLevel } from "@buju/shared";
import { prisma } from "../db";
import { planSeats } from "../matching/rules";
import { drawProfile, seededRandom } from "../matching/simulate";
import { INTERESTS } from "../seedData";

export type PlaceholderProfile = {
  studentId: string;
  displayName: string;
  homeCountry: string;
  goal: Goal;
  languages: { code: string; kind: "native" | "learning"; level: LanguageLevel }[];
  /** English names of interests, as in seedData.ts */
  interests: string[];
};

export type RoomTopUp = {
  room: string;
  /** local students waiting */
  locals: number;
  /** real international students waiting */
  internationals: number;
  /** placeholders already waiting */
  placeholders: number;
  /** placeholders this run adds (or would add) */
  adding: number;
};

/**
 * How many more international students a room needs so that every local student waiting there can get a group:
 * a group may hold at most two locals for each international (rules.ts), and has 3 to 6 members.
 * `internationals` counts everyone international who already waits, placeholders included.
 */
export function placeholdersNeeded(locals: number, internationals: number): number {
  if (locals === 0 || internationals >= locals * 2) return 0;
  for (let adding = 0; adding <= locals * 2; adding++) {
    const total = internationals + adding;
    if (locals <= total * 2 && planSeats(locals, total)) return adding;
  }
  throw new Error(`no number of placeholders gives ${locals} locals a group`);
}

// a first name and home country for each native language of the made-up internationals (simulate.ts)
const PEOPLE: Record<string, [country: string, name: string][]> = {
  en: [["United States", "Emma"], ["United Kingdom", "Oliver"], ["Canada", "Liam"], ["Australia", "Chloe"]],
  ja: [["Japan", "Yuki"], ["Japan", "Haruto"], ["Japan", "Sakura"]],
  ko: [["South Korea", "Minji"], ["South Korea", "Jisoo"], ["South Korea", "Hyunwoo"]],
  de: [["Germany", "Lukas"], ["Austria", "Anna"], ["Germany", "Mia"]],
  fr: [["France", "Hugo"], ["France", "Léa"], ["France", "Camille"]],
  vi: [["Vietnam", "Linh"], ["Vietnam", "Minh"]],
  id: [["Indonesia", "Putri"], ["Indonesia", "Rizky"]],
  es: [["Spain", "Lucía"], ["Mexico", "Diego"], ["Spain", "Pablo"]],
  ms: [["Malaysia", "Aisyah"], ["Malaysia", "Hafiz"]],
  th: [["Thailand", "Ploy"], ["Thailand", "Krit"]],
};

/** Placeholder number `n` (1, 2, ...): the same number always gives the same profile. */
export function placeholderProfile(n: number): PlaceholderProfile {
  const random = seededRandom(20261209 + n);
  const drawn = drawProfile(false, random);
  const native = drawn.nativeLanguages[0]!;
  const people = PEOPLE[native];
  if (!people) throw new Error(`no placeholder names for native language ${native}`);
  const [homeCountry, name] = people[Math.floor(random() * people.length)]!;
  return {
    studentId: `${PLACEHOLDER_ID_PREFIX}${String(n).padStart(4, "0")}`,
    displayName: `${name} (test)`,
    homeCountry,
    goal: drawn.goal ?? "both",
    languages: [
      ...drawn.nativeLanguages.map((code) => ({ code, kind: "native" as const, level: "native" as const })),
      ...Object.entries(drawn.learningLevels ?? {}).map(([code, level]) => ({ code, kind: "learning" as const, level })),
    ],
    interests: drawn.interestIds.map((id) => INTERESTS[id - 1]!.nameEn),
  };
}

const placeholderUser = { email: { startsWith: PLACEHOLDER_ID_PREFIX } };

/**
 * For every room where local students wait: how many placeholders it needs, and with `write` they are added.
 * Placeholders that wait nowhere (after an earlier evening's matching) are used again before new ones are made.
 */
export async function topUpPlaceholders({ write }: { write: boolean }): Promise<RoomTopUp[]> {
  const rooms = await prisma.room.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  const result: RoomTopUp[] = [];
  for (const room of rooms) {
    const waiting = await prisma.matchRequest.findMany({
      where: { roomId: room.id, status: "waiting", user: { suspendedAt: null } },
      select: { user: { select: { email: true, studentType: true } } },
    });
    const locals = waiting.filter((r) => r.user.studentType === "local").length;
    if (locals === 0) continue;
    const placeholders = waiting.filter((r) => isPlaceholderEmail(r.user.email)).length;
    const internationals = waiting.filter((r) => r.user.studentType === "international").length - placeholders;
    const adding = placeholdersNeeded(locals, internationals + placeholders);
    result.push({ room: room.nameEn, locals, internationals, placeholders, adding });
    if (write && adding > 0) await addToRoom(room.id, adding);
  }
  return result;
}

async function addToRoom(roomId: number, count: number): Promise<void> {
  const free = await prisma.user.findMany({
    where: { ...placeholderUser, requests: { none: { status: "waiting" } } },
    orderBy: { id: "asc" },
    take: count,
    select: { id: true },
  });
  const userIds = free.map((user) => user.id);
  while (userIds.length < count) userIds.push(await createPlaceholder());
  await prisma.matchRequest.createMany({ data: userIds.map((userId) => ({ userId, roomId })) });
}

async function createPlaceholder(): Promise<number> {
  const existing = await prisma.user.findMany({ where: placeholderUser, select: { email: true } });
  const highest = Math.max(0, ...existing.map((user) => Number(user.email.slice(PLACEHOLDER_ID_PREFIX.length, PLACEHOLDER_ID_PREFIX.length + 4))));
  const profile = placeholderProfile(highest + 1);
  const interests = await prisma.interest.findMany({ where: { nameEn: { in: profile.interests } }, select: { id: true } });
  const user = await prisma.user.create({
    data: {
      email: emailForStudentId(profile.studentId),
      displayName: profile.displayName,
      studentType: "international",
      goal: profile.goal,
      homeCountry: profile.homeCountry,
      showHomeCountry: true,
      languages: { create: profile.languages.map((l) => ({ languageCode: l.code, kind: l.kind, level: l.level })) },
      interests: { create: interests.map((interest) => ({ interestId: interest.id })) },
    },
  });
  return user.id;
}

/** Takes every placeholder out of the rooms (their waiting requests end). Returns how many requests ended. */
export async function stopPlaceholders(): Promise<number> {
  const { count } = await prisma.matchRequest.updateMany({
    where: { status: "waiting", user: placeholderUser },
    data: { status: "cancelled" },
  });
  return count;
}

/**
 * Takes every placeholder out of the groups it is in, as if it had left them (after the pilot). The group page
 * shows only members who have not left, so the "(test)" profiles disappear there; the real students, the group
 * and its chat stay. Returns how many group memberships ended. Running it again changes nothing.
 */
export async function leavePlaceholders(): Promise<number> {
  const { count } = await prisma.groupMember.updateMany({
    where: { leftAt: null, user: placeholderUser },
    data: { leftAt: new Date() },
  });
  return count;
}
