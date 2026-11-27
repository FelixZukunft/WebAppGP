// The matching rules, as plain functions without a database, so they can be tested on their own.
//
// Hard rules (report section 3.5):
//   1. a group has 3 to 6 students
//   2. every group has local and international students
//   3. neither side is more than two thirds of a group
//   4. two friends who named each other are in the same group, or both keep waiting
//   5. two students where one has blocked the other are never in the same group
// Preferences, once the hard rules hold (fitScore, 0 to 12 for two students):
//   6. they share a language both can hold a conversation in
//   7. someone's native language is a language another member is learning
//   8. two learners of the same language are at about the same level
//   9. they are here for the same thing
//  10. shared interests
//
// How it works:
//   A. pair up friends                          (pairFriends)
//   B. send home the surplus of the larger side (trimToBalance) - they keep waiting for tomorrow
//   C. decide how many groups and how many seats of each kind every group gets (planSeats)
//   D. seat the students: friend pairs first, then always the student who fits best into one of the groups (fillSeats)
//   E. let two students change seats as long as that raises the fit of all groups together (improveBySwaps)
//   F. a group that breaks a hard rule because a blocked pair left a seat empty is not formed; its members wait
//
// Splitting students into groups with the highest possible fit has no quick exact solution, so D and E
// are a search for a good one: D builds the groups, E repairs what D got wrong. `npm run simulate` measures both.

import { GROUP_MAX_SIZE, GROUP_MIN_SIZE, LEARNING_LEVELS, type Goal, type LanguageLevel, type StudentType } from "@buju/shared";

export type Candidate = {
  requestId: number;
  userId: number;
  studentType: StudentType;
  /** the friend named in the request, if any */
  friendUserId: number | null;
  nativeLanguages: string[];
  learningLanguages: string[];
  interestIds: number[];
  waitingSince: Date;
  /** the level of each language being learned, by language code */
  learningLevels?: Record<string, LanguageLevel>;
  /** what the student is on BUJIU for */
  goal?: Goal;
  /** students this one must not be grouped with: blocked by them, or who blocked them */
  avoidUserIds?: number[];
};

/** Hard rule 5, in both directions. */
export function mustAvoid(a: Candidate, b: Candidate): boolean {
  return (a.avoidUserIds ?? []).includes(b.userId) || (b.avoidUserIds ?? []).includes(a.userId);
}

export type MatchingResult = {
  groups: Candidate[][];
  /** everyone who was not placed tonight; their requests stay "waiting" */
  stillWaiting: Candidate[];
};

/** How many seats of each kind one group has. */
export type SeatPlan = { local: number; international: number };

const other = (type: StudentType): StudentType => (type === "local" ? "international" : "local");

function count(people: { studentType: StudentType }[], type: StudentType): number {
  return people.filter((p) => p.studentType === type).length;
}

/** Hard rules 1 to 3 for one group. */
export function isValidGroup(members: { studentType: StudentType }[]): boolean {
  const size = members.length;
  const locals = count(members, "local");
  const internationals = size - locals;
  return isValidSeatPlan({ local: locals, international: internationals });
}

function isValidSeatPlan(seats: SeatPlan): boolean {
  const size = seats.local + seats.international;
  if (size < GROUP_MIN_SIZE || size > GROUP_MAX_SIZE) return false;
  if (seats.local === 0 || seats.international === 0) return false;
  // "not more than two thirds", written without fractions: larger side * 3 <= size * 2
  return Math.max(seats.local, seats.international) * 3 <= size * 2;
}

/**
 * What each part of the fit between two students is worth. These weights are our judgement, not measured:
 * language help counts most because it is what BUJIU is for. The pilot's answers should correct them.
 */
export const FIT_POINTS = { commonLanguage: 3, languageHelp: 2, similarLevel: 1, sameGoal: 1, interests: 3 } as const;
export const FIT_MAX =
  FIT_POINTS.commonLanguage + 2 * FIT_POINTS.languageHelp + FIT_POINTS.similarLevel + FIT_POINTS.sameGoal + FIT_POINTS.interests;

