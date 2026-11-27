// API tests. They call the real routes and use a real PostgreSQL database (buju_test).
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { hashLoginCode } from "../src/auth";
import { prisma } from "../src/db";
import { runMatching } from "../src/matching/run";
import { createApp } from "../src/app";
import { app, profile, resetDatabase, roomId, sentCodes, signIn, signInWithProfile } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("sign-in with a code", () => {
  it("signs in with the right code, creates the account and sets an httpOnly cookie", async () => {
    const agent = request.agent(app);
    const sent = await agent.post("/api/login-codes").send({ studentId: "B12345678" }).expect(201);
    expect(sent.body.data).toEqual({ email: "b12345678@ntu.edu.tw", expiresInMinutes: 10 });

    const code = sentCodes.get("b12345678@ntu.edu.tw")!;
    expect(code).toMatch(/^\d{6}$/);

    const session = await agent.post("/api/session").send({ studentId: "b12345678", code }).expect(201);
    expect(session.headers["set-cookie"]![0]).toMatch(/buju_session=.+HttpOnly/);
    expect(session.body.data).toMatchObject({ studentId: "b12345678", profileComplete: false });

    const me = await agent.get("/api/me").expect(200);
    expect(me.body.data.email).toBe("b12345678@ntu.edu.tw");
    expect(await prisma.user.count()).toBe(1);
  });

  it("stores only a hash of the code, and a code works once", async () => {
    const agent = request.agent(app);
    await agent.post("/api/login-codes").send({ studentId: "b12345678" }).expect(201);
    const code = sentCodes.get("b12345678@ntu.edu.tw")!;

    const row = await prisma.emailCode.findFirstOrThrow();
    expect(row.codeHash).not.toContain(code);
    expect(row.codeHash).toBe(hashLoginCode("b12345678@ntu.edu.tw", code));

    await agent.post("/api/session").send({ studentId: "b12345678", code }).expect(201);
    const again = await request(app).post("/api/session").send({ studentId: "b12345678", code }).expect(401);
    expect(again.body.error.code).toBe("code_expired");
  });

  it("rejects a wrong code, and locks the code after 5 wrong tries", async () => {
    await request(app).post("/api/login-codes").send({ studentId: "b12345678" }).expect(201);
    const code = sentCodes.get("b12345678@ntu.edu.tw")!;
    const wrong = code === "000000" ? "111111" : "000000";

    for (let attempt = 1; attempt <= 5; attempt++) {
      const res = await request(app).post("/api/session").send({ studentId: "b12345678", code: wrong }).expect(401);
      expect(res.body.error.code).toBe("invalid_code");
    }
    // now even the right code is refused
    const locked = await request(app).post("/api/session").send({ studentId: "b12345678", code }).expect(429);
    expect(locked.body.error.code).toBe("too_many_attempts");
    expect(await prisma.user.count()).toBe(0);
  });

  it("rejects a code that is older than 10 minutes", async () => {
    await request(app).post("/api/login-codes").send({ studentId: "b12345678" }).expect(201);
    const code = sentCodes.get("b12345678@ntu.edu.tw")!;
    await prisma.emailCode.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    const res = await request(app).post("/api/session").send({ studentId: "b12345678", code }).expect(401);
    expect(res.body.error.code).toBe("code_expired");
  });

  it("rejects something that is not a student ID and names the field", async () => {
    const res = await request(app).post("/api/login-codes").send({ studentId: "hello@gmail.com" }).expect(400);
    expect(res.body.error.code).toBe("validation_failed");
    expect(res.body.error.fields).toHaveProperty("studentId");
    expect(await prisma.emailCode.count()).toBe(0);
  });

  it("stops answering sign-in calls after 10 tries from one address", async () => {
    const limited = createApp({ mailer: { async sendLoginCode() {}, async sendGroupReady() {} }, codeCooldownSeconds: 0 }); // rate limits on, as in production
    for (let call = 1; call <= 10; call++) {
      await request(limited).post("/api/login-codes").send({ studentId: "b12345678" }).expect(201);
    }
    const blocked = await request(limited).post("/api/login-codes").send({ studentId: "b12345678" }).expect(429);
    expect(blocked.body.error.code).toBe("too_many_attempts");
  });

  it("sends at most one code per student ID and minute", async () => {
    const waiting = createApp({ rateLimits: false, mailer: { async sendLoginCode() {}, async sendGroupReady() {} } }); // the 60-second wait, as in production
    await request(waiting).post("/api/login-codes").send({ studentId: "b12345678" }).expect(201);
    const again = await request(waiting).post("/api/login-codes").send({ studentId: "b12345678" }).expect(429);
    expect(again.body.error.code).toBe("code_recently_sent");
    expect(again.body.error.message).toMatch(/junk folder/);
    // another student ID is not held up
    await request(waiting).post("/api/login-codes").send({ studentId: "r11223344" }).expect(201);

    // a minute later a new code may go out
    await prisma.emailCode.updateMany({ data: { createdAt: new Date(Date.now() - 61_000) } });
    await request(waiting).post("/api/login-codes").send({ studentId: "b12345678" }).expect(201);
  });

  it("says so when the email cannot be sent, and keeps no code that never arrived", async () => {
    const broken = createApp({
      rateLimits: false,
      mailer: {
        async sendLoginCode() {
          throw new Error("SMTP refused");
        },
        async sendGroupReady() {},
      },
    });
    const res = await request(broken).post("/api/login-codes").send({ studentId: "b12345678" }).expect(502);
    expect(res.body.error.code).toBe("mail_failed");
    expect(await prisma.emailCode.count()).toBe(0);
    // so the 60-second wait does not block the next try
    await request(app).post("/api/login-codes").send({ studentId: "b12345678" }).expect(201);
  });

  it("answers 401 without a session, and after signing out", async () => {
    const res = await request(app).get("/api/me").expect(401);
    expect(res.body.error.code).toBe("not_signed_in");

    const agent = await signIn("b12345678");
    await agent.get("/api/me").expect(200);
    await agent.delete("/api/session").expect(204);
    await agent.get("/api/me").expect(401);
  });
});

