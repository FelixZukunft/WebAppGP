// Sends the two emails of BUJIU: the login code, and "your group is ready" after the matching.
// With SMTP settings in .env it sends real email (Nodemailer); without them it prints the mail in the
// server log, which is enough for development. In production the mail settings are required (see env.ts).
import nodemailer from "nodemailer";
import { CODE_VALID_MINUTES } from "./auth";
import { env } from "./env";

/** What the "your group is ready" email says. No names of other students: a mailbox is not the app. */
export type GroupReadyInfo = { roomNameEn: string; roomNameZh: string; size: number; link: string };

export type Mailer = {
  sendLoginCode(email: string, code: string): Promise<void>;
  /** Tells a student that the matching put them into a group. */
  sendGroupReady(email: string, group: GroupReadyInfo): Promise<void>;
  /** Logs in to the mail server once, so wrong settings show up when the server starts. */
  verify?(): Promise<void>;
};

type Mail = { to: string; subject: string; text: string; html: string };

function loginCodeMail(email: string, code: string): Mail {
  return {
    to: email,
    subject: `${code} is your BUJIU login code / 你的 BUJIU 登入碼`,
    text: loginCodeText(code),
    html: loginCodeHtml(code),
  };
}

/** Both emails go out the same way; only how one mail is delivered differs (SMTP or the relay). */
function mailerThatDelivers(deliver: (mail: Mail) => Promise<void>, verify: () => Promise<void>): Mailer {
  return {
    sendLoginCode: (email, code) => deliver(loginCodeMail(email, code)),
    sendGroupReady: (email, group) => deliver({ to: email, ...groupReadyMail(group) }),
    verify,
  };
}

export function createMailer(): Mailer {
  if (env.mailWebhook) return webhookMailer(env.mailWebhook);
  if (!env.smtp) {
    return {
      async sendLoginCode(email, code) {
        console.log(`[mail not configured] login code for ${email}: ${code}`);
      },
      async sendGroupReady(email, group) {
        console.log(`[mail not configured] group-ready mail for ${email}: ${group.roomNameEn}, ${group.size} students, ${group.link}`);
      },
    };
  }

  const transport = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465, // 465 speaks TLS from the start; 587 switches to TLS (STARTTLS)
    auth: { user: env.smtp.user, pass: env.smtp.pass },
  });
  return mailerThatDelivers(
    async (mail) => {
      await transport.sendMail({ from: env.mailFrom, ...mail });
    },
    async () => {
      await transport.verify();
    },
  );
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
  return mailerThatDelivers(post, async () => {
    const url = new URL(webhook.url);
    url.searchParams.set("secret", webhook.secret);
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    const text = (await response.text()).trim();
    if (text !== "ok") throw new Error(`mail relay check answered ${response.status}: ${text.slice(0, 200)}`);
  });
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

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** The email after the matching: which room, how many others, and the way back into the app. */
export function groupReadyMail(group: GroupReadyInfo): { subject: string; text: string; html: string } {
  const others = group.size - 1;
  const en = `The matching put you into a group for "${group.roomNameEn}", together with ${others} other students.`;
  const enNext = "Open BUJIU to see your group, say hello in the chat and plan your first meetup:";
  const zh = `配對結果出爐了：你被分到「${group.roomNameZh}」小組，另外還有 ${others} 位同學。`;
  const zhNext = "打開 BUJIU 看看你的小組，在聊天室打聲招呼，一起規劃第一次聚會：";
  const why = "You get this email because you joined a room on BUJIU. / 你收到這封信，是因為你在 BUJIU 加入了房間。";
  const link = escapeHtml(group.link);
  return {
    subject: "Your BUJIU group is ready / 你的 BUJIU 小組成立了",
    text: [en, enNext, group.link, "", zh, zhNext, group.link, "", why].join("\n"),
    html: `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f1ea;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#3b3128">
  <div style="max-width:420px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
    <p style="margin:0;font-size:13px;font-weight:600;letter-spacing:0.2em;color:#7a6a5c">BUJIU 不揪？</p>
    <p style="margin:20px 0 0;font-size:20px;font-weight:700">Your group is ready / 你的小組成立了</p>
    <p style="margin:16px 0 0;font-size:15px;line-height:1.5">${escapeHtml(en)} ${escapeHtml(enNext.slice(0, -1))}.</p>
    <p style="margin:8px 0 0;font-size:15px;line-height:1.5">${escapeHtml(zh)}${escapeHtml(zhNext.slice(0, -1))}。</p>
    <p style="margin:24px 0 0"><a href="${link}" style="display:inline-block;background:#c8321e;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:999px">Open my group / 打開我的小組</a></p>
    <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#7a6a5c">${escapeHtml(why)}</p>
  </div>
</body></html>`,
  };
}
