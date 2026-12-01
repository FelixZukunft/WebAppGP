// Invitations: a student who is named as a friend sees it in BUJU and joins with one tap, or says no.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { io as connect } from "socket.io-client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { startRealtime } from "../src/realtime";
import { app, resetDatabase, roomId, sessionCookie, signIn, signInWithProfile } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

type Agent = Awaited<ReturnType<typeof signIn>>;
const MEI = "b12345678";
const LIN = "b12345679";
const TOM = "t14000001";

const userId = async (studentId: string) => (await prisma.user.findUniqueOrThrow({ where: { email: `${studentId}@ntu.edu.tw` } })).id;
const invitations = async (agent: Agent) => (await agent.get("/api/invitations").expect(200)).body.data;
const requestIn = async (agent: Agent, room: number) =>
  (await agent.get("/api/rooms").expect(200)).body.data.find((r: { id: number }) => r.id === room).myRequest;

/** Mei (local) and Lin (local) have complete profiles; Mei joins the night market and names Lin. */
async function meiInvitesLin() {
  const mei = await signInWithProfile(MEI);
  const lin = await signInWithProfile(LIN, { displayName: "Lin" });
  const nightMarket = await roomId("Night market");
  const request = (await mei.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: LIN }).expect(201)).body.data;
  return { mei, lin, nightMarket, invitationId: request.id as number };
}

describe("seeing an invitation", () => {
  it("shows the named friend who invites them and to which room, and shows nobody else anything", async () => {
    const { mei, lin, nightMarket, invitationId } = await meiInvitesLin();
    const tom = await signInWithProfile(TOM, { displayName: "Tom", studentType: "international" });

    expect(await invitations(lin)).toEqual([
      {
        id: invitationId,
        from: { userId: await userId(MEI), displayName: "Mei", studentId: MEI },
        room: { id: nightMarket, type: "interest", nameEn: "Night market", nameZh: "夜市" },
      },
    ]);
    expect(await invitations(mei)).toEqual([]);
    expect(await invitations(tom)).toEqual([]);
    // the one who invited is not confirmed and not turned down yet
    expect(await requestIn(mei, nightMarket)).toMatchObject({ friendStudentId: LIN, friendConfirmed: false, friendDeclined: false });
  });

  it("asks nobody who already answered by naming the friend back, or who waits there with another friend", async () => {
    const { lin, nightMarket } = await meiInvitesLin();
    const tom = await signInWithProfile(TOM, { displayName: "Tom", studentType: "international" });
    const beach = await roomId("Beach");

    // Tom names Lin for the beach as well: two invitations, the older one first
    await tom.post(`/api/rooms/${beach}/requests`).send({ friendStudentId: LIN }).expect(201);
    expect((await invitations(lin)).map((i: { room: { nameEn: string } }) => i.room.nameEn)).toEqual(["Night market", "Beach"]);

    // Lin joins the night market with Tom's ID: Mei's invitation for that room is not offered any more
    await lin.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: TOM }).expect(201);
    expect((await invitations(lin)).map((i: { room: { nameEn: string } }) => i.room.nameEn)).toEqual(["Beach"]);

    // Lin types Tom's ID for the beach, the way it worked before invitations: the two are together, nothing left to answer
    await lin.post(`/api/rooms/${beach}/requests`).send({ friendStudentId: TOM }).expect(201);
    expect(await invitations(lin)).toEqual([]);
    expect((await requestIn(tom, beach)).friendConfirmed).toBe(true);
  });

  it("closes when the one who invited steps out or the room is switched off", async () => {
    const { mei, lin, nightMarket, invitationId } = await meiInvitesLin();
    await prisma.room.update({ where: { id: nightMarket }, data: { active: false } });
    expect(await invitations(lin)).toEqual([]);
    await prisma.room.update({ where: { id: nightMarket }, data: { active: true } });
    expect(await invitations(lin)).toHaveLength(1);

    await mei.delete(`/api/requests/${invitationId}`).expect(204);
    expect(await invitations(lin)).toEqual([]);
    const late = await lin.post(`/api/invitations/${invitationId}/accept`).expect(404);
    expect(late.body.error.message).toBe("This invitation is no longer open");
  });
});

