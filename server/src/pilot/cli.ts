// npm run pilot  ->  prints the numbers of the pilot from the database (see numbers.ts)
import { prisma } from "../db";
import { pilotNumbers } from "./numbers";

const n = await pilotNumbers();
const share = (part: number, whole: number) => (whole === 0 ? "" : `${Math.round((part / whole) * 100)}% of ${whole}`);

console.table([
  { step: "Students with a finished profile", count: n.students, note: `${n.local} local, ${n.international} international` },
  { step: "Waiting for a group right now", count: n.waitingNow, note: "" },
  { step: "Groups formed", count: n.groupsFormed, note: "" },
  { step: "Students who got a group", count: n.studentsInGroups, note: share(n.studentsInGroups, n.students) },
  { step: "Groups with at least one message", count: n.groupsThatChatted, note: share(n.groupsThatChatted, n.groupsFormed) },
  { step: "Meetup plans proposed", count: n.meetupsProposed, note: "" },
  { step: "Meetup plans fixed", count: n.meetupsFixed, note: share(n.meetupsFixed, n.meetupsProposed) },
  { step: "\"I'm in\" answers", count: n.saidImIn, note: "" },
  { step: "\"Did we meet?\": yes", count: n.met, note: share(n.met, n.answeredDidWeMeet) },
  { step: "\"Would you come again?\": yes", count: n.wouldComeAgain, note: share(n.wouldComeAgain, n.answeredComeAgain) },
  { step: "Reports", count: n.reports, note: "" },
  { step: "Blocks", count: n.blocks, note: "" },
  { step: "Suspended accounts", count: n.suspended, note: "" },
  { step: "Groups with a placeholder", count: n.groupsWithPlaceholders, note: share(n.groupsWithPlaceholders, n.groupsFormed) },
]);
console.log("Test accounts, the team (ADMIN_STUDENT_IDS) and the placeholder internationals are not counted.");
if (n.placeholders > 0) console.log(`${n.placeholders} placeholder internationals exist (npm run placeholders).`);
await prisma.$disconnect();
