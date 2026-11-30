// Report, block, leave, suspension and the admin page.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { adminList, env, TEAM_ADMIN_STUDENT_IDS } from "../src/env";
import { formGroups, type Candidate } from "../src/matching/rules";
import { runMatching } from "../src/matching/run";
import { makeGroup, resetDatabase, roomId, signIn, signInWithProfile } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("report", () => {
  it("reports a message with a reason; the admin sees it with the message and both student IDs", async () => {
    const { agents, userIds, groupId } = await makeGroup(3);
    const sent = (await agents[0]!.post(`/api/groups/${groupId}/messages`).send({ text: "give me your number now" })).body.data;
    const report = await agents[1]!
      .post("/api/reports")
      .send({ userId: userIds[0], messageId: sent.id, reason: "harassment", details: "keeps asking" })
      .expect(201);
    // the same report again changes nothing
    await agents[1]!.post("/api/reports").send({ userId: userIds[0], messageId: sent.id, reason: "harassment" }).expect(200);
    expect(await prisma.report.count()).toBe(1);

    const admin = await signIn("a00000001");
    const list = (await admin.get("/api/admin/reports").expect(200)).body.data;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: report.body.data.id,
      reason: "harassment",
      details: "keeps asking",
      reporter: { studentId: "b12000001" },
      reported: { studentId: "b12000000", reportCount: 1, suspended: false },
      message: { text: "give me your number now", hidden: false },
      group: { id: groupId, roomNameEn: "Night market" },
    });
  });

  it("refuses reporting yourself, a stranger, a message that is not theirs, and 'other' without words", async () => {
    const { agents, userIds, groupId } = await makeGroup(3);
    const stranger = await signInWithProfile("b19999999");
    const strangerId = (await stranger.get("/api/me")).body.data.id;
    const msg = (await agents[0]!.post(`/api/groups/${groupId}/messages`).send({ text: "hi" })).body.data;

    await agents[0]!.post("/api/reports").send({ userId: userIds[0], reason: "spam" }).expect(422);
    await agents[0]!.post("/api/reports").send({ userId: strangerId, reason: "spam" }).expect(422);
    await agents[1]!.post("/api/reports").send({ userId: userIds[2], messageId: msg.id, reason: "spam" }).expect(404);
    await stranger.post("/api/reports").send({ userId: userIds[0], messageId: msg.id, reason: "spam" }).expect(403);
    const other = await agents[1]!.post("/api/reports").send({ userId: userIds[0], reason: "other" }).expect(400);
    expect(other.body.error.fields.details).toMatch(/what happened/);
    expect(await prisma.report.count()).toBe(0);
  });
});

describe("block", () => {
  it("hides the blocked student's messages for the blocker only, and can be undone", async () => {
    const { agents, userIds, groupId } = await makeGroup(3);
    await agents[0]!.post(`/api/groups/${groupId}/messages`).send({ text: "from 0" });
    await agents[2]!.post(`/api/groups/${groupId}/messages`).send({ text: "from 2" });

    await agents[1]!.post("/api/blocks").send({ userId: userIds[0] }).expect(204);
    const texts = async (i: number) =>
      (await agents[i]!.get(`/api/groups/${groupId}/messages`)).body.data.messages.map((m: { text: string }) => m.text);
    expect(await texts(1)).toEqual(["from 2"]);
    expect(await texts(2)).toEqual(["from 0", "from 2"]);

    const group = (await agents[1]!.get(`/api/groups/${groupId}`)).body.data;
    expect(group.members.find((m: { userId: number }) => m.userId === userIds[0]).blockedByMe).toBe(true);
    expect((await agents[1]!.get("/api/blocks")).body.data).toMatchObject([{ userId: userIds[0], displayName: "Student 0" }]);

    await agents[1]!.delete(`/api/blocks/${userIds[0]}`).expect(204);
    expect(await texts(1)).toEqual(["from 0", "from 2"]);
  });

  it("the matching never puts a blocked pair together again (rule 5, both directions)", () => {
    const base = { friendUserId: null, nativeLanguages: [], learningLanguages: [], interestIds: [], waitingSince: new Date(0) };
    const people: Candidate[] = [
      { ...base, requestId: 1, userId: 1, studentType: "local", avoidUserIds: [4] },
      { ...base, requestId: 2, userId: 2, studentType: "local" },
      { ...base, requestId: 3, userId: 3, studentType: "international" },
      { ...base, requestId: 4, userId: 4, studentType: "international" },
      { ...base, requestId: 5, userId: 5, studentType: "international" },
      { ...base, requestId: 6, userId: 6, studentType: "local" },
    ];
    for (const run of [people, people.map((p) => (p.userId === 1 ? { ...p, avoidUserIds: [] } : p.userId === 4 ? { ...p, avoidUserIds: [1] } : p))]) {
      const { groups, stillWaiting } = formGroups(run);
      for (const group of groups) {
        const ids = group.map((c) => c.userId);
        expect(ids.includes(1) && ids.includes(4)).toBe(false);
      }
      expect(groups.flat().length + stillWaiting.length).toBe(6);
    }
  });

  it("only students from one's groups can be blocked", async () => {
    const { agents } = await makeGroup(3);
    const stranger = await signInWithProfile("b19999999");
    const strangerId = (await stranger.get("/api/me")).body.data.id;
    await agents[0]!.post("/api/blocks").send({ userId: strangerId }).expect(422);
  });
});

