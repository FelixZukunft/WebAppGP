// Reads the settings from the .env file at the top of the repo.
import { config } from "dotenv";

config({ path: new URL("../../.env", import.meta.url).pathname, quiet: true });

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting ${name}. Copy .env.example to .env and fill it in.`);
  return value;
}

const isTest = process.env.NODE_ENV === "test";

export const env = {
  isTest,
  isProduction: process.env.NODE_ENV === "production",
  port: Number(process.env.PORT ?? 3000),
  // the tests run against their own database, so they can never wipe real data
  databaseUrl: isTest ? required("TEST_DATABASE_URL") : required("DATABASE_URL"),
  sessionSecret: required("SESSION_SECRET"),
  smtp: process.env.SMTP_HOST
    ? {
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        user: process.env.SMTP_USER ?? "",
        pass: process.env.SMTP_PASS ?? "",
      }
    : null,
  mailFrom: process.env.MAIL_FROM ?? "BUJIU <no-reply@buju.local>",
  // how many sign-in calls one address may make in 15 minutes
  signInLimit: Number(process.env.SIGN_IN_LIMIT ?? 10),
};
