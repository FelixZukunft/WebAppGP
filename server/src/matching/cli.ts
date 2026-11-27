// npm run match  ->  runs tonight's matching right now and prints what happened
import { prisma } from "../db";
import { createMailer } from "../mail";
import { groupReadyNotifier } from "./notify";
import { notificationsSettled, runMatching } from "./run";

const summary = await runMatching(groupReadyNotifier(createMailer()));
if (summary.length === 0) console.log("Nobody is waiting in any room.");
else console.table(summary);
await notificationsSettled(); // the members of new groups get their email before the command ends
await prisma.$disconnect();