describe("profile", () => {
  it("saves a complete profile with its languages and interests", async () => {
    const agent = await signIn("b12345678");
    const input = await profile({ realName: "Chen Mei", showRealName: true });
    const res = await agent.put("/api/me/profile").send(input).expect(200);

    expect(res.body.data).toMatchObject({ displayName: "Mei", studentType: "local", profileComplete: true, missingFields: [] });
    expect(res.body.data.languages).toHaveLength(2);
    expect(await prisma.userLanguage.count()).toBe(2);
    expect(await prisma.userInterest.count()).toBe(2);
  });

  it("rejects an incomplete profile, names the field and saves nothing", async () => {
    const agent = await signIn("b12345678");
    const { displayName: _removed, ...withoutName } = await profile();
    const res = await agent.put("/api/me/profile").send(withoutName).expect(400);

    expect(res.body.error.code).toBe("validation_failed");
    expect(res.body.error.fields).toHaveProperty("displayName");
    expect(await prisma.userLanguage.count()).toBe(0);
    expect((await agent.get("/api/me")).body.data.profileComplete).toBe(false);
  });

  it("rejects a profile without a native language", async () => {
    const agent = await signIn("b12345678");
    const input = await profile({ languages: [{ code: "en", kind: "learning", level: "beginner" }] });
    const res = await agent.put("/api/me/profile").send(input).expect(400);
    expect(res.body.error.fields).toHaveProperty("languages");
  });

  it("lists the languages, interests and rooms to pick from", async () => {
    const agent = await signIn("b12345678");
    const res = await agent.get("/api/options").expect(200);
    expect(res.body.data.languages.length).toBeGreaterThan(5);
    expect(res.body.data.interests).toHaveLength(12);
    expect(res.body.data.rooms.map((r: { nameEn: string }) => r.nameEn)).toContain("Night market");
  });
});

