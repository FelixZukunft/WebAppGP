// More languages, typed-in languages, A1-C2 levels, learning goals, and the test accounts.
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/db";
import { app, makeGroup, profile, resetDatabase, signIn } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("languages and learning goals", () => {
  it("saves a typed-in language, a new level and what the student wants from it", async () => {
    const agent = await signIn("b12345678");
    const saved = await agent
      .put("/api/me/profile")
      .send(
        await profile({
          languages: [
            { code: "zh", kind: "native", level: "native", goals: ["travel"] }, // goals of a native language are dropped
            { code: "custom:Amis", kind: "native", level: "native" },
            { code: "en", kind: "learning", level: "upper_intermediate", goals: ["work", "conversation", "work"] },
            { code: "it", kind: "learning", level: "fluent" },
          ],
        }),
      )
      .expect(200);
    expect(saved.body.data.languages).toEqual(
      expect.arrayContaining([
        { code: "zh", kind: "native", level: "native", goals: [] },
        { code: "custom:Amis", kind: "native", level: "native", goals: [] },
        { code: "en", kind: "learning", level: "upper_intermediate", goals: ["work", "conversation"] },
        { code: "it", kind: "learning", level: "fluent", goals: [] },
      ]),
    );
  });

  it("refuses an unknown code, an empty or offensive typed-in language and an unknown goal", async () => {
    const agent = await signIn("b12345678");
    for (const entry of [
      { code: "xx", kind: "learning", level: "beginner" },
      { code: "custom:", kind: "learning", level: "beginner" },
      { code: "custom:shit", kind: "learning", level: "beginner" },
      { code: "en", kind: "learning", level: "beginner", goals: ["get rich"] },
    ]) {
      const languages = [{ code: "zh", kind: "native", level: "native" }, entry];
      await agent.put("/api/me/profile").send(await profile({ languages } as never)).expect(400);
    }
  });

  it("shows the other members the level and the learning goals", async () => {
    const { agents, groupId } = await makeGroup(3);
    await agents[0]!
      .put("/api/me/profile")
      .send(
        await profile({
          displayName: "Student 0",
          languages: [
            { code: "zh", kind: "native", level: "native" },
            { code: "en", kind: "learning", level: "elementary", goals: ["friends"] },
          ],
        }),
      )
      .expect(200);
    const group = (await agents[1]!.get(`/api/groups/${groupId}`)).body.data;
    const member = group.members.find((m: { displayName: string }) => m.displayName === "Student 0");
    expect(member.languages).toContainEqual({ code: "en", kind: "learning", level: "elementary", goals: ["friends"] });
  });
});

describe("test accounts", () => {
  const withTestAccounts = createApp({ mailer: { async sendLoginCode() {}, async sendGroupReady() {} }, rateLimits: false, testAccounts: true });
  const withoutTestAccounts = createApp({
    rateLimits: false,
    testAccounts: false,
    codeCooldownSeconds: 0,
    mailer: { async sendLoginCode() {}, async sendGroupReady() {} },
  });

  it("z00000002 signs in with code 2, without any email or stored code", async () => {
    const agent = request.agent(withTestAccounts);
    const sent = await agent.post("/api/login-codes").send({ studentId: "z00000002" }).expect(201);
    expect(sent.body.data.testAccount).toBe(true);
    expect(await prisma.emailCode.count()).toBe(0);

    const wrong = await agent.post("/api/session").send({ studentId: "z00000002", code: "1" }).expect(401);
    expect(wrong.body.error.message).toMatch(/code is 2/);
    const ok = await agent.post("/api/session").send({ studentId: "z00000002", code: "2" }).expect(201);
    expect(ok.body.data.studentId).toBe("z00000002");
  });

  it("does nothing special when test accounts are off (production)", async () => {
    await request(withoutTestAccounts).post("/api/login-codes").send({ studentId: "z00000001" }).expect(201);
    expect(await prisma.emailCode.count()).toBe(1); // a normal code, sent by email
    const res = await request(withoutTestAccounts).post("/api/session").send({ studentId: "z00000001", code: "1" }).expect(401);
    expect(res.body.error.code).toBe("invalid_code");
  });

  it("a short code never signs in a real student ID", async () => {
    await request(app).post("/api/login-codes").send({ studentId: "b12345678" }).expect(201);
    await request(app).post("/api/session").send({ studentId: "b12345678", code: "1" }).expect(401);
  });
});
