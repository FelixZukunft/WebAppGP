// Starts the server and schedules the nightly matching.
import { MATCHING_TIME } from "@buju/shared";
import { createServer } from "node:http";
import cron from "node-cron";
import { createApp } from "./app";
import { env } from "./env";
import { createMailer } from "./mail";
import { groupReadyNotifier } from "./matching/notify";
import { runMatching } from "./matching/run";
import { startRealtime } from "./realtime";

const mailer = createMailer();
const app = createApp({ mailer });

if (mailer.verify) {
  mailer
    .verify()
    .then(() =>
      console.log(env.mailWebhook ? "[mail] ready: login codes are sent through the Apps Script mail relay" : `[mail] ready: login codes are sent by email from ${env.mailFrom}`),
    )
    .catch((error: unknown) => console.error("[mail] cannot reach the mail server or relay. Check the mail settings.", error));
} else {
  console.log("[mail] no SMTP settings: login codes are printed here instead of sent");
}

const server = createServer(app);
startRealtime(server); // live chat on the same port, under /socket.io
server.listen(env.port, () => {
  console.log(`BUJIU server: http://localhost:${env.port}`);
});

// Every evening at 20:00 Taipei time: form groups from everyone who is waiting.
const [hour, minute] = MATCHING_TIME.split(":");
cron.schedule(
  `${Number(minute)} ${Number(hour)} * * *`,
  async () => {
    try {
      const summary = await runMatching(groupReadyNotifier(mailer));
      console.log("[matching]", JSON.stringify(summary));
    } catch (error) {
      console.error("[matching] failed", error);
    }
  },
  { timezone: "Asia/Taipei" },
);
