// Reads the settings from the .env file at the top of the repo.
import { config } from "dotenv";

config({ path: new URL("../../.env", import.meta.url).pathname, quiet: true });

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting ${name}. Copy .env.example to .env and fill it in.`);
  return value;
}

const isTest = process.env.NODE_ENV === "test";
const isProduction = process.env.NODE_ENV === "production";

/** SMTP settings for real emails. In production they are required: without them nobody could sign in. */
function readSmtp() {
  if (!process.env.SMTP_HOST) {
    if (isProduction) throw new Error("Missing setting SMTP_HOST. In production the login codes must go out by email.");
    return null;
  }
  return {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    user: required("SMTP_USER"),
    pass: required("SMTP_PASS"),
  };
}

export const env = {
  isTest,
  isProduction,
  port: Number(process.env.PORT ?? 3000),
  // the tests run against their own database, so they can never wipe real data
  databaseUrl: isTest ? required("TEST_DATABASE_URL") : required("DATABASE_URL"),
  sessionSecret: required("SESSION_SECRET"),
  smtp: readSmtp(),
  mailFrom: process.env.MAIL_FROM || (process.env.SMTP_USER ? `BUJIU <${process.env.SMTP_USER}>` : "BUJIU <no-reply@buju.local>"),
  // a student ID gets at most one new code per this many seconds, so nobody can flood an NTU mailbox
  codeCooldownSeconds: Number(process.env.LOGIN_CODE_COOLDOWN_SECONDS ?? 60),
  // the test accounts z00000001-3 with codes 1-3 (shared/src/index.ts): on while developing,
  // off in production unless TEST_ACCOUNTS=on; TEST_ACCOUNTS=off switches them off everywhere
  testAccounts: process.env.TEST_ACCOUNTS ? process.env.TEST_ACCOUNTS === "on" : !isProduction,
  // student IDs that may open the admin page (reports, hiding messages, suspending), comma-separated
  adminStudentIds: (process.env.ADMIN_STUDENT_IDS ?? "")
    .split(",")
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean),
  // how many sign-in calls one address may make in 15 minutes
  signInLimit: Number(process.env.SIGN_IN_LIMIT ?? 10),
};
