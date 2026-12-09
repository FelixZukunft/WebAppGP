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

/**
 * The login codes go out by SMTP (at home) or through the team's Google Apps Script (online, because
 * free hosts block SMTP; see deploy/mail-relay.gs). In production one of the two is required.
 */
function readMailWebhook() {
  const url = process.env.MAIL_WEBHOOK_URL;
  if (!url) return null;
  return { url, secret: required("MAIL_WEBHOOK_SECRET") };
}

function readSmtp() {
  if (!process.env.SMTP_HOST) {
    if (isProduction && !process.env.MAIL_WEBHOOK_URL) {
      throw new Error("Missing setting MAIL_WEBHOOK_URL (or SMTP_HOST). In production the login codes must go out by email.");
    }
    return null;
  }
  return {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    user: required("SMTP_USER"),
    pass: required("SMTP_PASS"),
  };
}

/**
 * Team members who are admins on every copy of BUJU, next to the setting ADMIN_STUDENT_IDS. The setting on
 * the host can only be changed with the login of the host; this list changes with a pull request, like any code.
 */
export const TEAM_ADMIN_STUDENT_IDS: readonly string[] = [
  "a15741103", // Dustin, since 30 Nov 2026
  "b12303014", // Louis, since 1 Dec 2026
  "b13104002", // Joanna, since 1 Dec 2026
];

/** Who may open the admin page: the team's list above plus the comma-separated setting, lower case, each ID once. */
export function adminList(setting: string | undefined, team: readonly string[] = TEAM_ADMIN_STUDENT_IDS): string[] {
  const ids = [...team, ...(setting ?? "").split(",")].map((id) => id.trim().toLowerCase()).filter(Boolean);
  return [...new Set(ids)];
}

export const env = {
  isTest,
  isProduction,
  port: Number(process.env.PORT ?? 3000),
  // the address students open, for the link in the "your group is ready" email. Online, Render sets
  // RENDER_EXTERNAL_URL by itself (https://<name>.onrender.com); PUBLIC_URL overrides it, for example for an own domain.
  publicUrl: (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${Number(process.env.PORT ?? 3000)}`).replace(/\/+$/, ""),
  // the tests run against their own database, so they can never wipe real data
  databaseUrl: isTest ? required("TEST_DATABASE_URL") : required("DATABASE_URL"),
  sessionSecret: required("SESSION_SECRET"),
  smtp: readSmtp(),
  mailWebhook: readMailWebhook(),
  // the secret an outside timer (cron-job.org) sends to POST /api/cron/matching; without it that address is off
  cronSecret: process.env.CRON_SECRET || null,
  mailFrom: process.env.MAIL_FROM || (process.env.SMTP_USER ? `BUJU <${process.env.SMTP_USER}>` : "BUJU <no-reply@buju.local>"),
  // a student ID gets at most one new code per this many seconds, so nobody can flood an NTU mailbox
  codeCooldownSeconds: Number(process.env.LOGIN_CODE_COOLDOWN_SECONDS ?? 60),
  // the test accounts z00000001-3 with codes 1-3 (shared/src/index.ts): on while developing,
  // off in production unless TEST_ACCOUNTS=on; TEST_ACCOUNTS=off switches them off everywhere
  testAccounts: process.env.TEST_ACCOUNTS ? process.env.TEST_ACCOUNTS === "on" : !isProduction,
  // student IDs that may open the admin page (reports, hiding messages, suspending)
  adminStudentIds: adminList(process.env.ADMIN_STUDENT_IDS),
  // how many sign-in calls one address may make in 15 minutes
  signInLimit: Number(process.env.SIGN_IN_LIMIT ?? 10),
  // PILOT_PLACEHOLDERS=on: right before each matching, rooms where local students wait get the placeholder
  // internationals they need (pilot/placeholders.ts). Only for the pilot, and only while the locals know.
  pilotPlaceholders: process.env.PILOT_PLACEHOLDERS === "on",
};
