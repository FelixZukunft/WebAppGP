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
import { groupRoutes } from "./routes/groups";
import { meRoutes } from "./routes/me";
import { roomRoutes } from "./routes/rooms";
import { signInRoutes } from "./routes/signIn";

export function createApp(options: { mailer: Mailer; rateLimits?: boolean; codeCooldownSeconds?: number }): Express {
  const app = express();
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

  const api = Router();
  api.use(signInRoutes(options.mailer, signInLimiter, options.codeCooldownSeconds ?? env.codeCooldownSeconds)); // the only routes without a session
  api.use(requireUser); // everything below needs the session cookie
  api.use(meRoutes());
  api.use(roomRoutes());
  api.use(groupRoutes());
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
