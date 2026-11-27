// npm run simulate  ->  measures the matching on made-up rooms: how good the groups are, and how long it takes.
// No database and no real students. `npm run simulate -- 30 300` picks the room sizes.
import { fillSeats, formGroups, isValidGroup, planRoom, type Candidate } from "./rules";
import { makeRoom, quality, seatRandomly, seededRandom } from "./simulate";

const sizes = process.argv.slice(2).map(Number).filter((n) => n > 0);
const ROOM_SIZES = sizes.length > 0 ? sizes : [30, 300, 3000];
/** Small rooms differ a lot from one to the next, so several are measured and averaged. */
const roomsFor = (size: number) => Math.max(1, Math.min(40, Math.round(1200 / size)));

type Strategy = { name: string; seat: (room: Candidate[], seed: number) => Candidate[][] };
const strategies: Strategy[] = [
  {
    name: "random seats",
    seat: (room, seed) => {
      const { pool, plan } = planRoom(room);
      return plan ? seatRandomly(pool, plan, seededRandom(seed)).filter(isValidGroup) : [];
    },
  },
  {
    name: "best fit first",
    seat: (room) => {
      const { pool, plan } = planRoom(room);
      return plan ? fillSeats(pool, plan).filter(isValidGroup) : [];
    },
  },
  { name: "best fit, then swaps (the matching)", seat: (room) => formGroups(room).groups },
];

const rows: Record<string, string | number>[] = [];
for (const size of ROOM_SIZES) {
  const rooms = roomsFor(size);
  for (const strategy of strategies) {
    let fit = 0;
    let worst = 0;
    let talk = 0;
    let placed = 0;
    let groups = 0;
    let milliseconds = 0;
    for (let seed = 1; seed <= rooms; seed++) {
      const room = makeRoom(size, seed);
      const started = performance.now();
      const result = strategy.seat(room, seed);
      milliseconds += performance.now() - started;
      const measured = quality(result);
      fit += measured.fitPerPair;
      worst += measured.worstGroup;
      talk += measured.canTalk;
      placed += measured.students;
      groups += measured.groups;
    }
    rows.push({
      "students in the room": size,
      "rooms measured": rooms,
      strategy: strategy.name,
      "groups per room": Math.round(groups / rooms),
      "placed (%)": Math.round((100 * placed) / (rooms * size)),
      "fit per pair": (fit / rooms).toFixed(2),
      "weakest group": (worst / rooms).toFixed(2),
      "pairs who can talk (%)": Math.round((100 * talk) / rooms),
      "time per room": milliseconds / rooms < 1000 ? `${(milliseconds / rooms).toFixed(0)} ms` : `${(milliseconds / rooms / 1000).toFixed(1)} s`,
    });
  }
}
console.table(rows);