describe("accepting an invitation", () => {
  it("puts the friend into the same room's matching, and from then on the two count as together", async () => {
    const { mei, lin, nightMarket, invitationId } = await meiInvitesLin();

    const joined = await lin.post(`/api/invitations/${invitationId}/accept`).expect(201);
    expect(joined.body.data).toMatchObject({ status: "waiting", friendStudentId: MEI, friendConfirmed: true, friendDeclined: false });
    expect(await requestIn(lin, nightMarket)).toMatchObject({ friendStudentId: MEI, friendConfirmed: true });
    expect(await requestIn(mei, nightMarket)).toMatchObject({ friendStudentId: LIN, friendConfirmed: true, friendDeclined: false });
    expect(await invitations(lin)).toEqual([]);
    // a second tap does not make a second request
    await lin.post(`/api/invitations/${invitationId}/accept`).expect(404);
    expect(await prisma.matchRequest.count({ where: { userId: await userId(LIN), status: "waiting" } })).toBe(1);
  });

  it("names the friend on the request of a student who already waits in that room alone", async () => {
    const mei = await signInWithProfile(MEI);
    const lin = await signInWithProfile(LIN, { displayName: "Lin" });
    const nightMarket = await roomId("Night market");
    const alone = (await lin.post(`/api/rooms/${nightMarket}/requests`).send({}).expect(201)).body.data;
    const invitationId = (await mei.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: LIN }).expect(201)).body.data.id;

    expect(await invitations(lin)).toHaveLength(1);
    const joined = await lin.post(`/api/invitations/${invitationId}/accept`).expect(200);
    expect(joined.body.data).toMatchObject({ id: alone.id, friendStudentId: MEI, friendConfirmed: true });
    expect(await prisma.matchRequest.count({ where: { userId: await userId(LIN) } })).toBe(1);
    expect((await requestIn(mei, nightMarket)).friendConfirmed).toBe(true);
  });

  it("is only for the invited student, and needs a finished profile like every join", async () => {
    const mei = await signInWithProfile(MEI);
    const lin = await signIn(LIN); // signed in, profile still empty
    const tom = await signInWithProfile(TOM, { displayName: "Tom", studentType: "international" });
    const nightMarket = await roomId("Night market");
    const invitationId = (await mei.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: LIN }).expect(201)).body.data.id;

    await tom.post(`/api/invitations/${invitationId}/accept`).expect(404);
    await tom.post(`/api/invitations/${invitationId}/decline`).expect(404);
    await mei.post(`/api/invitations/${invitationId}/accept`).expect(404);

    expect(await invitations(lin)).toHaveLength(1);
    const early = await lin.post(`/api/invitations/${invitationId}/accept`).expect(422);
    expect(early.body.error.code).toBe("profile_incomplete");
    expect(await prisma.matchRequest.count({ where: { userId: await userId(LIN) } })).toBe(0);
  });
});

describe("declining an invitation", () => {
  it("takes the invitation away, tells the one who invited, and leaves them in the matching alone", async () => {
    const { mei, lin, nightMarket, invitationId } = await meiInvitesLin();

    await lin.post(`/api/invitations/${invitationId}/decline`).expect(204);
    expect(await invitations(lin)).toEqual([]);
    expect(await requestIn(mei, nightMarket)).toMatchObject({ status: "waiting", friendStudentId: LIN, friendConfirmed: false, friendDeclined: true });
    expect(await requestIn(lin, nightMarket)).toBeNull();
    // a no is final for this invitation
    await lin.post(`/api/invitations/${invitationId}/accept`).expect(404);
    await lin.post(`/api/invitations/${invitationId}/decline`).expect(404);

    // Lin changes their mind and types Mei's ID for that room: that still counts, as it always did
    await lin.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: MEI }).expect(201);
    expect(await requestIn(mei, nightMarket)).toMatchObject({ friendConfirmed: true, friendDeclined: false });
  });
});

