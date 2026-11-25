// Sends the login code. With SMTP settings in .env it sends a real email (Nodemailer);
// without them it prints the code in the server log, which is enough for development.
// In production the SMTP settings are required (see env.ts).
import nodemailer from "nodemailer";
import { CODE_VALID_MINUTES } from "./auth";
import { env } from "./env";

export type Mailer = {
  sendLoginCode(email: string, code: string): Promise<void>;
  /** Logs in to the mail server once, so wrong settings show up when the server starts. */
  verify?(): Promise<void>;
};

export function createMailer(): Mailer {
  if (env.mailWebhook) return webhookMailer(env.mailWebhook);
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
    secure: env.smtp.port === 465, // 465 speaks TLS from the start; 587 switches to TLS (STARTTLS)
    auth: { user: env.smtp.user, pass: env.smtp.pass },
  });
  return {
    async sendLoginCode(email, code) {
      await transport.sendMail({
        from: env.mailFrom,
        to: email,
        subject: `${code} is your BUJIU login code / 你的 BUJIU 登入碼`,
        text: loginCodeText(code),
        html: loginCodeHtml(code),
      });
    },
    async verify() {
      await transport.verify();
    },
  };
}

/**
 * Sends through the Google Apps Script of the team's Gmail account (deploy/mail-relay.gs), over HTTPS.
 * Google answers the POST with a redirect to the script's result, which fetch follows; the result is "ok".
 */
export function webhookMailer(webhook: { url: string; secret: string }): Mailer {
  async function post(payload: Record<string, string>): Promise<void> {
    const response = await fetch(webhook.url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ secret: webhook.secret, ...payload }),
      signal: AbortSignal.timeout(20_000),
    });
    const text = (await response.text()).trim();
    if (!response.ok || text !== "ok") throw new Error(`mail relay answered ${response.status}: ${text.slice(0, 200)}`);
  }
  return {
    async sendLoginCode(email, code) {
      await post({
        to: email,
        subject: `${code} is your BUJIU login code / 你的 BUJIU 登入碼`,
        text: loginCodeText(code),
        html: loginCodeHtml(code),
      });
    },
    async verify() {
      const url = new URL(webhook.url);
      url.searchParams.set("secret", webhook.secret);
      const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      const text = (await response.text()).trim();
      if (text !== "ok") throw new Error(`mail relay check answered ${response.status}: ${text.slice(0, 200)}`);
    },
  };
}

export function loginCodeText(code: string): string {
  return [
    `Your login code for BUJIU is ${code}. It is valid for ${CODE_VALID_MINUTES} minutes.`,
    `If you did not ask for it, you can ignore this email.`,
    ``,
    `你的 BUJIU 登入碼是 ${code}，${CODE_VALID_MINUTES} 分鐘內有效。`,
    `如果這不是你本人申請的，請忽略這封信。`,
  ].join("\n");
}

function loginCodeHtml(code: string): string {
  // code is always six digits, so it needs no escaping
  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f1ea;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#3b3128">
  <div style="max-width:420px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
    <p style="margin:0;font-size:13px;font-weight:600;letter-spacing:0.2em;color:#7a6a5c">BUJIU 不揪？</p>
    <p style="margin:20px 0 8px;font-size:15px">Your login code / 你的登入碼</p>
    <p style="margin:0;font-size:34px;font-weight:700;letter-spacing:0.3em">${code}</p>
    <p style="margin:20px 0 0;font-size:14px;line-height:1.5">Valid for ${CODE_VALID_MINUTES} minutes. If you did not ask for it, you can ignore this email.</p>
    <p style="margin:8px 0 0;font-size:14px;line-height:1.5">${CODE_VALID_MINUTES} 分鐘內有效。如果這不是你本人申請的，請忽略這封信。</p>
  </div>
</body></html>`;
}
