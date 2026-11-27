// Deleting the account: DELETE /api/me. The student's data goes; what protects others (reports, blocks) stays.
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { app, makeGroup, resetDatabase, roomId, signIn } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("deleting the account", () => {
  it("needs a session", async () => {
    await request(app).delete("/api/me").expect(401);
  });

  it("removes profile, languages, interests, messages, memberships and waiting requests, and signs out", async () => {
    const { agents, userIds, groupId } = await makeGroup(3);
    const me = agents[0]!;
    const myId = userIds[0]!;
    await me.post(`/api/groups/${groupId}/messages`).send({ text: "Hello everyone" }).expect(201);
    await me.post(`/api/rooms/${await roomId("Café")}/requests`).send({}).expect(201);

    await me.delete("/api/me").expect(204);

    await me.get("/api/me").expect(401); // the cookie is gone
    const row = await prisma.user.findUniqueOrThrow({ where: { id: myId } });
    expect(row).toMatchObject({ displayName: null, studentType: null, goal: null, realName: "", homeCountry: "" });
    expect(await prisma.userLanguage.count({ where: { userId: myId } })).toBe(0);
    expect(await prisma.userInterest.count({ where: { userId: myId } })).toBe(0);
    expect(await prisma.message.count({ where: { senderId: myId } })).toBe(0);
    expect(await prisma.matchRequest.count({ where: { userId: myId, status: "waiting" } })).toBe(0);
    expect(await prisma.groupMember.count({ where: { userId: myId, leftAt: null } })).toBe(0);

    // the others keep their group, without the student who left
    const group = (await agents[1]!.get(`/api/groups/${groupId}`).expect(200)).body.data;
    expect(group.members).toHaveLength(2);
  });

  it("keeps reports and blocks, so deleting is no way around them; a reported message stays for the team", async () => {
    const { agents, userIds, groupId } = await makeGroup(3);
    const [reported, other] = [agents[0]!, agents[1]!];
    const rude = (await reported.post(`/api/groups/${groupId}/messages`).send({ text: "You are all boring" }).expect(201)).body.data;
    await reported.post(`/api/groups/${groupId}/messages`).send({ text: "See you on Friday" }).expect(201);
    await other.post("/api/reports").send({ userId: userIds[0], messageId: rude.id, reason: "harassment" }).expect(201);
    await other.post("/api/blocks").send({ userId: userIds[0] }).expect(204);

    await reported.delete("/api/me").expect(204);

    expect(await prisma.report.count({ where: { reportedUserId: userIds[0]! } })).toBe(1);
    expect(await prisma.block.count({ where: { blockedId: userIds[0]! } })).toBe(1);
    const kept = await prisma.message.findMany({ where: { senderId: userIds[0]! } });
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ id: rude.id, hidden: true });

    // signing in again with the same student ID gives the same account, with an empty profile
    const again = await signIn("b12000000");
    const me = (await again.get("/api/me").expect(200)).body.data;
    expect(me).toMatchObject({ id: userIds[0], displayName: null, profileComplete: false });
  });

  it("leaves the group's meetup plan to the others, without the deleted student's vote", async () => {
    const { agents, userIds, groupId } = await makeGroup(3);
    const [proposer, member] = [agents[0]!, agents[1]!];
    const startsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const meetup = (
      await proposer.post(`/api/groups/${groupId}/meetups`).send({ title: "Night market", options: [{ startsAt, place: "Shilin night market" }] }).expect(201)
    ).body.data;
    const optionId = meetup.options[0].id as number;
    await proposer.put(`/api/meetups/${meetup.id}/votes`).send({ optionIds: [optionId] }).expect(200);
    await member.put(`/api/meetups/${meetup.id}/votes`).send({ optionIds: [optionId] }).expect(200);

    await proposer.delete("/api/me").expect(204);

    expect(await prisma.meetup.count({ where: { id: meetup.id } })).toBe(1);
    expect(await prisma.meetupVote.count({ where: { optionId } })).toBe(1);
    expect(await prisma.meetupVote.count({ where: { userId: userIds[0]! } })).toBe(0);
    await member.post(`/api/meetups/${meetup.id}/fix`).send({ optionId }).expect(200); // the plan can still be fixed
  });
});
