// Builds the Express app. The tests build it the same way, with a fake mailer.
import { existsSync } from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import express, { Router, type Express } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { requireUser } from "./auth";
import { env } from "./env";
import { errorHandler, notFound } from "./http";
import type { Mailer } from "./mail";
import { groupReadyNotifier } from "./matching/notify";
import { groupRoutes } from "./routes/groups";
import { meRoutes } from "./routes/me";
import { messageRoutes } from "./routes/messages";
import { invitationRoutes } from "./routes/invitations";
import { roomRoutes } from "./routes/rooms";
import { adminRoutes } from "./routes/admin";
import { safetyRoutes } from "./routes/safety";
import { meetupRoutes } from "./routes/meetups";
import { signInRoutes } from "./routes/signIn";
import { systemRoutes } from "./routes/system";

export function createApp(options: {
  mailer: Mailer;
  rateLimits?: boolean;
  codeCooldownSeconds?: number;
  testAccounts?: boolean;
}): Express {
  const app = express();
  // online the server sits behind Render's proxy: take the visitor's address from it (for the rate limits)
  if (env.isProduction) app.set("trust proxy", 1);
  app.use(helmet()); // safe default HTTP headers
  app.use(express.json({ limit: "20kb" }));
  app.use(cookieParser());

  // At most 10 sign-in calls per 15 minutes from one address (SIGN_IN_LIMIT), so nobody can guess codes by trying.
  const signInLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.signInLimit,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => options.rateLimits === false,
    handler: (_req, res) => {
      res.status(429).json({
        error: { code: "too_many_attempts", message: "Too many sign-in tries. Wait a few minutes and try again." },
      });
    },
  });

  // At most 20 chat messages per minute from one student, against spam.
  const sendLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    keyGenerator: (_req, res) => String(res.locals.userId),
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => options.rateLimits === false,
    handler: (_req, res) => {
      res.status(429).json({
        error: { code: "too_many_attempts", message: "You are sending messages very fast. Wait a moment." },
      });
    },
  });

  // whoever starts the matching (the outside timer or the team), the members of new groups get an email
  const notifyGroups = groupReadyNotifier(options.mailer);

  const api = Router();
  api.use(systemRoutes(notifyGroups));
  api.use(signInRoutes(options.mailer, signInLimiter, options.codeCooldownSeconds ?? env.codeCooldownSeconds, options.testAccounts ?? env.testAccounts)); // the only routes without a session
  api.use(requireUser); // everything below needs the session cookie
  api.use(meRoutes());
  api.use(roomRoutes());
  api.use(invitationRoutes());
  api.use(groupRoutes());
  api.use(messageRoutes(sendLimiter));
  api.use(safetyRoutes());
  api.use(meetupRoutes());
  api.use("/admin", adminRoutes(notifyGroups)); // the BUJU team only (ADMIN_STUDENT_IDS)
  api.use(notFound);
  app.use("/api", api);

  // Website and API come from this one server: after `npm run build` the front end is served from here.
  const website = path.resolve(import.meta.dirname, "../../client/dist");
  if (existsSync(website)) {
    app.use(express.static(website));
    app.use((req, res, next) => {
      if (req.method !== "GET") return next();
      res.sendFile(path.join(website, "index.html")); // the React router handles the address
    });
  }

  app.use(errorHandler);
  return app;
}
