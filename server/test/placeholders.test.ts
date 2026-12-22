// Placeholder internationals for the pilot (npm run placeholders): accounts the team adds so that local students
// can be matched while too few international students take part. The locals are told before they join.
import { isPlaceholderEmail, isPlaceholderId, studentIdSchema } from "@buju/shared";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import type { GroupReadyInfo, Mailer } from "../src/mail";
import { groupReadyNotifier } from "../src/matching/notify";
import { notificationsSettled, runMatching } from "../src/matching/run";
import { formGroups, type Candidate } from "../src/matching/rules";
import { drawProfile, seededRandom } from "../src/matching/simulate";
import { pilotNumbers } from "../src/pilot/numbers";
import {
  leavePlaceholders,
  placeholderProfile,
  placeholdersNeeded,
  stopPlaceholders,
  topUpPlaceholders,
} from "../src/pilot/placeholders";
import { app, resetDatabase, roomId, sentCodes, signInWithProfile } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const placeholderUsers = { email: { startsWith: "z99ph" } };

/** `count` local students (IDs b2000000N from `first`) wait in the room. */
async function localsWait(room: string, count: number, first = 1) {
  const id = await roomId(room);
  for (let i = first; i < first + count; i++) {
    const agent = await signInWithProfile(`b2${String(i).padStart(7, "0")}`, { displayName: `Local ${i}` });
    await agent.post(`/api/rooms/${id}/requests`).send({}).expect(201);
  }
}

/** A mailer that keeps the group mails it was asked to send. */
function recordingMailer() {
  const sent: ({ email: string } & GroupReadyInfo)[] = [];
  const mailer: Mailer = {
    async sendLoginCode() {},
    async sendGroupReady(email, group) {
      sent.push({ email, ...group });
    },
  };
  return { mailer, sent };
}

describe("how many placeholders a room needs", () => {
  it("is half the locals waiting, rounded up, minus the internationals already there; a single local needs two", () => {
    expect(placeholdersNeeded(0, 0)).toBe(0);
    expect(placeholdersNeeded(1, 0)).toBe(2);
    expect(placeholdersNeeded(1, 1)).toBe(1);
    expect(placeholdersNeeded(2, 0)).toBe(1);
    expect(placeholdersNeeded(3, 0)).toBe(2);
    expect(placeholdersNeeded(4, 0)).toBe(2);
    expect(placeholdersNeeded(5, 0)).toBe(3);
    expect(placeholdersNeeded(30, 0)).toBe(15);
    expect(placeholdersNeeded(30, 10)).toBe(5);
    expect(placeholdersNeeded(4, 2)).toBe(0);
    expect(placeholdersNeeded(4, 9)).toBe(0);
  });

  it("is enough for the matching to give every local student waiting a group", () => {
    const random = seededRandom(7);
    let nextId = 1;
    const student = (local: boolean): Candidate => {
      const id = nextId++;
      return {
        requestId: id,
        userId: id,
        studentType: local ? "local" : "international",
        friendUserId: null,
        ...drawProfile(local, random),
        waitingSince: new Date(Date.UTC(2026, 11, 10, 10, 0, id)),
        avoidUserIds: [],
      };
    };
    for (let locals = 1; locals <= 40; locals++) {
      for (let internationals = 0; internationals <= 3; internationals++) {
        const room = [
          ...Array.from({ length: locals }, () => student(true)),
          ...Array.from({ length: internationals + placeholdersNeeded(locals, internationals) }, () => student(false)),
        ];
        const localsLeft = formGroups(room).stillWaiting.filter((c) => c.studentType === "local");
        expect(localsLeft, `${locals} locals, ${internationals} internationals`).toEqual([]);
      }
    }
  });
});

describe("a placeholder", () => {
  it("is an international student with a full profile, '(test)' in its name and an ID no NTU student has", () => {
    for (let n = 1; n <= 30; n++) {
      const p = placeholderProfile(n);
      expect(isPlaceholderId(p.studentId)).toBe(true);
      expect(studentIdSchema.safeParse(p.studentId).success).toBe(true);
      expect(p.displayName).toMatch(/^\S+ \(test\)$/);
      expect(p.homeCountry).not.toBe("");
      expect(p.languages.some((l) => l.kind === "native")).toBe(true);
      expect(p.interests.length).toBeGreaterThanOrEqual(2);
      expect(p.goal).toBeTruthy();
    }
    expect(placeholderProfile(3)).toEqual(placeholderProfile(3)); // the same number always gives the same profile
    expect(isPlaceholderId("b12345678")).toBe(false);
    expect(isPlaceholderEmail("z99ph0001@ntu.edu.tw")).toBe(true);
    expect(isPlaceholderEmail("b12345678@ntu.edu.tw")).toBe(false);
  });

  it("cannot sign in, and no code is mailed to it", async () => {
    await request(app).post("/api/login-codes").send({ studentId: "z99ph0001" }).expect(403);
    expect(sentCodes.size).toBe(0);
  });
});

