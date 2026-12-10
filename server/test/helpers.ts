// Shared by the API tests: an app with a fake mailer, a clean database and a sign-in shortcut.
import type { ProfileInput } from "@buju/shared";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/db";
import type { GroupReadyInfo } from "../src/mail";
import { ROOMS, seedBaseData } from "../src/seedData";

/** Instead of sending email, the tests keep the last code per address here. */
export const sentCodes = new Map<string, string>();

/** The "your group is ready" emails the app would have sent, in order. */
export const sentGroupMails: ({ email: string } & GroupReadyInfo)[] = [];

export const app = createApp({
  rateLimits: false,
  codeCooldownSeconds: 0, // the tests ask for several codes in a row; the wait has its own test
  mailer: {
    async sendLoginCode(email, code) {
      sentCodes.set(email, code);
    },
    async sendGroupReady(email, group) {
      sentGroupMails.push({ email, ...group });
    },
  },
});

/** Empties every table that holds user data and makes sure interests and rooms exist. */
export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(
    `TRUNCATE "meetup_responses", "meetup_votes", "meetup_options", "meetups", "admin_actions", "blocks", "reports", "messages", "group_members", "groups", "match_requests",
              "user_interests", "user_languages", "users", "email_codes", "matching_runs" RESTART IDENTITY CASCADE`,
  );
  sentCodes.clear();
  sentGroupMails.length = 0;
  // rooms added by an admin test go again; the starter rooms are switched on again by the seed
  await prisma.room.deleteMany({ where: { nameEn: { notIn: ROOMS.map((room) => room.nameEn) } } });
  await seedBaseData(prisma);
  await prisma.room.updateMany({ data: { active: true } });
}

/** Signs a student in the real way (code request, then code check) and returns a client that keeps the cookie. */
export async function signIn(studentId: string) {
  const agent = request.agent(app);
  await agent.post("/api/login-codes").send({ studentId }).expect(201);
  const code = sentCodes.get(`${studentId}@ntu.edu.tw`)!;
  await agent.post("/api/session").send({ studentId, code }).expect(201);
  return agent;
}

export async function interestIds(...names: string[]): Promise<number[]> {
  const rows = await prisma.interest.findMany({ where: { nameEn: { in: names } } });
  return rows.map((row) => row.id);
}

export async function roomId(nameEn: string): Promise<number> {
  return (await prisma.room.findUniqueOrThrow({ where: { nameEn } })).id;
}

/** A complete profile; pass fields to change it. */
export async function profile(overrides: Partial<ProfileInput> = {}): Promise<ProfileInput> {
  return {
    displayName: "Mei",
    studentType: "local",
    goal: "both",
    languages: [
      { code: "zh", kind: "native", level: "native" },
      { code: "en", kind: "learning", level: "intermediate" },
    ],
    interestIds: await interestIds("Hiking", "Music"),
    ...overrides,
  };
}

/** Signs in and saves a complete profile. */
export async function signInWithProfile(studentId: string, overrides: Partial<ProfileInput> = {}) {
  const agent = await signIn(studentId);
  await agent.put("/api/me/profile").send(await profile(overrides)).expect(200);
  return agent;
}

/**
 * Signs in `size` students with complete profiles and puts them straight into one group of the
 * "Night market" room (without the matching, which has its own tests). Returns their clients.
 */
export async function makeGroup(size = 3, prefix = "b120000") {
  const agents = [];
  const userIds: number[] = [];
  for (let i = 0; i < size; i++) {
    const studentId = `${prefix}${String(i).padStart(2, "0")}`;
    agents.push(await signInWithProfile(studentId, { displayName: `Student ${i}` }));
    userIds.push((await prisma.user.findUniqueOrThrow({ where: { email: `${studentId}@ntu.edu.tw` } })).id);
  }
  const group = await prisma.group.create({
    data: { roomId: await roomId("Night market"), members: { create: userIds.map((userId) => ({ userId })) } },
  });
  return { agents, userIds, groupId: group.id };
}

/** Signs in once more and returns the "buju_session=..." cookie, for clients that are not supertest (Socket.IO). */
export async function sessionCookie(studentId: string): Promise<string> {
  await request(app).post("/api/login-codes").send({ studentId }).expect(201);
  const code = sentCodes.get(`${studentId}@ntu.edu.tw`)!;
  const res = await request(app).post("/api/session").send({ studentId, code }).expect(201);
  return res.headers["set-cookie"]![0]!.split(";")[0]!;
}
