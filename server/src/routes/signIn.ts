// Sign-in: POST /login-codes sends a code, POST /session checks it, DELETE /session signs out.
import { emailForStudentId, loginCodeInput, sessionInput } from "@buju/shared";
import { Router, type RequestHandler } from "express";
import {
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
import { loadMe } from "../profile";

export function signInRoutes(mailer: Mailer, limiter: RequestHandler): Router {
  const router = Router();

  // Step 1: the student types the student ID, we send a code to <ID>@ntu.edu.tw.
  // Only someone who can read that NTU mailbox gets in, so every account is an NTU student.
  router.post("/login-codes", limiter, async (req, res) => {
    const { studentId } = parseInput(loginCodeInput, req.body);
    const email = emailForStudentId(studentId);
    const code = newLoginCode();

    await prisma.$transaction([
      prisma.emailCode.deleteMany({ where: { email } }), // a new code replaces the old one
      prisma.emailCode.create({
        data: {
          email,
          codeHash: hashLoginCode(email, code),
          expiresAt: new Date(Date.now() + CODE_VALID_MINUTES * 60_000),
        },
      }),
    ]);
    await mailer.sendLoginCode(email, code);

    sendData(res, { email, expiresInMinutes: CODE_VALID_MINUTES }, 201);
  });

  // Step 2: the student types the code. If it is right, the session cookie is set.
  router.post("/session", limiter, async (req, res) => {
    const { studentId, code } = parseInput(sessionInput, req.body);
    const email = emailForStudentId(studentId);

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

  router.delete("/session", (_req, res) => {
    clearSessionCookie(res);
    res.status(204).end();
  });

  return router;
}