const LEVEL_STEP = new Map<string, number>(LEARNING_LEVELS.map((level, step) => [level, step]));

/** From this level on a student can hold a conversation in a language they are learning. */
const CONVERSATION_FROM = LEVEL_STEP.get("intermediate")!;
const conversationCache = new WeakMap<Candidate, string[]>();

/** The languages a student can hold a conversation in: the native ones, and learned ones from intermediate up. */
function conversationLanguages(c: Candidate): string[] {
  let spoken = conversationCache.get(c);
  if (!spoken) {
    spoken = [...c.nativeLanguages];
    for (const language of c.learningLanguages) {
      const step = LEVEL_STEP.get(c.learningLevels?.[language] ?? "");
      if (step !== undefined && step >= CONVERSATION_FROM && !spoken.includes(language)) spoken.push(language);
    }
    conversationCache.set(c, spoken);
  }
  return spoken;
}

/** Do the two share a language both can hold a conversation in? */
export function canTalk(a: Candidate, b: Candidate): boolean {
  const spokenByB = conversationLanguages(b);
  return conversationLanguages(a).some((language) => spokenByB.includes(language));
}

/** Two learners of the same language whose levels are at most one step apart can practise together. */
function learnAtSimilarLevel(a: Candidate, b: Candidate): boolean {
  if (!a.learningLevels || !b.learningLevels) return false;
  for (const language of a.learningLanguages) {
    const mine = LEVEL_STEP.get(a.learningLevels[language] ?? "");
    const theirs = LEVEL_STEP.get(b.learningLevels[language] ?? "");
    if (mine !== undefined && theirs !== undefined && Math.abs(mine - theirs) <= 1) return true;
  }
  return false;
}

/**
 * How well two students fit, from 0 to 12, out of their profiles:
 *   3 points if they share a language both can hold a conversation in (native, or learned from intermediate up):
 *     a group whose members cannot talk to each other does not meet twice
 *   2 points for each direction in which one speaks a language the other is learning
 *   1 point if both learn the same language at about the same level
 *   1 point if both are here for the same thing (language exchange, meeting friends; "both" goes with everything)
 *   up to 3 points for interests: 3 times the share of all their interests that the two have in common,
 *     so two students with the same two interests fit better than one who ticked the whole list
 */
export function fitScore(a: Candidate, b: Candidate): number {
  let score = 0;
  if (canTalk(a, b)) score += FIT_POINTS.commonLanguage;
  if (a.nativeLanguages.some((language) => b.learningLanguages.includes(language))) score += FIT_POINTS.languageHelp;
  if (b.nativeLanguages.some((language) => a.learningLanguages.includes(language))) score += FIT_POINTS.languageHelp;
  if (learnAtSimilarLevel(a, b)) score += FIT_POINTS.similarLevel;
  if (a.goal && b.goal && (a.goal === b.goal || a.goal === "both" || b.goal === "both")) score += FIT_POINTS.sameGoal;
  let shared = 0;
  for (const interest of a.interestIds) if (b.interestIds.includes(interest)) shared++;
  if (shared > 0) score += (FIT_POINTS.interests * shared) / (a.interestIds.length + b.interestIds.length - shared);
  return score;
}

/**
 * Step A. Returns for each paired student the user id of the friend. Two students are a pair only if each
 * named the other for this room: entering someone's student ID alone does not bring a student into their group.
 */
export function pairFriends(pool: Candidate[]): Map<number, number> {
  const byUserId = new Map(pool.map((c) => [c.userId, c]));
  const partner = new Map<number, number>();
  for (const candidate of pool) {
    const friend = candidate.friendUserId;
    if (friend === null || friend === candidate.userId || partner.has(candidate.userId)) continue;
    const friendCandidate = byUserId.get(friend);
    if (!friendCandidate || friendCandidate.friendUserId !== candidate.userId) continue;
    if (mustAvoid(candidate, friendCandidate)) continue;
    partner.set(candidate.userId, friend);
    partner.set(friend, candidate.userId);
  }
  return partner;
}

