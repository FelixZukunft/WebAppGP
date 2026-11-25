// Group chat and word filter: the API against the test database, and the live delivery over Socket.IO.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { filterText, type ChatMessage } from "@buju/shared";
import { io as connect } from "socket.io-client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { startRealtime } from "../src/realtime";
import { app, makeGroup, profile, resetDatabase, sessionCookie, signIn } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("word filter", () => {
  it("hides sensitive words in English and Chinese and leaves the rest", () => {
    expect(filterText("this is SHIT, really")).toEqual({ text: "this is ＊＊＊＊, really", filtered: true });
    expect(filterText("fuuuck off").text).toBe("＊＊＊＊＊＊ off");
    expect(filterText("sh1t happens").text).toBe("＊＊＊＊ happens");
    expect(filterText("你這個白癡").text).toBe("你這個＊＊");
    expect(filterText("幹你娘咧").text).toBe("＊＊＊咧");
  });

  it("does not touch harmless words that look similar", () => {
    for (const text of ["I assume we meet at class", "Scunthorpe", "你在幹嘛？", "我媽的生日", "shiitake", "cockpit", "三小時"]) {
      expect(filterText(text)).toEqual({ text, filtered: false });
    }
  });

  it("refuses a display name with a sensitive word", async () => {
    const agent = await signIn("b12345678");
    const res = await agent.put("/api/me/profile").send(await profile({ displayName: "bitch" })).expect(400);
    expect(res.body.error.fields.displayName).toBe("Choose another display name");
  });
});

describe("group chat", () => {
  it("lets members send and read messages, newest last", async () => {
    const { agents, groupId } = await makeGroup(3);
    await agents[0]!.post(`/api/groups/${groupId}/messages`).send({ text: "  Hi all!  " }).expect(201);
    await agents[1]!.post(`/api/groups/${groupId}/messages`).send({ text: "你好" }).expect(201);

    const page = (await agents[2]!.get(`/api/groups/${groupId}/messages`).expect(200)).body.data;
    expect(page.hasOlder).toBe(false);
    expect(page.messages.map((m: ChatMessage) => [m.sender.displayName, m.text, m.isMine])).toEqual([
      ["Student 0", "Hi all!", false],
      ["Student 1", "你好", false],
    ]);
    const own = (await agents[0]!.get(`/api/groups/${groupId}/messages`)).body.data.messages[0];
    expect(own.isMine).toBe(true);
    expect(JSON.stringify(page)).not.toContain("@ntu.edu.tw");
  });

  it("saves only the filtered text and marks it", async () => {
    const { agents, groupId } = await makeGroup(3);
    const sent = (await agents[0]!.post(`/api/groups/${groupId}/messages`).send({ text: "you idiot, 白癡" }).expect(201)).body.data;
    expect(sent).toMatchObject({ text: "you idiot, ＊＊", filtered: true });
    expect((await prisma.message.findFirstOrThrow()).text).toBe("you idiot, ＊＊");
  });

  it("refuses a message that is only sensitive words, an empty one and a too long one", async () => {
    const { agents, groupId } = await makeGroup(3);
    const url = `/api/groups/${groupId}/messages`;
    expect((await agents[0]!.post(url).send({ text: "fuck" }).expect(400)).body.error.fields.text).toMatch(/not allowed/);
    await agents[0]!.post(url).send({ text: "   " }).expect(400);
    await agents[0]!.post(url).send({ text: "a".repeat(1001) }).expect(400);
    expect(await prisma.message.count()).toBe(0);
  });

  it("keeps non-members and students who left out", async () => {
    const { agents, userIds, groupId } = await makeGroup(3);
    const outsider = await signIn("b19999999");
    expect((await outsider.get(`/api/groups/${groupId}/messages`).expect(403)).body.error.code).toBe("not_a_member");
    await outsider.post(`/api/groups/${groupId}/messages`).send({ text: "hi" }).expect(403);

    await prisma.groupMember.update({ where: { groupId_userId: { groupId, userId: userIds[2]! } }, data: { leftAt: new Date() } });
    await agents[2]!.get(`/api/groups/${groupId}/messages`).expect(403);
    await agents[0]!.get(`/api/groups/999999/messages`).expect(404);
  });

  it("loads older messages page by page and leaves out hidden ones", async () => {
    const { agents, userIds, groupId } = await makeGroup(3);
    await prisma.message.createMany({
      data: Array.from({ length: 60 }, (_, i) => ({ groupId, senderId: userIds[0]!, text: `m${i}`, hidden: i === 5 })),
    });
    const first = (await agents[1]!.get(`/api/groups/${groupId}/messages`)).body.data;
    expect(first.messages).toHaveLength(50);
    expect(first.messages.at(-1).text).toBe("m59");
    expect(first.hasOlder).toBe(true);

    const older = (await agents[1]!.get(`/api/groups/${groupId}/messages?before=${first.messages[0].id}`)).body.data;
    expect(older.messages.map((m: ChatMessage) => m.text)).toEqual(["m0", "m1", "m2", "m3", "m4", "m6", "m7", "m8", "m9"]);
    expect(older.hasOlder).toBe(false);
  });

  it("delivers a new message live to members who watch the group, and refuses outsiders", async () => {
    const { agents, groupId } = await makeGroup(3);
    await signIn("b19999999");
    const server = createServer(app);
    const io = startRealtime(server);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const url = `http://localhost:${(server.address() as AddressInfo).port}`;

    const member = connect(url, { extraHeaders: { cookie: await sessionCookie("b12000001") }, transports: ["websocket"] });
    const stranger = connect(url, { extraHeaders: { cookie: await sessionCookie("b19999999") }, transports: ["websocket"] });
    const nobody = connect(url, { transports: ["websocket"] });
    const refused = new Promise<string>((resolve) => nobody.on("connect_error", (e) => resolve(e.message)));

    try {
      expect(await member.timeout(2000).emitWithAck("watch", groupId)).toBe(true);
      expect(await stranger.timeout(2000).emitWithAck("watch", groupId)).toBe(false);
      expect(await refused).toBe("not_signed_in");

      let strangerGotIt = false;
      stranger.on("message", () => (strangerGotIt = true));
      const arrived = new Promise<unknown>((resolve) => member.on("message", resolve));
      await agents[0]!.post(`/api/groups/${groupId}/messages`).send({ text: "see you at 7" }).expect(201);
      expect(await arrived).toMatchObject({ groupId, text: "see you at 7", sender: { displayName: "Student 0" } });
      expect(strangerGotIt).toBe(false);
    } finally {
      member.close();
      stranger.close();
      nobody.close();
      await io.close();
    }
  });
});
