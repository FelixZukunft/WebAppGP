// The notice after three evenings without a group: GET /api/rooms says how long a request has waited
// and, from the third evening on, which other room has the most students waiting.
import { NOTICE_AFTER_EVENINGS, eveningsWaited } from "@buju/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { resetDatabase, roomId, signInWithProfile } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

type RoomAnswer = {
  nameEn: string;
  myRequest: null | { id: number; eveningsWaited: number; tryRoom: null | { nameEn: string; nameZh: string; type: string; waiting: number } };
};

/** The last moment the matching ran: 20:00 in Taipei is 12:00 UTC, all year. */
function lastMatching(now = new Date()): Date {
  const run = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12, 0, 0));
  if (run > now) run.setUTCDate(run.getUTCDate() - 1);
  return run;
}

/** Makes a waiting request look as if it had been made one minute before the matching `evenings` runs ago. */
async function waitedFor(requestId: number, evenings: number): Promise<void> {
  const createdAt = new Date(lastMatching().getTime() - (evenings - 1) * 24 * 60 * 60 * 1000 - 60 * 1000);
  await prisma.matchRequest.update({ where: { id: requestId }, data: { createdAt } });
}

async function join(agent: Awaited<ReturnType<typeof signInWithProfile>>, room: string): Promise<number> {
  return (await agent.post(`/api/rooms/${await roomId(room)}/requests`).send({}).expect(201)).body.data.id;
}

describe("counting evenings", () => {
  const taipei = (day: number, time: string) => new Date(`2026-12-${String(day).padStart(2, "0")}T${time}:00+08:00`);

  it("counts the matching times a request has waited through", () => {
    expect(eveningsWaited(taipei(1, "19:00"), taipei(1, "19:59"))).toBe(0);
    expect(eveningsWaited(taipei(1, "19:00"), taipei(1, "20:00"))).toBe(1);
    expect(eveningsWaited(taipei(1, "19:00"), taipei(3, "20:05"))).toBe(3);
    expect(eveningsWaited(taipei(1, "20:30"), taipei(2, "19:00"))).toBe(0); // joined after that day's matching
    expect(eveningsWaited(taipei(1, "20:30"), taipei(4, "08:00"))).toBe(2);
  });

  it("gives the notice after three evenings", () => {
    expect(NOTICE_AFTER_EVENINGS).toBe(3);
  });
});

describe("notice after three evenings without a group", () => {
  it("a new request has waited no evening and gets no suggestion", async () => {
    const me = await signInWithProfile("b10000001");
    const created = (await me.post(`/api/rooms/${await roomId("Café")}/requests`).send({}).expect(201)).body.data;
    expect(created).toMatchObject({ eveningsWaited: 0, tryRoom: null });
  });

  it("after two evenings it says so, still without a suggestion", async () => {
    const me = await signInWithProfile("b10000001");
    await waitedFor(await join(me, "Café"), 2);
    const other = await signInWithProfile("t10000002", { studentType: "international" });
    await join(other, "Night market");

    const rooms = (await me.get("/api/rooms").expect(200)).body.data as RoomAnswer[];
    expect(rooms.find((room) => room.nameEn === "Café")!.myRequest).toMatchObject({ eveningsWaited: 2, tryRoom: null });
  });

  it("after three evenings it names the other room with the most students waiting", async () => {
    const me = await signInWithProfile("b10000001");
    await waitedFor(await join(me, "Café"), 3);
    for (const id of ["t10000002", "t10000003"]) await join(await signInWithProfile(id, { studentType: "international" }), "Night market");
    await join(await signInWithProfile("t10000004", { studentType: "international" }), "Beach");

    const rooms = (await me.get("/api/rooms").expect(200)).body.data as RoomAnswer[];
    const cafe = rooms.find((room) => room.nameEn === "Café")!.myRequest!;
    expect(cafe.eveningsWaited).toBe(3);
    expect(cafe.tryRoom).toMatchObject({ nameEn: "Night market", nameZh: "夜市", type: "interest", waiting: 2 });
  });

  it("does not suggest a room the student already waits in, a room that is switched off, or an empty one", async () => {
    const me = await signInWithProfile("b10000001");
    await waitedFor(await join(me, "Café"), 4);
    await join(me, "Night market"); // already in the busiest room
    for (const id of ["t10000002", "t10000003"]) await join(await signInWithProfile(id, { studentType: "international" }), "Night market");
    await join(await signInWithProfile("t10000004", { studentType: "international" }), "Beach");
    await prisma.room.update({ where: { nameEn: "Beach" }, data: { active: false } });

    const rooms = (await me.get("/api/rooms").expect(200)).body.data as RoomAnswer[];
    expect(rooms.find((room) => room.nameEn === "Café")!.myRequest).toMatchObject({ eveningsWaited: 4, tryRoom: null });
    expect(rooms.find((room) => room.nameEn === "Night market")!.myRequest).toMatchObject({ eveningsWaited: 0, tryRoom: null });
  });
});
