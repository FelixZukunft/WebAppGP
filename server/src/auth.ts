// Sign-in without passwords: a 6-digit code by email, then a session cookie.
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "./db";
import { env } from "./env";
import { HttpError } from "./http";

export const CODE_VALID_MINUTES = 10;
export const MAX_CODE_ATTEMPTS = 5;

const COOKIE_NAME = "buju_session";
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

/** Put this in front of a route that needs a signed-in student. Afterwards res.locals.userId is set. */
export const requireUser: RequestHandler = async (req, res, next) => {
  const notSignedIn = new HttpError(401, "not_signed_in", "Please sign in first");
  const token: unknown = req.cookies?.[COOKIE_NAME];
  if (typeof token !== "string") throw notSignedIn;

  let userId: number;
  try {
    const payload = jwt.verify(token, env.sessionSecret);
    userId = Number(typeof payload === "string" ? payload : payload.sub);
  } catch {
    throw notSignedIn;
  }
  // the account may have been deleted since the cookie was set
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) throw notSignedIn;

  res.locals.userId = user.id;
  next();
};