describe("invitations and blocks", () => {
  it("shows no invitation between two students where one has blocked the other", async () => {
    const mei = await signInWithProfile(MEI);
    const lin = await signInWithProfile(LIN, { displayName: "Lin" });
    const tom = await signInWithProfile(TOM, { displayName: "Tom", studentType: "international" });
    const nightMarket = await roomId("Night market");
    // Lin has blocked Mei, and Tom has blocked Lin: an invitation is hidden whichever of the two set the block
    await prisma.block.create({ data: { blockerId: await userId(LIN), blockedId: await userId(MEI) } });
    await prisma.block.create({ data: { blockerId: await userId(TOM), blockedId: await userId(LIN) } });

    const fromMei = (await mei.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: LIN }).expect(201)).body.data.id;
    const fromTom = (await tom.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: LIN }).expect(201)).body.data.id;
    expect(await invitations(lin)).toEqual([]);
    await lin.post(`/api/invitations/${fromMei}/accept`).expect(404);
    await lin.post(`/api/invitations/${fromTom}/accept`).expect(404);
  });

  it("lets a student block someone who invited them, though the two never shared a group; a stranger still cannot be blocked", async () => {
    const { mei, lin, nightMarket, invitationId } = await meiInvitesLin();
    await signInWithProfile(TOM, { displayName: "Tom", studentType: "international" });

    // Tom never invited Lin and never shared a group with Lin
    const stranger = await lin.post("/api/blocks").send({ userId: await userId(TOM) }).expect(422);
    expect(stranger.body.error.code).toBe("invalid_target");
    // the other way round does not work either: Mei cannot block Lin for having been invited by Mei
    await mei.post("/api/blocks").send({ userId: await userId(LIN) }).expect(422);

    await lin.post(`/api/invitations/${invitationId}/decline`).expect(204);
    await lin.post("/api/blocks").send({ userId: await userId(MEI) }).expect(204);
    expect((await lin.get("/api/blocks").expect(200)).body.data).toMatchObject([{ displayName: "Mei" }]);

    // Mei steps out and invites Lin again: Lin sees nothing
    await mei.delete(`/api/requests/${invitationId}`).expect(204);
    await mei.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: LIN }).expect(201);
    expect(await invitations(lin)).toEqual([]);
  });
});

describe("invitations arrive live", () => {
  it("tells the invited student the moment the invitation is made, and the one who invited the moment it is answered", async () => {
    const mei = await signInWithProfile(MEI);
    const lin = await signInWithProfile(LIN, { displayName: "Lin" });
    await signInWithProfile(TOM, { displayName: "Tom", studentType: "international" });
    const nightMarket = await roomId("Night market");
    const server = createServer(app);
    const io = startRealtime(server);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const url = `http://localhost:${(server.address() as AddressInfo).port}`;
    const open = async (studentId: string) => {
      const socket = connect(url, { extraHeaders: { cookie: await sessionCookie(studentId) }, transports: ["websocket"] });
      await new Promise<void>((resolve) => socket.on("connect", () => resolve()));
      return socket;
    };
    const meiLive = await open(MEI);
    const linLive = await open(LIN);
    const tomLive = await open(TOM);
    const told = (socket: typeof meiLive) =>
      new Promise<boolean>((resolve) => {
        socket.once("invitations", () => resolve(true));
        setTimeout(() => resolve(false), 2000);
      });

    try {
      let tomWasTold = false;
      tomLive.on("invitations", () => (tomWasTold = true));

      const linHears = told(linLive);
      const invitationId = (await mei.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: LIN }).expect(201)).body.data.id;
      expect(await linHears).toBe(true);

      const meiHears = told(meiLive);
      await lin.post(`/api/invitations/${invitationId}/decline`).expect(204);
      expect(await meiHears).toBe(true);

      // Mei steps out and invites again; stepping out of that one takes the invitation off Lin's screen as well
      await mei.delete(`/api/requests/${invitationId}`).expect(204);
      const linHearsAgain = told(linLive);
      const second = (await mei.post(`/api/rooms/${nightMarket}/requests`).send({ friendStudentId: LIN }).expect(201)).body.data.id;
      expect(await linHearsAgain).toBe(true);
      const linHearsTheEnd = told(linLive);
      await mei.delete(`/api/requests/${second}`).expect(204);
      expect(await linHearsTheEnd).toBe(true);

      expect(tomWasTold).toBe(false);
    } finally {
      meiLive.close();
      linLive.close();
      tomLive.close();
      await io.close();
    }
  });
});
