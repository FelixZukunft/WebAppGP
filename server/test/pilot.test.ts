// The pilot numbers (npm run pilot): counted from the same tables the app writes.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { pilotNumbers } from "../src/pilot/numbers";
import { makeGroup, resetDatabase, roomId, signIn, signInWithProfile } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("pilot numbers", () => {
  it("are all zero in an empty database", async () => {
    const numbers = await pilotNumbers();
    expect(Object.values(numbers).every((value) => value === 0)).toBe(true);
  });

  it("count students, groups, meetup plans, answers, reports and blocks", async () => {
    const { agents, userIds, groupId } = await makeGroup(3); // three local students in one group
    const [a, b, c] = [agents[0]!, agents[1]!, agents[2]!];
    await a.post(`/api/groups/${groupId}/messages`).send({ text: "Hello" }).expect(201);

    const startsAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
    const meetup = (await a.post(`/api/groups/${groupId}/meetups`).send({ title: "Night market", options: [{ startsAt, place: "Shilin night market" }] }).expect(201)).body.data;
    await a.post(`/api/meetups/${meetup.id}/fix`).send({ optionId: meetup.options[0].id }).expect(200);
    await a.put(`/api/meetups/${meetup.id}/response`).send({ going: true }).expect(200);
    await b.put(`/api/meetups/${meetup.id}/response`).send({ going: true }).expect(200);
    await c.put(`/api/meetups/${meetup.id}/response`).send({ going: false }).expect(200);
    // after the date: two answered "did we meet?", one of them "would come again"
    await prisma.meetupOption.updateMany({ where: { meetupId: meetup.id }, data: { startsAt: new Date(Date.now() - 60 * 60 * 1000) } });
    await a.put(`/api/meetups/${meetup.id}/response`).send({ met: true, wouldComeAgain: true }).expect(200);
    await b.put(`/api/meetups/${meetup.id}/response`).send({ met: true }).expect(200);

    await b.post("/api/reports").send({ userId: userIds[2], reason: "spam" }).expect(201);
    await b.post("/api/blocks").send({ userId: userIds[2] }).expect(204);

    // one international student waits, one account has no profile yet, and a test account and the team do not count
    const waiting = await signInWithProfile("t10000009", { studentType: "international" });
    await waiting.post(`/api/rooms/${await roomId("Café")}/requests`).send({}).expect(201);
    await signIn("b10000008");
    await signInWithProfile("a00000001", { displayName: "Team" });
    await prisma.user.create({ data: { email: "z00000001@ntu.edu.tw", displayName: "Ming (test)", studentType: "local" } });

    expect(await pilotNumbers()).toEqual({
      students: 4,
      local: 3,
      international: 1,
      waitingNow: 1,
      groupsFormed: 1,
      studentsInGroups: 3,
      groupsThatChatted: 1,
      meetupsProposed: 1,
      meetupsFixed: 1,
      saidImIn: 2,
      answeredDidWeMeet: 2,
      met: 2,
      answeredComeAgain: 1,
      wouldComeAgain: 1,
      reports: 1,
      blocks: 1,
      suspended: 0,
      placeholders: 0,
      groupsWithPlaceholders: 0,
    });
  });
});