describe("topping up the rooms", () => {
  it("changes nothing in a dry run, then adds just enough placeholders to the rooms where locals wait", async () => {
    await localsWait("Night market", 4);
    await localsWait("Café", 1, 5);
    await localsWait("Beach", 1, 6);
    const international = await signInWithProfile("t20000001", { studentType: "international" });
    await international.post(`/api/rooms/${await roomId("Beach")}/requests`).send({}).expect(201);

    const plan = await topUpPlaceholders({ write: false });
    const row = (rows: typeof plan, room: string) => rows.find((r) => r.room === room);
    expect(row(plan, "Night market")).toEqual({ room: "Night market", locals: 4, internationals: 0, placeholders: 0, adding: 2 });
    expect(row(plan, "Café")).toMatchObject({ locals: 1, adding: 2 });
    expect(row(plan, "Beach")).toMatchObject({ locals: 1, internationals: 1, adding: 1 });
    expect(row(plan, "Campus")).toBeUndefined(); // nobody waits there
    expect(await prisma.user.count({ where: placeholderUsers })).toBe(0);

    await topUpPlaceholders({ write: true });
    const waiting = async (room: string) =>
      prisma.matchRequest.count({ where: { status: "waiting", roomId: await roomId(room), user: placeholderUsers } });
    expect([await waiting("Night market"), await waiting("Café"), await waiting("Beach")]).toEqual([2, 2, 1]);
    expect(await prisma.user.count({ where: placeholderUsers })).toBe(5);

    const again = await topUpPlaceholders({ write: true });
    expect(again.every((r) => r.adding === 0)).toBe(true);
    expect(await prisma.user.count({ where: placeholderUsers })).toBe(5);
  });

  it("lets the evening matching give every local a group, and the group mail goes to the real students only", async () => {
    await localsWait("Night market", 4);
    await localsWait("Café", 1, 5);
    await topUpPlaceholders({ write: true });

    const { mailer, sent } = recordingMailer();
    await runMatching(groupReadyNotifier(mailer, "https://bujiu.example"));
    await notificationsSettled();

    const localsInGroups = await prisma.groupMember.count({ where: { user: { studentType: "local" } } });
    expect(localsInGroups).toBe(5);
    expect(sent.map((m) => m.email).sort()).toEqual(
      ["b20000001", "b20000002", "b20000003", "b20000004", "b20000005"].map((id) => `${id}@ntu.edu.tw`),
    );
    expect(sent.find((m) => m.email === "b20000005@ntu.edu.tw")?.size).toBe(3); // the mail still counts the whole group
  });

  it("uses the same placeholders again on a later evening before it makes new ones, and stops them on request", async () => {
    await localsWait("Night market", 4);
    await topUpPlaceholders({ write: true });
    await runMatching();
    expect(await prisma.matchRequest.count({ where: { status: "waiting", user: placeholderUsers } })).toBe(0);

    await localsWait("Café", 2, 5);
    await topUpPlaceholders({ write: true });
    expect(await prisma.user.count({ where: placeholderUsers })).toBe(2);
    expect(await prisma.matchRequest.count({ where: { status: "waiting", user: placeholderUsers } })).toBe(1);

    expect(await stopPlaceholders()).toBe(1);
    expect(await prisma.matchRequest.count({ where: { status: "waiting", user: placeholderUsers } })).toBe(0);
  });

  it("takes them out of every group they are in on request, and the real students and their chat stay", async () => {
    const id = await roomId("Night market");
    const viewer = await signInWithProfile("b20000001", { displayName: "Local 1" });
    await viewer.post(`/api/rooms/${id}/requests`).send({}).expect(201);
    await localsWait("Night market", 3, 2);
    await topUpPlaceholders({ write: true });
    await runMatching();
    const names = async () =>
      (await viewer.get("/api/groups").expect(200)).body.data.flatMap((g: { members: { displayName: string }[] }) =>
        g.members.map((m) => m.displayName),
      );
    expect((await names()).some((n: string) => n.includes("(test)"))).toBe(true);
    const groupsBefore = (await viewer.get("/api/groups").expect(200)).body.data.length;

    expect(await leavePlaceholders()).toBe(await prisma.user.count({ where: placeholderUsers }));
    expect((await names()).some((n: string) => n.includes("(test)"))).toBe(false);
    expect((await viewer.get("/api/groups").expect(200)).body.data.length).toBe(groupsBefore);
    expect(await prisma.groupMember.count({ where: { user: { studentType: "local" }, leftAt: null } })).toBe(4);
    expect(await leavePlaceholders()).toBe(0); // a second run changes nothing
  });
});

describe("the evening matching with PILOT_PLACEHOLDERS=on", () => {
  it("first tops up the rooms, so local students waiting without internationals get a group", async () => {
    await localsWait("Night market", 4);
    await localsWait("Café", 1, 5);

    const summary = await runMatching(undefined, { placeholders: true });

    expect(await prisma.groupMember.count({ where: { user: { studentType: "local" } } })).toBe(5);
    expect(await prisma.user.count({ where: placeholderUsers })).toBe(4);
    expect(summary.find((r) => r.room === "Night market")).toMatchObject({ waitingBefore: 6, groupsFormed: 1, stillWaiting: 0 });
  });

  it("adds no placeholder when the setting is off, which is the default", async () => {
    await localsWait("Night market", 4);

    await runMatching();

    expect(await prisma.user.count({ where: placeholderUsers })).toBe(0);
    expect(await prisma.groupMember.count()).toBe(0);
  });
});

describe("the pilot numbers", () => {
  it("leave the placeholders out and say how many groups had one", async () => {
    await localsWait("Night market", 4);
    await topUpPlaceholders({ write: true });
    await runMatching();

    expect(await pilotNumbers()).toMatchObject({
      students: 4,
      local: 4,
      international: 0,
      groupsFormed: 1,
      studentsInGroups: 4,
      placeholders: 2,
      groupsWithPlaceholders: 1,
    });
  });
});