/**
 * Step B. A group can hold at most two of the larger side for each one of the smaller side.
 * If the room has more than that, the ones who joined last keep waiting. A friend pair
 * is never split: either both stay in or both wait.
 */
export function trimToBalance(pool: Candidate[]): Candidate[] {
  let rest = [...pool];
  for (;;) {
    const locals = count(rest, "local");
    const internationals = rest.length - locals;
    const smaller = Math.min(locals, internationals);
    const larger = Math.max(locals, internationals);
    if (smaller === 0 || rest.length < GROUP_MIN_SIZE) return [];
    if (larger <= smaller * 2) return rest;

    const largerSide: StudentType = locals > internationals ? "local" : "international";
    const partner = pairFriends(rest);
    const newestFirst = rest.filter((c) => c.studentType === largerSide).reverse();
    const leaving = newestFirst.find((c) => !partner.has(c.userId)) ?? newestFirst[0]!;
    const leavingIds = new Set([leaving.userId, partner.get(leaving.userId)]);
    rest = rest.filter((c) => !leavingIds.has(c.userId));
  }
}

/**
 * Step C. Splits `locals` local and `internationals` international students into groups that all
 * keep the hard rules. Prefers groups of 4 or 5. Returns null if no such split exists.
 */
export function planSeats(locals: number, internationals: number): SeatPlan[] | null {
  const total = locals + internationals;
  const fewest = Math.ceil(total / GROUP_MAX_SIZE);
  const most = Math.floor(total / GROUP_MIN_SIZE);
  const groupCounts: number[] = [];
  for (let n = fewest; n <= most; n++) groupCounts.push(n);
  groupCounts.sort((a, b) => Math.abs(total / a - 4.5) - Math.abs(total / b - 4.5));

  // share(12, 5) -> [3, 3, 2, 2, 2]: as even as possible
  const share = (people: number, groups: number) =>
    Array.from({ length: groups }, (_, i) => Math.floor(people / groups) + (i < people % groups ? 1 : 0));

  for (const groups of groupCounts) {
    const localSeats = share(locals, groups);
    const internationalSeats = share(internationals, groups);
    // try the larger shares in the same groups, then in opposite groups
    for (const seats of [internationalSeats, [...internationalSeats].reverse()]) {
      const plan = localSeats.map((local, i) => ({ local, international: seats[i]! }));
      if (plan.every(isValidSeatPlan)) return plan;
    }
  }
  return null;
}

