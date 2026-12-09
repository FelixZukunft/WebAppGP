// A made-up room of students, to measure the matching without real users: how good are the groups
// it forms, and how long does it take when a room is large? Used by `npm run simulate` and by tests.
//
// The shares below (how many locals, who learns what, how many interests) are our guesses about
// BUJU's students. They are not measured; the pilot's data should replace them.
import { GOALS, LEARNING_LEVELS, type Goal, type LanguageLevel } from "@buju/shared";
import { INTERESTS } from "../seedData";
import { canTalk, fitScore, type Candidate, type SeatPlan } from "./rules";

/** A random number generator that gives the same numbers for the same seed, so a run can be repeated. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Weighted<T> = readonly (readonly [T, number])[];

const LOCAL_SHARE = 0.6;
const NATIVE_OF_INTERNATIONALS: Weighted<string> = [
  ["en", 25], ["ja", 15], ["ko", 10], ["de", 8], ["fr", 8], ["vi", 8], ["id", 8], ["es", 7], ["ms", 6], ["th", 5],
];
const SECOND_LANGUAGE_OF_LOCALS: Weighted<string> = [["ja", 40], ["ko", 25], ["de", 12], ["fr", 12], ["es", 11]];
// locals have learned English for years; most internationals are new to Mandarin
const LEVELS_OF_LOCALS: Weighted<LanguageLevel> = LEARNING_LEVELS.map((level, i) => [level, [5, 15, 30, 25, 15, 10][i]!] as const);
const LEVELS_OF_NEWCOMERS: Weighted<LanguageLevel> = LEARNING_LEVELS.map((level, i) => [level, [35, 25, 20, 10, 7, 3][i]!] as const);
const GOAL_SHARES: Weighted<Goal> = GOALS.map((goal) => [goal, goal === "both" ? 40 : 30] as const);
// some interests are picked far more often than others (food first, reading last)
const INTEREST_SHARES: Weighted<number> = INTERESTS.map((_, i) => [i + 1, INTERESTS.length - i] as const);
/** students who come with a friend, each naming the other */
const SHARE_WITH_A_FRIEND = 0.1;
/** students who name someone who does not name them back */
const SHARE_NAMING_IN_VAIN = 0.02;
const SHARE_WITH_A_BLOCK = 0.02;

export type DrawnProfile = Pick<Candidate, "nativeLanguages" | "learningLanguages" | "learningLevels" | "goal" | "interestIds">;

function drawing(random: () => number) {
  const chance = (share: number) => random() < share;
  const pick = <T>(options: Weighted<T>): T => {
    let left = random() * options.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [option, weight] of options) if ((left -= weight) < 0) return option;
    return options[options.length - 1]![0];
  };
  return { chance, pick };
}

/**
 * One made-up student's languages, goal and interests, drawn with the shares above. Also used for the
 * placeholder internationals of the pilot (pilot/placeholders.ts). `interestIds` count from 1 in the order
 * of INTERESTS in seedData.ts.
 */
export function drawProfile(local: boolean, random: () => number): DrawnProfile {
  const { chance, pick } = drawing(random);
  const nativeLanguages = local ? (chance(0.3) ? ["zh", "nan"] : ["zh"]) : [pick(NATIVE_OF_INTERNATIONALS)];
  const learningLevels: Record<string, LanguageLevel> = {};
  if (local) {
    if (chance(0.8)) learningLevels.en = pick(LEVELS_OF_LOCALS);
    if (chance(0.5)) learningLevels[pick(SECOND_LANGUAGE_OF_LOCALS)] = pick(LEVELS_OF_NEWCOMERS);
  } else {
    if (chance(0.9)) learningLevels.zh = pick(LEVELS_OF_NEWCOMERS);
    if (!nativeLanguages.includes("en") && chance(0.3)) learningLevels.en = pick(LEVELS_OF_LOCALS);
  }
  const interests = new Set<number>();
  const wanted = 2 + Math.floor(random() * 4); // 2 to 5
  while (interests.size < wanted) interests.add(pick(INTEREST_SHARES));
  return {
    nativeLanguages,
    learningLanguages: Object.keys(learningLevels),
    learningLevels,
    goal: pick(GOAL_SHARES),
    interestIds: [...interests].sort((a, b) => a - b),
  };
}

/** `size` made-up students waiting in one room. The same seed gives the same room. */
export function makeRoom(size: number, seed: number): Candidate[] {
  const random = seededRandom(seed);
  const { chance } = drawing(random);
  const joinedFirst = new Date(Date.UTC(2026, 10, 27, 1, 0, 0)).getTime();

  const room: Candidate[] = Array.from({ length: size }, (_, i) => {
    const local = chance(LOCAL_SHARE);
    return {
      requestId: i + 1,
      userId: i + 1,
      studentType: local ? "local" : "international",
      friendUserId: null,
      ...drawProfile(local, random),
      waitingSince: new Date(joinedFirst + i * 1000),
      avoidUserIds: [],
    };
  });

  if (size > 1) {
    const someoneElse = (student: Candidate) => {
      const index = Math.floor(random() * (size - 1));
      return room[index >= student.userId - 1 ? index + 1 : index]!;
    };
    for (const student of room) {
      if (student.friendUserId === null && chance(SHARE_WITH_A_FRIEND / 2)) {
        const friend = someoneElse(student);
        if (friend.friendUserId === null) {
          student.friendUserId = friend.userId;
          friend.friendUserId = student.userId;
        }
      }
      if (student.friendUserId === null && chance(SHARE_NAMING_IN_VAIN)) student.friendUserId = someoneElse(student).userId;
      if (chance(SHARE_WITH_A_BLOCK)) {
        const blocked = someoneElse(student);
        student.avoidUserIds!.push(blocked.userId);
        blocked.avoidUserIds!.push(student.userId);
      }
    }
  }
  return room;
}

/** The comparison: every student takes a random free seat of their kind. Friends and blocks are ignored. */
export function seatRandomly(pool: Candidate[], plan: SeatPlan[], random: () => number): Candidate[][] {
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  const groups: Candidate[][] = plan.map(() => []);
  for (const kind of ["local", "international"] as const) {
    const waiting = shuffled.filter((c) => c.studentType === kind);
    plan.forEach((seats, g) => groups[g]!.push(...waiting.splice(0, seats[kind])));
  }
  return groups;
}

export type Quality = {
  groups: number;
  students: number;
  /** the fit score of the average pair of students who share a group */
  fitPerPair: number;
  /** the same for the group with the lowest value */
  worstGroup: number;
  /** the share of pairs sharing a group who have a language both can hold a conversation in (0 to 1) */
  canTalk: number;
};

export function quality(groups: Candidate[][]): Quality {
  let fit = 0;
  let pairs = 0;
  let worstGroup = Infinity;
  let talking = 0;
  for (const members of groups) {
    let groupFit = 0;
    let groupPairs = 0;
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        groupFit += fitScore(members[i]!, members[j]!);
        if (canTalk(members[i]!, members[j]!)) talking++;
        groupPairs++;
      }
    }
    if (groupPairs === 0) continue;
    fit += groupFit;
    pairs += groupPairs;
    worstGroup = Math.min(worstGroup, groupFit / groupPairs);
  }
  return {
    groups: groups.length,
    students: groups.flat().length,
    fitPerPair: pairs === 0 ? 0 : fit / pairs,
    worstGroup: pairs === 0 ? 0 : worstGroup,
    canTalk: pairs === 0 ? 0 : talking / pairs,
  };
}