describe("leaving a group", () => {
  it("takes the student out of the group and its chat", async () => {
    const { agents, groupId } = await makeGroup(3);
    await agents[2]!.post(`/api/groups/${groupId}/leave`).expect(204);
    await agents[2]!.get(`/api/groups/${groupId}/messages`).expect(403);
    expect((await agents[2]!.get("/api/groups")).body.data).toEqual([]);
    expect((await agents[0]!.get(`/api/groups/${groupId}`)).body.data.members).toHaveLength(2);
  });
});

describe("admin", () => {
  it("is closed to students who are not on the team", async () => {
    const student = await signIn("b12345678");
    expect((await student.get("/api/admin/overview").expect(403)).body.error.code).toBe("not_admin");
    expect((await student.get("/api/me")).body.data.isAdmin).toBe(false);
    const admin = await signIn("a00000001");
    expect((await admin.get("/api/me")).body.data.isAdmin).toBe(true);
  });

  it("the admin list is the team's fixed list plus the setting of the host, each ID once and in lower case", () => {
    expect(adminList("a00000001, B12345678 ,", ["T11111111"])).toEqual(["t11111111", "a00000001", "b12345678"]);
    expect(adminList(undefined, ["t11111111"])).toEqual(["t11111111"]); // no setting on the host at all
    expect(adminList("t11111111,a00000001", ["t11111111"])).toEqual(["t11111111", "a00000001"]);
    expect(adminList("", [])).toEqual([]);
  });

  it("everyone on the team's fixed list is an admin on the running server, and the setting still counts", async () => {
    expect(env.adminStudentIds).toEqual(adminList("a00000001")); // vitest.config.ts sets ADMIN_STUDENT_IDS=a00000001
    for (const studentId of TEAM_ADMIN_STUDENT_IDS) {
      const member = await signIn(studentId);
      expect((await member.get("/api/me")).body.data.isAdmin).toBe(true);
      await member.get("/api/admin/overview").expect(200);
    }
  });

  it("suspending signs the student out, ends their waiting and blocks a new sign-in; it is logged", async () => {
    const { agents, userIds } = await makeGroup(3);
    await agents[0]!.post(`/api/rooms/${await roomId("Café")}/requests`).send({}).expect(201);
    const admin = await signIn("a00000001");
    await admin.patch(`/api/admin/users/${userIds[0]}`).send({ suspended: true, note: "3 reports" }).expect(204);

    expect((await agents[0]!.get("/api/me").expect(403)).body.error.code).toBe("account_suspended");
    expect((await agents[0]!.post("/api/login-codes").send({ studentId: "b12000000" }).expect(403)).body.error.code).toBe(
      "account_suspended",
    );
    expect(await prisma.matchRequest.count({ where: { userId: userIds[0], status: "waiting" } })).toBe(0);

    const overview = (await admin.get("/api/admin/overview")).body.data;
    expect(overview.suspended).toBe(1);
    expect(overview.recentActions[0]).toMatchObject({ action: "suspend", note: "3 reports", admin: { studentId: "a00000001" } });

    await admin.patch(`/api/admin/users/${userIds[0]}`).send({ suspended: false }).expect(204);
    await agents[0]!.get("/api/me").expect(200);
  });

  it("does not let a team member be suspended", async () => {
    const admin = await signIn("a00000001");
    const id = (await admin.get("/api/me")).body.data.id;
    await admin.patch(`/api/admin/users/${id}`).send({ suspended: true }).expect(422);
  });

  it("hides a message for everyone, and marks a report as reviewed", async () => {
    const { agents, userIds, groupId } = await makeGroup(3);
    const msg = (await agents[0]!.post(`/api/groups/${groupId}/messages`).send({ text: "buy crypto here" })).body.data;
    const report = (await agents[1]!.post("/api/reports").send({ userId: userIds[0], messageId: msg.id, reason: "spam" })).body.data;
    const admin = await signIn("a00000001");

    await admin.patch(`/api/admin/messages/${msg.id}`).send({ hidden: true }).expect(204);
    expect((await agents[2]!.get(`/api/groups/${groupId}/messages`)).body.data.messages).toEqual([]);
    await admin.patch(`/api/admin/reports/${report.id}`).send({ status: "reviewed", note: "hidden" }).expect(204);
    expect((await admin.get("/api/admin/reports")).body.data).toEqual([]);
    expect((await admin.get("/api/admin/reports?status=all")).body.data[0].status).toBe("reviewed");
  });

  it("closes a group: it leaves the members' group page and the chat stops", async () => {
    const { agents, groupId } = await makeGroup(3);
    const admin = await signIn("a00000001");
    await admin.patch(`/api/admin/groups/${groupId}`).send({ status: "closed" }).expect(204);
    expect((await agents[0]!.get("/api/groups")).body.data).toEqual([]);
    await agents[0]!.post(`/api/groups/${groupId}/messages`).send({ text: "hello?" }).expect(403);
    const groups = (await admin.get("/api/admin/groups")).body.data;
    expect(groups[0]).toMatchObject({ id: groupId, status: "closed", members: expect.any(Array) });
  });

  it("adds a room, switches a room off (ending its waiting requests) and on again", async () => {
    const admin = await signIn("a00000001");
    const student = await signInWithProfile("b12345678");
    const cafe = await roomId("Café");
    await student.post(`/api/rooms/${cafe}/requests`).send({}).expect(201);

    const rooms = (await admin.post("/api/admin/rooms").send({ type: "interest", nameEn: "Board games", nameZh: "桌遊" }).expect(201)).body.data;
    expect(rooms.at(-1)).toMatchObject({ nameEn: "Board games", active: true });
    await admin.post("/api/admin/rooms").send({ type: "interest", nameEn: "Board games", nameZh: "桌遊" }).expect(400);

    await admin.patch(`/api/admin/rooms/${cafe}`).send({ active: false }).expect(200);
    const names = (await student.get("/api/rooms")).body.data.map((r: { nameEn: string }) => r.nameEn);
    expect(names).toContain("Board games");
    expect(names).not.toContain("Café");
    await student.post(`/api/rooms/${cafe}/requests`).send({}).expect(404);
    expect(await prisma.matchRequest.count({ where: { status: "waiting" } })).toBe(0);

    await admin.patch(`/api/admin/rooms/${cafe}`).send({ active: true }).expect(200);
    await student.post(`/api/rooms/${cafe}/requests`).send({}).expect(201);
  });

  it("runs the matching now and finds students by student ID or name", async () => {
    const admin = await signIn("a00000001");
    const night = await roomId("Night market");
    for (const [id, type] of [["b10000001", "local"], ["t10000002", "international"], ["t10000003", "international"]] as const) {
      const agent = await signInWithProfile(id, { studentType: type, displayName: `Name ${id}` });
      await agent.post(`/api/rooms/${night}/requests`).send({}).expect(201);
    }
    const summary = (await admin.post("/api/admin/matching").send({}).expect(200)).body.data;
    expect(summary).toContainEqual(expect.objectContaining({ room: "Night market", groupsFormed: 1 }));
    expect((await admin.get("/api/admin/actions")).body.data[0]).toMatchObject({ action: "run_matching", note: "1 groups formed" });

    const found = (await admin.get("/api/admin/students?q=t10000002")).body.data;
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ studentId: "t10000002", groupCount: 1 });
    expect((await admin.get("/api/admin/students?q=name b1")).body.data).toHaveLength(1);
  });

  it("suspended students are left out of the matching", async () => {
    const night = await roomId("Night market");
    const ids: number[] = [];
    for (const [id, type] of [["b10000001", "local"], ["t10000002", "international"], ["t10000003", "international"]] as const) {
      const agent = await signInWithProfile(id, { studentType: type });
      await agent.post(`/api/rooms/${night}/requests`).send({}).expect(201);
      ids.push((await agent.get("/api/me")).body.data.id);
    }
    await prisma.user.update({ where: { id: ids[0] }, data: { suspendedAt: new Date() } });
    const summary = await runMatching();
    expect(summary.find((r) => r.room === "Night market")?.groupsFormed ?? 0).toBe(0);
  });
});