describe("joining a room", () => {
  it("refuses a student whose profile is not complete", async () => {
    const agent = await signIn("b12345678");
    const res = await agent.post(`/api/rooms/${await roomId("Night market")}/requests`).send({}).expect(422);
    expect(res.body.error.code).toBe("profile_incomplete");
    expect(await prisma.matchRequest.count()).toBe(0);
  });

  it("puts the student into the queue and shows it on the room", async () => {
    const agent = await signInWithProfile("b12345678");
    const nightMarket = await roomId("Night market");
    const res = await agent.post(`/api/rooms/${nightMarket}/requests`).send({}).expect(201);
    expect(res.body.data).toMatchObject({ status: "waiting", matchingAt: "20:00" });

    const rooms = (await agent.get("/api/rooms").expect(200)).body.data;
    const waitingIn = rooms.filter((r: { myRequest: unknown }) => r.myRequest).map((r: { nameEn: string }) => r.nameEn);
    expect(waitingIn).toEqual(["Night market"]);
  });

  it("answers 409 when the student joins the same room twice, but allows a second room", async () => {
    const agent = await signInWithProfile("b12345678");
    const nightMarket = await roomId("Night market");
    await agent.post(`/api/rooms/${nightMarket}/requests`).send({}).expect(201);

    const twice = await agent.post(`/api/rooms/${nightMarket}/requests`).send({}).expect(409);
    expect(twice.body.error.code).toBe("already_waiting");
    expect(await prisma.matchRequest.count()).toBe(1);

    await agent.post(`/api/rooms/${await roomId("Café")}/requests`).send({}).expect(201);
  });

  it("the database itself refuses a second waiting request (unique index)", async () => {
    await signInWithProfile("b12345678");
    const user = await prisma.user.findFirstOrThrow();
    const room = await roomId("Night market");
    await prisma.matchRequest.create({ data: { userId: user.id, roomId: room } });
    await expect(prisma.matchRequest.create({ data: { userId: user.id, roomId: room } })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("lets a student cancel the own request and join again, but not cancel someone else's", async () => {
    const mei = await signInWithProfile("b12345678");
    const tom = await signInWithProfile("t14000001", { displayName: "Tom", studentType: "international" });
    const nightMarket = await roomId("Night market");
    const { id } = (await mei.post(`/api/rooms/${nightMarket}/requests`).send({}).expect(201)).body.data;

    await tom.delete(`/api/requests/${id}`).expect(404);
    await mei.delete(`/api/requests/${id}`).expect(204);
    await mei.post(`/api/rooms/${nightMarket}/requests`).send({}).expect(201);
  });

  it("takes a friend by student ID, and refuses a friend without an account", async () => {
    const mei = await signInWithProfile("b12345678");
    await signInWithProfile("b12345679", { displayName: "Lin" });
    const nightMarket = await roomId("Night market");

    const unknown = await mei.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: "b99999999" }).expect(422);
    expect(unknown.body.error.code).toBe("friend_not_found");

    const ok = await mei.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: "b12345679" }).expect(201);
    expect(ok.body.data.friendStudentId).toBe("b12345679");
  });

  it("tells a student whether the friend has named them back for the same room", async () => {
    const mei = await signInWithProfile("b12345678");
    const lin = await signInWithProfile("b12345679", { displayName: "Lin" });
    const nightMarket = await roomId("Night market");
    const beach = await roomId("Beach");
    type Agent = typeof mei;
    const requestIn = async (agent: Agent, room: number) =>
      (await agent.get("/api/rooms").expect(200)).body.data.find((r: { id: number }) => r.id === room).myRequest;

    const joined = await mei.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: "b12345679" }).expect(201);
    expect(joined.body.data.friendConfirmed).toBe(false);

    // Lin waits in the same room without naming Mei, and names her in another room: neither counts
    const alone = await lin.post(`/api/rooms/${nightMarket}/requests`).send({}).expect(201);
    await lin.post(`/api/rooms/${beach}/requests`).send({ friendStudentId: "b12345678" }).expect(201);
    expect((await requestIn(mei, nightMarket)).friendConfirmed).toBe(false);
    expect((await requestIn(lin, nightMarket)).friendConfirmed).toBe(false);
    expect((await requestIn(lin, beach)).friendConfirmed).toBe(false);

    // Lin joins the room again and enters Mei's student ID
    await lin.delete(`/api/requests/${alone.body.data.id}`).expect(204);
    const back = await lin.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: "b12345678" }).expect(201);
    expect(back.body.data.friendConfirmed).toBe(true);
    expect((await requestIn(mei, nightMarket)).friendConfirmed).toBe(true);
    expect((await requestIn(lin, nightMarket)).friendConfirmed).toBe(true);
  });
});

