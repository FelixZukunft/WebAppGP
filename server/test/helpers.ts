// Shared by the API tests: an app with a fake mailer, a clean database and a sign-in shortcut.
import type { ProfileInput } from "@buju/shared";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/db";
import { seedBaseData } from "../src/seedData";

/** Instead of sending email, the tests keep the last code per address here. */
export const sentCodes = new Map<string, string>();

export const app = createApp({
  rateLimits: false,
  codeCooldownSeconds: 0, // the tests ask for several codes in a row; the wait has its own test
  mailer: {
    async sendLoginCode(email, code) {
      sentCodes.set(email, code);
    },
  },
});

/** Empties every table that holds user data and makes sure interests and rooms exist. */
export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(
    `TRUNCATE "reports", "messages", "group_members", "groups", "match_requests",
              "user_interests", "user_languages", "users", "email_codes" RESTART IDENTITY CASCADE`,
  );
  sentCodes.clear();
  await seedBaseData(prisma);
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
