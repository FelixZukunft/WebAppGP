// npm run match  ->  runs tonight's matching right now and prints what happened
import { prisma } from "../db";
import { runMatching } from "./run";

const summary = await runMatching();
if (summary.length === 0) console.log("Nobody is waiting in any room.");
else console.table(summary);
await prisma.$disconnect();
