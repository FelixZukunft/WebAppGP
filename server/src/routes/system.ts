// For the hosting, not for students:
//   GET  /health          "is the server up and can it reach the database?" (Render checks this)
//   POST /cron/matching   runs tonight's matching if it is due and has not run yet; called by cron-job.org and
//                         GitHub at 20:00 with the CRON_SECRET. Calling it again is harmless (matching/evening.ts).
//                         Answers 500 while tonight's matching has failed, else 200.
import { timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { prisma } from "../db";
import { env } from "../env";
import { HttpError, sendData } from "../http";
import type { GroupNotifier } from "../matching/notify";
import { describeOutcome, matchIfDue } from "../matching/evening";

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
    const outcome = await matchIfDue(notifyGroups, { trigger: "cron" });
    // cron-job.org and GitHub judge a call by its HTTP status alone: a failed evening answers 500, so their alert
    // mail goes out. "retry_pending" counts too: the server's own clock usually runs the matching first.
    const failing = outcome.status === "failed" || outcome.status === "retry_pending";
    (failing ? console.error : console.log)(`[matching, by cron] ${describeOutcome(outcome)}`);
    sendData(res, outcome, failing ? 500 : 200);
  });

  return router;
}