/** Step D. Seats the students. `pool` is ordered by waiting time, longest first. */
export function fillSeats(pool: Candidate[], plan: SeatPlan[]): Candidate[][] {
  const groups = plan.map((seats) => ({ free: { ...seats }, members: [] as Candidate[] }));
  type OpenGroup = (typeof groups)[number];
  const freeSeats = (g: OpenGroup) => g.free.local + g.free.international;
  const seat = (g: OpenGroup, c: Candidate) => {
    g.free[c.studentType] -= 1;
    g.members.push(c);
  };

  const partner = pairFriends(pool);
  const byUserId = new Map(pool.map((c) => [c.userId, c]));
  const seated = new Set<number>();

  // friend pairs first, while every group still has room for two
  for (const candidate of pool) {
    const friendId = partner.get(candidate.userId);
    if (friendId === undefined || seated.has(candidate.userId)) continue;
    const friend = byUserId.get(friendId)!;
    const hasRoomForBoth = (g: OpenGroup) =>
      (candidate.studentType === friend.studentType
        ? g.free[candidate.studentType] >= 2
        : g.free.local >= 1 && g.free.international >= 1) &&
      !g.members.some((m) => mustAvoid(m, candidate) || mustAvoid(m, friend));
    const target = groups.filter(hasRoomForBoth).sort((a, b) => freeSeats(b) - freeSeats(a))[0];
    if (!target) continue; // no group can take both: formGroups lets the two wait and plans the room again
    seat(target, candidate);
    seat(target, friend);
    seated.add(candidate.userId).add(friend.userId);
  }

  // Everyone else: again and again, seat the student who fits best into one of the groups.
  // With equal fit, the student who has waited longest goes first, into the emptier group.
  //
  // Looking at every student and every group again for every seat takes too long in a large room
  // (45 seconds for 3,000 students). So the fit of each waiting student to each group is kept and only
  // brought up to date for the one group that just got a member, and each student remembers their best group.
  const unseated = pool.filter((c) => !seated.has(c.userId));
  const n = unseated.length;
  const waiting = unseated.map(() => true);
  /** fitTo[g][i]: the fit of waiting student i to the members of group g, for groups with members and a free seat */
  const fitTo: (Float64Array | null)[] = groups.map(() => null);
  const open = new Set<number>();
  /** the groups student i cannot join because a member and the student must be kept apart */
  const keptOutOf: (Set<number> | null)[] = unseated.map(() => null);
  const bestGroup = new Int32Array(n).fill(-1);
  const bestFit = new Float64Array(n);

  // groups without members all fit equally (not at all); the one with the most seats is tried first
  const emptyGroups = groups.map((_, g) => g).filter((g) => groups[g]!.members.length === 0);
  emptyGroups.sort((a, b) => freeSeats(groups[b]!) - freeSeats(groups[a]!) || a - b);
  let nextEmpty = 0;
  const emptiestGroup = () => {
    while (nextEmpty < emptyGroups.length && groups[emptyGroups[nextEmpty]!]!.members.length > 0) nextEmpty++;
    return nextEmpty < emptyGroups.length ? emptyGroups[nextEmpty]! : -1;
  };

  const mayJoin = (i: number, g: number) => groups[g]!.free[unseated[i]!.studentType] > 0 && !keptOutOf[i]?.has(g);
  /** Is group g, with this fit, better for student i than the best one found so far? */
  const isBetter = (i: number, g: number, fit: number) => {
    const current = bestGroup[i]!;
    if (current < 0 || fit > bestFit[i]!) return true;
    if (fit < bestFit[i]!) return false;
    const seats = freeSeats(groups[g]!) - freeSeats(groups[current]!);
    return seats > 0 || (seats === 0 && g < current);
  };
  const findBestGroup = (i: number) => {
    bestGroup[i] = -1;
    bestFit[i] = 0;
    const consider = (g: number, fit: number) => {
      if (mayJoin(i, g) && isBetter(i, g, fit)) {
        bestGroup[i] = g;
        bestFit[i] = fit;
      }
    };
    for (const g of open) consider(g, fitTo[g]![i]!);
    const empty = emptiestGroup();
    if (empty >= 0) consider(empty, 0);
  };
  /** Adds what a new member of group g means for every waiting student. */
  const countMember = (g: number, member: Candidate) => {
    const fits = (fitTo[g] ??= new Float64Array(n));
    for (let i = 0; i < n; i++) {
      if (!waiting[i]) continue;
      fits[i]! += fitScore(unseated[i]!, member);
      if (mustAvoid(member, unseated[i]!)) (keptOutOf[i] ??= new Set()).add(g);
    }
  };

  // the groups that already have friend pairs
  groups.forEach((group, g) => {
    if (group.members.length === 0 || freeSeats(group) === 0) return;
    open.add(g);
    for (const member of group.members) countMember(g, member);
  });
  for (let i = 0; i < n; i++) findBestGroup(i);

  for (;;) {
    let next = -1;
    for (let i = 0; i < n; i++) {
      if (waiting[i] && bestGroup[i]! >= 0 && (next < 0 || bestFit[i]! > bestFit[next]!)) next = i;
    }
    if (next < 0) break; // nobody is left, or only students whom blocked pairs leave no seat: they wait (step F)
    const g = bestGroup[next]!;
    const member = unseated[next]!;
    seat(groups[g]!, member);
    waiting[next] = false;

    if (freeSeats(groups[g]!) > 0) {
      open.add(g);
      countMember(g, member);
    } else {
      open.delete(g);
      fitTo[g] = null;
    }
    for (let i = 0; i < n; i++) {
      if (!waiting[i]) continue;
      if (bestGroup[i] === g) findBestGroup(i);
      else if (open.has(g) && mayJoin(i, g) && isBetter(i, g, fitTo[g]![i]!)) {
        bestGroup[i] = g;
        bestFit[i] = fitTo[g]![i]!;
      }
    }
  }

  return groups.map((g) => g.members);
}

