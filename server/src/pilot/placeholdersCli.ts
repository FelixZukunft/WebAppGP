// npm run placeholders [-- --add | --stop | --leave]: placeholder internationals for the pilot (see placeholders.ts).
// Without an option it only shows what --add would do.
import { prisma } from "../db";
import { leavePlaceholders, stopPlaceholders, topUpPlaceholders } from "./placeholders";

const args = process.argv.slice(2);

if (args.includes("--leave")) {
  const left = await leavePlaceholders();
  console.log(`${left} placeholder group membership(s) ended. The groups and their real students stay.`);
} else if (args.includes("--stop")) {
  const ended = await stopPlaceholders();
  console.log(`${ended} waiting placeholder request(s) ended. Placeholders already in a group stay there (--leave takes them out).`);
} else {
  const write = args.includes("--add");
  const rows = await topUpPlaceholders({ write });
  if (rows.length === 0) {
    console.log("No local student is waiting in any room, so no placeholder is needed.");
  } else {
    console.table(
      rows.map((r) => ({
        room: r.room,
        "locals waiting": r.locals,
        "internationals waiting": r.internationals,
        "placeholders waiting": r.placeholders,
        [write ? "placeholders added" : "would add"]: r.adding,
      })),
    );
  }
  if (!write) console.log("Nothing was changed. Run it with --add to add them.");
}
await prisma.$disconnect();
