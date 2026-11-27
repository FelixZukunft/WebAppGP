// For the hosting, not for students:
//   GET  /health          "is the server up and can it reach the database?" (Render checks this)
//   POST /cron/matching   runs the matching; called by cron-job.org at 20:00 with the CRON_SECRET
import { timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { prisma } from "../db";
import { env } from "../env";
import { HttpError, sendData } from "../http";
import type { GroupNotifier } from "../matching/notify";
import { runMatching } from "../matching/run";

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function systemRoutes(notifyGroups?: GroupNotifier): Router {
  const router = Router();

  router.get("/health", async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    sendData(res, { ok: true });
  });

  router.post("/cron/matching", async (req, res) => {
    const secret = env.cronSecret;
    if (!secret) throw new HttpError(404, "not_found", "This address does not exist");
    const header = req.get("authorization") ?? "";
    if (!sameSecret(header, `Bearer ${secret}`)) throw new HttpError(404, "not_found", "This address does not exist");
    const summary = await runMatching(notifyGroups);
    console.log("[matching, by cron]", JSON.stringify(summary));
    sendData(res, summary);
  });

  return router;
}