describe("matching and groups", () => {
  it("forms a mixed group from six waiting students and shows members only their public fields", async () => {
    const nightMarket = await roomId("Night market");
    const students = [
      ["b10000001", "local"],
      ["b10000002", "local"],
      ["b10000003", "local"],
      ["t10000001", "international"],
      ["t10000002", "international"],
      ["t10000003", "international"],
    ] as const;
    const agents = [];
    for (const [studentId, studentType] of students) {
      const agent = await signInWithProfile(studentId, {
        displayName: `Student ${studentId}`,
        studentType,
        realName: `Real name of ${studentId}`,
        showRealName: studentId === "b10000001", // only this one makes the real name public
      });
      await agent.post(`/api/rooms/${nightMarket}/requests`).send({}).expect(201);
      agents.push(agent);
    }
    const outsider = await signInWithProfile("b10000009", { displayName: "Outsider" });

    const summary = await runMatching();
    expect(summary).toEqual([
      { room: "Night market", waitingBefore: 6, groupsFormed: 1, studentsMatched: 6, stillWaiting: 0 },
    ]);

    const groups = (await agents[3]!.get("/api/groups").expect(200)).body.data;
    expect(groups).toHaveLength(1);
    const members = groups[0].members as { displayName: string; realName: string | null; studentType: string }[];
    expect(members).toHaveLength(6);
    expect(members.filter((m) => m.studentType === "local")).toHaveLength(3);
    // private stays private: only the one student who switched it on shows a real name, and no email is sent
    expect(members.filter((m) => m.realName !== null).map((m) => m.displayName)).toEqual(["Student b10000001"]);
    expect(JSON.stringify(groups)).not.toContain("@ntu.edu.tw");

    // the requests are no longer waiting
    const rooms = (await agents[0]!.get("/api/rooms")).body.data;
    expect(rooms.every((r: { myRequest: unknown }) => r.myRequest === null)).toBe(true);

    // someone outside the group cannot open it
    const refused = await outsider.get(`/api/groups/${groups[0].id}`).expect(403);
    expect(refused.body.error.code).toBe("not_a_member");
    expect((await outsider.get("/api/groups")).body.data).toEqual([]);
  });

  it("forms no group when only local students are waiting", async () => {
    const nightMarket = await roomId("Night market");
    for (const studentId of ["b10000001", "b10000002", "b10000003", "b10000004"]) {
      const agent = await signInWithProfile(studentId, { displayName: studentId });
      await agent.post(`/api/rooms/${nightMarket}/requests`).send({}).expect(201);
    }
    const summary = await runMatching();
    expect(summary[0]).toMatchObject({ groupsFormed: 0, stillWaiting: 4 });
    expect(await prisma.group.count()).toBe(0);
    expect(await prisma.matchRequest.count({ where: { status: "waiting" } })).toBe(4);
  });
});
