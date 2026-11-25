// Sends one real login-code email, to check the SMTP settings in .env:
//   npm run mail:test -- b12345678
// The code in this email does not sign anyone in; it only shows that mail reaches the NTU mailbox.
import { emailForStudentId, studentIdSchema } from "@buju/shared";
import { newLoginCode } from "./auth";
import { env } from "./env";
import { createMailer } from "./mail";

const checked = studentIdSchema.safeParse(process.argv[2] ?? "");
if (!checked.success) {
  console.error("Give a student ID, for example: npm run mail:test -- b12345678");
  process.exit(1);
}
if (!env.smtp && !env.mailWebhook) {
  console.error("No mail settings in .env, so no email can be sent. Fill in the SMTP_... or MAIL_WEBHOOK_... lines first.");
  process.exit(1);
}

const mailer = createMailer();
const to = emailForStudentId(checked.data);
try {
  await mailer.verify?.();
  console.log(env.mailWebhook ? "The Apps Script mail relay answers (it is used instead of SMTP)." : `Logged in to ${env.smtp!.host} as ${env.smtp!.user}.`);
  await mailer.sendLoginCode(to, newLoginCode());
  console.log(`Sent a test email from ${env.mailFrom} to ${to}. Check the inbox and the junk folder.`);
} catch (error) {
  console.error("Sending failed:", error instanceof Error ? error.message : error);
  process.exit(1);
}
