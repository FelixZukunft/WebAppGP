// The email "your group is ready": sent to every member after the matching formed a group.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../src/db";
import { groupReadyMail, webhookMailer, type GroupReadyInfo, type Mailer } from "../src/mail";
import { groupReadyNotifier } from "../src/matching/notify";
import { notificationsSettled, runMatching } from "../src/matching/run";
import { app, resetDatabase, roomId, sentGroupMails, signInWithProfile } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const SITE = "https://bujiu.example";

/** Three students wait for the night market (enough for a group); a fourth waits alone for the café. */
async function fourWaiting() {
  const night = await roomId("Night market");
  for (const [id, type] of [["b10000001", "local"], ["t10000002", "international"], ["t10000003", "international"]] as const) {
    const agent = await signInWithProfile(id, { studentType: type });
    await agent.post(`/api/rooms/${night}/requests`).send({}).expect(201);
  }
  const alone = await signInWithProfile("b10000004");
  await alone.post(`/api/rooms/${await roomId("Café")}/requests`).send({}).expect(201);
}

/** A mailer that keeps what it was asked to send, and fails for the addresses in `broken`. */
function recordingMailer(broken: string[] = []) {
  const sent: ({ email: string } & GroupReadyInfo)[] = [];
  const mailer: Mailer = {
    async sendLoginCode() {},
    async sendGroupReady(email, group) {
      if (broken.includes(email)) throw new Error("mail relay answered 200: daily mail quota used up");
      sent.push({ email, ...group });
    },
  };
  return { mailer, sent };
}

describe("group-ready email", () => {
  it("names the room in English and Chinese, says how many others are in the group, and links to the groups page", () => {
    const mail = groupReadyMail({ roomNameEn: "Night market", roomNameZh: "夜市", size: 4, link: `${SITE}/groups` });
    expect(mail.subject).toContain("BUJU");
    for (const part of ["Night market", "夜市", "3 other students", `${SITE}/groups`]) expect(mail.text).toContain(part);
    expect(mail.html).toContain(`href="${SITE}/groups"`);
    expect(mail.html).toContain("夜市");
  });

  it("goes once to every member of a new group, and to nobody who is still waiting", async () => {
    await fourWaiting();
    const { mailer, sent } = recordingMailer();

    await runMatching(groupReadyNotifier(mailer, SITE));
    await notificationsSettled();

    expect(sent.map((mail) => mail.email).sort()).toEqual(["b10000001@ntu.edu.tw", "t10000002@ntu.edu.tw", "t10000003@ntu.edu.tw"]);
    for (const mail of sent) {
      expect(mail).toMatchObject({ roomNameEn: "Night market", roomNameZh: "夜市", size: 3, link: `${SITE}/groups` });
    }
  });

  it("a mail that cannot be sent stops neither the matching nor the other mails", async () => {
    await fourWaiting();
    const { mailer, sent } = recordingMailer(["t10000002@ntu.edu.tw"]);

    const summary = await runMatching(groupReadyNotifier(mailer, SITE));
    await notificationsSettled();

    expect(summary).toContainEqual(expect.objectContaining({ room: "Night market", groupsFormed: 1, studentsMatched: 3 }));
    expect(await prisma.group.count()).toBe(1);
    expect(sent.map((mail) => mail.email).sort()).toEqual(["b10000001@ntu.edu.tw", "t10000003@ntu.edu.tw"]);
  });

  it("is sent when the outside timer starts the matching", async () => {
    await fourWaiting();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 9, 12, 0, 5))); // 20:00:05 in Taipei: the matching is due
    try {
      await request(app).post("/api/cron/matching").set("Authorization", "Bearer test-cron-secret").expect(200);
    } finally {
      vi.useRealTimers();
    }
    await notificationsSettled();
    expect(sentGroupMails.map((mail) => mail.email).sort()).toEqual(["b10000001@ntu.edu.tw", "t10000002@ntu.edu.tw", "t10000003@ntu.edu.tw"]);
  });

  it("is sent when the team starts the matching from the admin page", async () => {
    await fourWaiting();
    const admin = await signInWithProfile("a00000001", { displayName: "Team" });
    await admin.post("/api/admin/matching").send({}).expect(200);
    await notificationsSettled();
    expect(sentGroupMails).toHaveLength(3);
    expect(sentGroupMails[0]!.link).toMatch(/\/groups$/);
  });

  it("goes through the mail relay of the online version, with the secret and to the student's NTU address", async () => {
    const received: Record<string, string>[] = [];
    const relay = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        if (body) received.push(JSON.parse(body));
        res.end("ok");
      });
    });
    await new Promise<void>((resolve) => relay.listen(0, resolve));
    try {
      const mailer = webhookMailer({ url: `http://localhost:${(relay.address() as AddressInfo).port}/exec`, secret: "relay-secret" });
      await mailer.sendGroupReady("b12345678@ntu.edu.tw", { roomNameEn: "Café", roomNameZh: "咖啡廳", size: 3, link: `${SITE}/groups` });
      expect(received).toHaveLength(1);
      expect(received[0]).toMatchObject({ secret: "relay-secret", to: "b12345678@ntu.edu.tw" });
      expect(received[0]!.subject).toContain("group is ready");
      expect(received[0]!.text).toContain(`${SITE}/groups`);
    } finally {
      relay.close();
    }
  });

  it("a room name with HTML in it cannot break the email", () => {
    const mail = groupReadyMail({ roomNameEn: `<b>"Rooftop"</b>`, roomNameZh: "屋頂", size: 3, link: `${SITE}/groups` });
    expect(mail.html).not.toContain("<b>");
    expect(mail.html).toContain("&lt;b&gt;");
  });

  it("without a notifier the matching sends nothing, as before", async () => {
    await fourWaiting();
    await runMatching();
    await notificationsSettled();
    expect(sentGroupMails).toHaveLength(0);
  });
});
