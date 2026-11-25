// Sign-in without passwords: a 6-digit code by email, then a session cookie.
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "./db";
import { env } from "./env";
import { HttpError } from "./http";
import { studentIdFromEmail } from "@buju/shared";

export const CODE_VALID_MINUTES = 10;
export const MAX_CODE_ATTEMPTS = 5;

export const COOKIE_NAME = "buju_session";
const SESSION_DAYS = 30;

export function newLoginCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/**
 * Only this hash is stored, never the code itself. The server secret is mixed in (HMAC),
 * because a 6-digit code has only a million possibilities and a plain hash could be tried out.
 */
export function hashLoginCode(email: string, code: string): string {
  return createHmac("sha256", env.sessionSecret).update(`${email}:${code}`).digest("hex");
}

export function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

/** The session is a signed token (JWT) in a cookie that page scripts cannot read (httpOnly). */
export function setSessionCookie(res: Response, userId: number): void {
  const token = jwt.sign({ sub: String(userId) }, env.sessionSecret, { expiresIn: `${SESSION_DAYS}d` });
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProduction,
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, sameSite: "lax", secure: env.isProduction, path: "/" });
}

/** The student behind a session token, or null if the token is wrong or expired, or the account no longer exists. */
async function sessionUser(token: unknown): Promise<{ id: number; email: string; suspended: boolean } | null> {
  if (typeof token !== "string") return null;
  let userId: number;
  try {
    const payload = jwt.verify(token, env.sessionSecret);
    userId = Number(typeof payload === "string" ? payload : payload.sub);
  } catch {
    return null;
  }
  if (!Number.isInteger(userId)) return null;
  // the account may have been deleted or suspended since the cookie was set
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, suspendedAt: true } });
  return user ? { id: user.id, email: user.email, suspended: user.suspendedAt !== null } : null;
}

/** For the live chat connection: the student, or null if not signed in or suspended. */
export async function userIdFromToken(token: unknown): Promise<number | null> {
  const user = await sessionUser(token);
  return user && !user.suspended ? user.id : null;
}

export function isAdminEmail(email: string): boolean {
  return env.adminStudentIds.includes(studentIdFromEmail(email));
}

export const SUSPENDED_MESSAGE =
  "Your account is suspended after reports from other students. If you think this is a mistake, write to the BUJIU team.";

/** Put this in front of a route that needs a signed-in student. Afterwards res.locals.userId is set. */
export const requireUser: RequestHandler = async (req, res, next) => {
  const user = await sessionUser(req.cookies?.[COOKIE_NAME]);
  if (!user) throw new HttpError(401, "not_signed_in", "Please sign in first");
  if (user.suspended) throw new HttpError(403, "account_suspended", SUSPENDED_MESSAGE);
  res.locals.userId = user.id;
  res.locals.isAdmin = isAdminEmail(user.email);
  next();
};

/** Only for the admin routes; comes after requireUser. */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (res.locals.isAdmin !== true) throw new HttpError(403, "not_admin", "Only the BUJIU team can open this page");
  next();
};
