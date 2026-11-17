// Sends the login code. With SMTP settings in .env it sends a real email (Nodemailer);
// without them it prints the code in the server log, which is enough for development.
import nodemailer from "nodemailer";
import { CODE_VALID_MINUTES } from "./auth";
import { env } from "./env";

export type Mailer = {
  sendLoginCode(email: string, code: string): Promise<void>;
};

export function createMailer(): Mailer {
  if (!env.smtp) {
    return {
      async sendLoginCode(email, code) {
        console.log(`[mail not configured] login code for ${email}: ${code}`);
      },
    };
  }

  const transport = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: { user: env.smtp.user, pass: env.smtp.pass },
  });
  return {
    async sendLoginCode(email, code) {
      await transport.sendMail({
        from: env.mailFrom,
        to: email,
        subject: `${code} is your BUJIU login code`,
        text: `Your login code for BUJIU is ${code}. It is valid for ${CODE_VALID_MINUTES} minutes.\n\nIf you did not ask for it, you can ignore this email.`,
      });
    },
  };
}
