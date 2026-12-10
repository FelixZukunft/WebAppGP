// What the online version needs: health check, the 20:00 cron address, no double matching, the mail relay.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db";
import { webhookMailer } from "../src/mail";
import { runMatching } from "../src/matching/run";
import { app, resetDatabase, roomId, signInWithProfile } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

async function threeWaiting() {
  const night = await roomId("Night market");
  for (const [id, type] of [["b10000001", "local"], ["t10000002", "international"], ["t10000003", "international"]] as const) {
    const agent = await signInWithProfile(id, { studentType: type });
    await agent.post(`/api/rooms/${night}/requests`).send({}).expect(201);
  }
}

describe("hosting", () => {
  it("answers the health check without a session", async () => {
    expect((await request(app).get("/api/health").expect(200)).body.data).toEqual({ ok: true });
  });

  it("runs the matching for cron-job.org only with the right secret", async () => {
    await threeWaiting();
    await request(app).post("/api/cron/matching").expect(404);
    await request(app).post("/api/cron/matching").set("Authorization", "Bearer wrong").expect(404);
    // the right secret is let in; whether it matches depends on the hour (evening.test.ts)
    const res = await request(app).post("/api/cron/matching").set("Authorization", "Bearer test-cron-secret").expect(200);
    expect(["not_due", "matched"]).toContain(res.body.data.status);
  });

  it("two matching runs at the same moment form each group once", async () => {
    await threeWaiting();
    const [a, b] = await Promise.all([runMatching(), runMatching()]);
    expect(a).toEqual(b);
    expect(await prisma.group.count()).toBe(1);
    expect(await prisma.groupMember.count()).toBe(3);
  });
});

describe("mail relay (Apps Script)", () => {
  it("posts the code with the secret, follows Google's redirect, and checks the answer", async () => {
    const received: Record<string, string>[] = [];
    // like Google: the POST is answered with a 302 to a second address, which gives the script's output
    const google = createServer((req, res) => {
      if (req.url?.startsWith("/exec") && req.method === "POST") {
        let body = "";
        req.on("data", (chunk) => (body += chunk));
        req.on("end", () => {
          received.push(JSON.parse(body));
          res.writeHead(302, { Location: "/echo" }).end();
        });
      } else if (req.url?.startsWith("/exec") && req.method === "GET") {
        const secret = new URL(req.url, "http://x").searchParams.get("secret");
        res.end(secret === "relay-secret" ? "ok" : "wrong secret");
      } else {
        res.end("ok");
      }
    });
    await new Promise<void>((resolve) => google.listen(0, resolve));
    const url = `http://localhost:${(google.address() as AddressInfo).port}/exec`;
    try {
      const mailer = webhookMailer({ url, secret: "relay-secret" });
      await mailer.verify!();
      await mailer.sendLoginCode("b12345678@ntu.edu.tw", "123456");
      expect(received[0]).toMatchObject({ secret: "relay-secret", to: "b12345678@ntu.edu.tw" });
      expect(received[0]!.subject).toContain("123456");
      expect(received[0]!.html).toContain("123456");

      await expect(webhookMailer({ url, secret: "nope" }).verify!()).rejects.toThrow(/wrong secret/);
    } finally {
      google.close();
    }
  });
});
