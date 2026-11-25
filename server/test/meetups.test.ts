// Meetup plan: propose, vote, fix, "I'm in", after the date, plan the next one.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { makeGroup, resetDatabase, signIn } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const inDays = (days: number, hour = 19) => {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

function propose(agent: Awaited<ReturnType<typeof makeGroup>>["agents"][number], groupId: number) {
  return agent
    .post(`/api/groups/${groupId}/meetups`)
    .send({
      title: "Night market on the weekend",
      options: [
        { startsAt: inDays(3), place: "Shilin night market, MRT exit 1" },
        { startsAt: inDays(4), place: "Raohe night market" },
      ],
    });
}

describe("meetup plan", () => {
  it("goes from voting to fixed to 'I'm in' to the questions after the date", async () => {
    const { agents, groupId } = await makeGroup(3);
    const created = (await propose(agents[0]!, groupId).expect(201)).body.data;
    expect(created).toMatchObject({ phase: "voting", isMine: true, chosen: null, title: "Night market on the weekend" });
    const [shilin, raohe] = created.options;

    // everyone votes; several options per member are fine
    await agents[0]!.put(`/api/meetups/${created.id}/votes`).send({ optionIds: [shilin.id] }).expect(200);
    await agents[1]!.put(`/api/meetups/${created.id}/votes`).send({ optionIds: [shilin.id, raohe.id] }).expect(200);
    const afterVotes = (await agents[2]!.put(`/api/meetups/${created.id}/votes`).send({ optionIds: [raohe.id] }).expect(200)).body.data;
    expect(afterVotes.options.map((o: { voters: string[] }) => o.voters.length)).toEqual([2, 2]);
    expect(afterVotes.options[1].votedByMe).toBe(true);
    expect(afterVotes.isMine).toBe(false);

    // only the proposer fixes
    await agents[1]!.post(`/api/meetups/${created.id}/fix`).send({ optionId: shilin.id }).expect(403);
    const fixed = (await agents[0]!.post(`/api/meetups/${created.id}/fix`).send({ optionId: shilin.id }).expect(200)).body.data;
    expect(fixed).toMatchObject({ phase: "upcoming", chosen: { place: "Shilin night market, MRT exit 1" } });
    await agents[1]!.put(`/api/meetups/${created.id}/votes`).send({ optionIds: [raohe.id] }).expect(409);

    // "I'm in" before the date; the after-questions are not open yet
    await agents[0]!.put(`/api/meetups/${created.id}/response`).send({ going: true }).expect(200);
    await agents[1]!.put(`/api/meetups/${created.id}/response`).send({ going: false }).expect(200);
    await agents[0]!.put(`/api/meetups/${created.id}/response`).send({ met: true }).expect(409);

    // no second plan while this one is ahead
    await propose(agents[2]!, groupId).expect(409);

    // the date passes
    await prisma.meetupOption.update({ where: { id: shilin.id }, data: { startsAt: new Date(Date.now() - 3_600_000) } });
    await agents[0]!.put(`/api/meetups/${created.id}/response`).send({ going: false }).expect(409);
    await agents[0]!.put(`/api/meetups/${created.id}/response`).send({ met: true, wouldComeAgain: true }).expect(200);
    const list = (await agents[2]!.get(`/api/groups/${groupId}/meetups`).expect(200)).body.data;
    expect(list.canPlanNew).toBe(true);
    expect(list.meetups[0].phase).toBe("past");
    // others see who came, but not the answers after the date
    expect(list.meetups[0].responses).toEqual([
      expect.objectContaining({ displayName: "Student 0", going: true, met: null, wouldComeAgain: null }),
      expect.objectContaining({ displayName: "Student 1", going: false, met: null }),
      expect.objectContaining({ displayName: "Student 2", going: null }),
    ]);
    const own = (await agents[0]!.get(`/api/groups/${groupId}/meetups`)).body.data.meetups[0];
    expect(own.myResponse).toEqual({ going: true, met: true, wouldComeAgain: true });

    // meeting again: a new plan
    await propose(agents[2]!, groupId).expect(201);
  });

  it("refuses times in the past or too far ahead, empty places and outsiders", async () => {
    const { agents, groupId } = await makeGroup(3);
    const url = `/api/groups/${groupId}/meetups`;
    await agents[0]!.post(url).send({ title: "Coffee", options: [{ startsAt: inDays(-1), place: "Café" }] }).expect(400);
    await agents[0]!.post(url).send({ title: "Coffee", options: [{ startsAt: inDays(90), place: "Café" }] }).expect(400);
    await agents[0]!.post(url).send({ title: "Coffee", options: [{ startsAt: inDays(2), place: "" }] }).expect(400);
    await agents[0]!.post(url).send({ title: "Coffee", options: [] }).expect(400);
    const five = Array.from({ length: 5 }, (_, i) => ({ startsAt: inDays(i + 1), place: "Café" }));
    await agents[0]!.post(url).send({ title: "Coffee", options: five }).expect(400);

    const stranger = await signIn("b19999999");
    await stranger.post(url).send({ title: "Coffee", options: [{ startsAt: inDays(2), place: "Café" }] }).expect(403);
    const created = (await propose(agents[0]!, groupId)).body.data;
    await stranger.get(`/api/groups/${groupId}/meetups`).expect(403);
    await stranger.put(`/api/meetups/${created.id}/votes`).send({ optionIds: [] }).expect(403);
  });

  it("the proposer can cancel, and then a new plan can start", async () => {
    const { agents, groupId } = await makeGroup(3);
    const created = (await propose(agents[0]!, groupId)).body.data;
    await agents[1]!.post(`/api/meetups/${created.id}/cancel`).expect(403);
    expect((await agents[0]!.post(`/api/meetups/${created.id}/cancel`).expect(200)).body.data.phase).toBe("cancelled");
    await propose(agents[1]!, groupId).expect(201);
  });

  it("when the proposer has left the group, any member can fix the plan", async () => {
    const { agents, groupId } = await makeGroup(3);
    const created = (await propose(agents[0]!, groupId)).body.data;
    await agents[0]!.post(`/api/groups/${groupId}/leave`).expect(204);
    await agents[1]!.post(`/api/meetups/${created.id}/fix`).send({ optionId: created.options[1].id }).expect(200);
  });
});
