// Sign-in: POST /login-codes sends a code, POST /session checks it, DELETE /session signs out.
import { emailForStudentId, isPlaceholderId, loginCodeInput, sessionInput, testAccountCode } from "@buju/shared";
import { Router, type RequestHandler } from "express";
import {
  SUSPENDED_MESSAGE,
  CODE_VALID_MINUTES,
  MAX_CODE_ATTEMPTS,
  clearSessionCookie,
  hashLoginCode,
  newLoginCode,
  sameHash,
  setSessionCookie,
} from "../auth";
import { prisma } from "../db";
import { HttpError, parseInput, sendData } from "../http";
import type { Mailer } from "../mail";
import { env } from "../env";
import { loadMe } from "../profile";

export function signInRoutes(
  mailer: Mailer,
  limiter: RequestHandler,
  codeCooldownSeconds: number,
  testAccounts = env.testAccounts,
): Router {
  const router = Router();
  /** The fixed code of a test account, or null for every real student ID (and when test accounts are off). */
  const fixedCode = (studentId: string) => (testAccounts ? testAccountCode(studentId) : null);

  // Step 1: the student types the student ID, we send a code to <ID>@ntu.edu.tw.
  // Only someone who can read that NTU mailbox gets in, so every account is an NTU student.
  router.post("/login-codes", limiter, async (req, res) => {
    const { studentId } = parseInput(loginCodeInput, req.body);
    // a placeholder of the pilot (pilot/placeholders.ts) has no mailbox: no code goes out
    if (isPlaceholderId(studentId)) throw new HttpError(403, "placeholder", "This is a placeholder account of the pilot. It cannot sign in.");
    const email = emailForStudentId(studentId);
    await refuseSuspended(email);
    if (fixedCode(studentId)) {
      // a test account: nothing is sent, its code is fixed
      sendData(res, { email, expiresInMinutes: CODE_VALID_MINUTES, testAccount: true }, 201);
      return;
    }

    // one new code per student ID and minute: the IP limit alone would not stop someone from
    // filling a real NTU mailbox from many addresses
    const last = await prisma.emailCode.findFirst({ where: { email }, orderBy: { createdAt: "desc" } });
    const waitSeconds = last ? Math.ceil(codeCooldownSeconds - (Date.now() - last.createdAt.getTime()) / 1000) : 0;
    if (waitSeconds > 0) {
      throw new HttpError(
        429,
        "code_recently_sent",
        `We just sent you a code. Check your inbox and junk folder, or ask again in ${waitSeconds} seconds.`,
      );
    }

    const code = newLoginCode();
    const [, saved] = await prisma.$transaction([
      prisma.emailCode.deleteMany({ where: { email } }), // a new code replaces the old one
      prisma.emailCode.create({
        data: {
          email,
          codeHash: hashLoginCode(email, code),
          expiresAt: new Date(Date.now() + CODE_VALID_MINUTES * 60_000),
        },
      }),
    ]);
    try {
      await mailer.sendLoginCode(email, code);
    } catch (error) {
      console.error(`[mail] could not send the login code to ${email}`, error);
      await prisma.emailCode.delete({ where: { id: saved.id } }); // a code that never arrived must not block a retry
      throw new HttpError(502, "mail_failed", "We could not send the email right now. Try again in a few minutes.");
    }

    sendData(res, { email, expiresInMinutes: CODE_VALID_MINUTES }, 201);
  });

  // Step 2: the student types the code. If it is right, the session cookie is set.
  router.post("/session", limiter, async (req, res) => {
    const { studentId, code } = parseInput(sessionInput, req.body);
    const email = emailForStudentId(studentId);

    await refuseSuspended(email);
    const testCode = fixedCode(studentId);
    if (testCode) {
      if (code !== testCode) throw new HttpError(401, "invalid_code", `That code is not right. This test account's code is ${testCode}.`);
      const user = await prisma.user.upsert({ where: { email }, update: {}, create: { email } });
      setSessionCookie(res, user.id);
      sendData(res, await loadMe(user.id), 201);
      return;
    }

    const saved = await prisma.emailCode.findFirst({ where: { email }, orderBy: { createdAt: "desc" } });
    if (!saved || saved.expiresAt < new Date()) {
      throw new HttpError(401, "code_expired", "This code is no longer valid. Ask for a new one.");
    }
    if (saved.attempts >= MAX_CODE_ATTEMPTS) {
      throw new HttpError(429, "too_many_attempts", "Too many wrong tries. Ask for a new code.");
    }
    if (!sameHash(saved.codeHash, hashLoginCode(email, code))) {
      await prisma.emailCode.update({ where: { id: saved.id }, data: { attempts: { increment: 1 } } });
      const triesLeft = MAX_CODE_ATTEMPTS - saved.attempts - 1;
      throw new HttpError(
        401,
        "invalid_code",
        triesLeft > 0 ? `That code is not right. ${triesLeft} tries left.` : "That code is not right. Ask for a new one.",
      );
    }

    await prisma.emailCode.deleteMany({ where: { email } }); // a code works once
    // first sign-in creates the account; later sign-ins find it
    const user = await prisma.user.upsert({ where: { email }, update: {}, create: { email } });
    setSessionCookie(res, user.id);
    sendData(res, await loadMe(user.id), 201);
  });

  async function refuseSuspended(email: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { email }, select: { suspendedAt: true } });
    if (user?.suspendedAt) throw new HttpError(403, "account_suspended", SUSPENDED_MESSAGE);
  }

  router.delete("/session", (_req, res) => {
    clearSessionCookie(res);
    res.status(204).end();
  });

  return router;
}
