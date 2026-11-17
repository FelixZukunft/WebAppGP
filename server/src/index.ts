// Starts the server and schedules the nightly matching.
import { MATCHING_TIME } from "@buju/shared";
import cron from "node-cron";
import { createApp } from "./app";
import { env } from "./env";
import { createMailer } from "./mail";
import { runMatching } from "./matching/run";

const app = createApp({ mailer: createMailer() });

app.listen(env.port, () => {
  console.log(`BUJIU server: http://localhost:${env.port}`);
});

// Every evening at 20:00 Taipei time: form groups from everyone who is waiting.
const [hour, minute] = MATCHING_TIME.split(":");
cron.schedule(
  `${Number(minute)} ${Number(hour)} * * *`,
  async () => {
    try {
      const summary = await runMatching();
      console.log("[matching]", JSON.stringify(summary));
    } catch (error) {
      console.error("[matching] failed", error);
    }
  },
  { timezone: "Asia/Taipei" },
);