/** Rooms up to this size keep the fit of every pair in a table (size * size numbers); larger ones work it out when needed. */
const PAIR_TABLE_LIMIT = 4000;

/**
 * Step E. Seating by best fit never takes a seat back, so the students seated last get what is left.
 * Here two students of the same kind in different groups change seats whenever that raises the sum of all
 * fit scores, until no such swap is left (or, in a very large room, until the time is used up).
 * A swap of two locals or two internationals keeps every group's size and mix. Friends who sit together
 * stay where they are, and nobody is moved next to a student they must be kept apart from.
 */
export function improveBySwaps(groups: Candidate[][], options: { budgetMs?: number } = {}): Candidate[][] {
  const budgetMs = options.budgetMs ?? 2000;
  const started = performance.now();
  const result = groups.map((members) => [...members]);
  if (result.length < 2) return result;

  const students = result.flat();
  const n = students.length;
  const groupOf = new Int32Array(n);
  const seatOf = new Int32Array(n);
  /** members[g][seat]: the index (in `students`) of who sits there */
  const members = result.map((group) => group.map(() => 0));
  for (let g = 0, i = 0; g < result.length; g++) {
    for (let seat = 0; seat < result[g]!.length; seat++, i++) {
      groupOf[i] = g;
      seatOf[i] = seat;
      members[g]![seat] = i;
    }
  }

  let table: Float32Array | null = null;
  if (n <= PAIR_TABLE_LIMIT) {
    table = new Float32Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) table[i * n + j] = table[j * n + i] = fitScore(students[i]!, students[j]!);
    }
  }
  const fit = (i: number, j: number) => (table ? table[i * n + j]! : fitScore(students[i]!, students[j]!));
  /** The fit of student i to the members of group g, leaving out the student `except`. */
  const fitToGroup = (i: number, g: number, except: number) => {
    let sum = 0;
    for (const m of members[g]!) if (m !== i && m !== except) sum += fit(i, m);
    return sum;
  };
  const clashes = (i: number, g: number, except: number) =>
    members[g]!.some((m) => m !== except && mustAvoid(students[i]!, students[m]!));

  // two friends (each named the other) who sit together stay put
  const indexOf = new Map(students.map((c, i) => [c.userId, i]));
  const staysPut = students.map((c, i) => {
    const friend = c.friendUserId === null ? undefined : indexOf.get(c.friendUserId);
    return friend !== undefined && students[friend]!.friendUserId === c.userId && groupOf[friend] === groupOf[i];
  });

  const own = new Float64Array(n);
  for (let i = 0; i < n; i++) own[i] = fitToGroup(i, groupOf[i]!, i);
  const toGroup = new Float64Array(result.length);

  let improved = true;
  search: while (improved) {
    improved = false;
    for (let i = 0; i < n; i++) {
      if (staysPut[i]) continue;
      if (performance.now() - started > budgetMs) break search;
      const mine = groupOf[i]!;
      toGroup.fill(0);
      for (let m = 0; m < n; m++) if (m !== i) toGroup[groupOf[m]!]! += fit(i, m);

      let bestGain = 1e-6;
      let bestPartner = -1;
      for (let j = 0; j < n; j++) {
        const theirs = groupOf[j]!;
        if (theirs === mine || staysPut[j] || students[j]!.studentType !== students[i]!.studentType) continue;
        // i takes j's seat and j takes i's
        const gain = toGroup[theirs]! - fit(i, j) + fitToGroup(j, mine, i) - own[i]! - own[j]!;
        if (gain > bestGain && !clashes(i, theirs, j) && !clashes(j, mine, i)) {
          bestGain = gain;
          bestPartner = j;
        }
      }
      if (bestPartner < 0) continue;

      const j = bestPartner;
      const theirs = groupOf[j]!;
      const [mySeat, theirSeat] = [seatOf[i]!, seatOf[j]!];
      members[mine]![mySeat] = j;
      members[theirs]![theirSeat] = i;
      result[mine]![mySeat] = students[j]!;
      result[theirs]![theirSeat] = students[i]!;
      [groupOf[i], groupOf[j]] = [theirs, mine];
      [seatOf[i], seatOf[j]] = [theirSeat, mySeat];
      for (const m of [...members[mine]!, ...members[theirs]!]) own[m] = fitToGroup(m, groupOf[m]!, m);
      improved = true;
    }
  }
  return result;
}

/** Steps A to C for one room: who takes part tonight, and how many seats of each kind every group gets. */
export function planRoom(candidates: Candidate[]): { ordered: Candidate[]; pool: Candidate[]; plan: SeatPlan[] | null } {
  const longestWaitingFirst = [...candidates].sort(
    (a, b) => a.waitingSince.getTime() - b.waitingSince.getTime() || a.requestId - b.requestId,
  );

  let pool = trimToBalance(longestWaitingFirst);
  let plan: SeatPlan[] | null = null;
  while (pool.length >= GROUP_MIN_SIZE) {
    const locals = count(pool, "local");
    plan = planSeats(locals, pool.length - locals);
    if (plan) break;
    // no valid split for these numbers: the student of the larger side who joined last waits, then try again
    const largerSide: StudentType = locals * 2 >= pool.length ? "local" : "international";
    const partner = pairFriends(pool);
    const newestFirst = [...pool].reverse();
    const leaving =
      newestFirst.find((c) => c.studentType === largerSide && !partner.has(c.userId)) ??
      newestFirst.find((c) => c.studentType === other(largerSide) && !partner.has(c.userId)) ??
      newestFirst[0]!;
    const leavingIds = new Set([leaving.userId, partner.get(leaving.userId)]);
    pool = trimToBalance(pool.filter((c) => !leavingIds.has(c.userId)));
  }
  return { ordered: longestWaitingFirst, pool, plan };
}

/** Step D can fail to seat two friends together (no group has two seats left for them). Returns those pairs. */
function friendsSeatedApart(pool: Candidate[], groups: Candidate[][]): [Candidate, Candidate][] {
  const groupOf = new Map(groups.flatMap((members, g) => members.map((c) => [c.userId, g] as const)));
  const byUserId = new Map(pool.map((c) => [c.userId, c]));
  const partner = pairFriends(pool);
  const apart: [Candidate, Candidate][] = [];
  for (const candidate of pool) {
    const friendId = partner.get(candidate.userId);
    if (friendId === undefined || friendId < candidate.userId) continue; // each pair once
    if (groupOf.get(candidate.userId) !== groupOf.get(friendId)) apart.push([candidate, byUserId.get(friendId)!]);
  }
  return apart;
}

/** The whole matching for one room. */
export function formGroups(candidates: Candidate[]): MatchingResult {
  const everyone = planRoom(candidates).ordered;
  let taking = everyone;
  let groups: Candidate[][] = [];
  for (;;) {
    const { pool, plan } = planRoom(taking);
    if (!plan) break;
    const seated = fillSeats(pool, plan);

    // hard rule 4: two friends who found no group with room for both wait together, and the room is planned
    // again without them (the pair that joined last goes first)
    const apart = friendsSeatedApart(pool, seated);
    if (apart.length > 0) {
      const position = new Map(pool.map((c, i) => [c.userId, i]));
      const newest = (pair: [Candidate, Candidate]) => Math.max(position.get(pair[0].userId)!, position.get(pair[1].userId)!);
      const leaving = apart.reduce((last, pair) => (newest(pair) > newest(last) ? pair : last));
      const leavingIds = new Set(leaving.map((c) => c.userId));
      taking = taking.filter((c) => !leavingIds.has(c.userId));
      continue;
    }

    // step F: only groups that keep every hard rule are formed
    groups = improveBySwaps(seated.filter(isValidGroup));
    break;
  }
  const placed = new Set(groups.flat().map((c) => c.userId));
  return { groups, stillWaiting: everyone.filter((c) => !placed.has(c.userId)) };
}
