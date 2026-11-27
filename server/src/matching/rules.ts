// The matching rules, as plain functions without a database, so they can be tested on their own.
//
// Hard rules (report section 3.5):
//   1. a group has 3 to 6 students
//   2. every group has local and international students
//   3. neither side is more than two thirds of a group
//   4. a student who came with a friend is in the same group as that friend
//   5. two students where one has blocked the other are never in the same group
// Preferences, once the hard rules hold (fitScore, 0 to 9 for two students):
//   6. someone's native language is a language another member is learning
//   7. two learners of the same language are at about the same level
//   8. they are here for the same thing
//   9. shared interests
//
// How it works, in four steps:
//   A. pair up friends                          (pairFriends)
//   B. send home the surplus of the larger side (trimToBalance) - they keep waiting for tomorrow
//   C. decide how many groups and how many seats of each kind every group gets (planSeats)
//   D. seat the students: friend pairs first, then always the student who fits best into one of the groups (fillSeats)
//   E. a group that breaks a hard rule because a blocked pair left a seat empty is not formed; its members wait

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
export const FIT_POINTS = { languageHelp: 2, similarLevel: 1, sameGoal: 1, interests: 3 } as const;
export const FIT_MAX = 2 * FIT_POINTS.languageHelp + FIT_POINTS.similarLevel + FIT_POINTS.sameGoal + FIT_POINTS.interests;

const LEVEL_STEP = new Map<string, number>(LEARNING_LEVELS.map((level, step) => [level, step]));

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
 * How well two students fit, from 0 to 9, out of their profiles:
 *   2 points for each direction in which one speaks a language the other is learning
 *   1 point if both learn the same language at about the same level
 *   1 point if both are here for the same thing (language exchange, meeting friends; "both" goes with everything)
 *   up to 3 points for interests: 3 times the share of all their interests that the two have in common,
 *     so two students with the same two interests fit better than one who ticked the whole list
 */
export function fitScore(a: Candidate, b: Candidate): number {
  let score = 0;
  if (a.nativeLanguages.some((language) => b.learningLanguages.includes(language))) score += FIT_POINTS.languageHelp;
  if (b.nativeLanguages.some((language) => a.learningLanguages.includes(language))) score += FIT_POINTS.languageHelp;
  if (learnAtSimilarLevel(a, b)) score += FIT_POINTS.similarLevel;
  if (a.goal && b.goal && (a.goal === b.goal || a.goal === "both" || b.goal === "both")) score += FIT_POINTS.sameGoal;
  let shared = 0;
  for (const interest of a.interestIds) if (b.interestIds.includes(interest)) shared++;
  if (shared > 0) score += (FIT_POINTS.interests * shared) / (a.interestIds.length + b.interestIds.length - shared);
  return score;
}

/** Step A. Returns for each paired student the user id of the friend. A student has at most one partner. */
export function pairFriends(pool: Candidate[]): Map<number, number> {
  const inPool = new Set(pool.map((c) => c.userId));
  const partner = new Map<number, number>();
  for (const candidate of pool) {
    const friend = candidate.friendUserId;
    if (friend === null || friend === candidate.userId || !inPool.has(friend)) continue;
    if (partner.has(candidate.userId) || partner.has(friend)) continue;
    const friendCandidate = pool.find((c) => c.userId === friend)!;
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
    if (!target) continue; // no group can take both: they are seated one by one below
    seat(target, candidate);
    seat(target, friend);
    seated.add(candidate.userId).add(friend.userId);
  }

  // Everyone else: again and again, seat the student who fits best into one of the groups.
  // With equal fit, the student who has waited longest goes first, into the emptier group.
  const unseated = pool.filter((c) => !seated.has(c.userId));
  const fit = (g: OpenGroup, c: Candidate) => g.members.reduce((sum, member) => sum + fitScore(c, member), 0);
  while (unseated.length > 0) {
    let best: { index: number; group: OpenGroup; fit: number } | null = null;
    for (const [index, candidate] of unseated.entries()) {
      for (const group of groups) {
        if (group.free[candidate.studentType] === 0) continue;
        if (group.members.some((member) => mustAvoid(member, candidate))) continue;
        const score = fit(group, candidate);
        const better =
          best === null ||
          score > best.fit ||
          (score === best.fit && index === best.index && freeSeats(group) > freeSeats(best.group));
        if (better) best = { index, group, fit: score };
      }
    }
    if (best === null) break; // only when blocked pairs leave no fitting seat: the rest wait (step E)
    seat(best.group, unseated[best.index]!);
    unseated.splice(best.index, 1);
  }

  return groups.map((g) => g.members);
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

/** The whole matching for one room. */
export function formGroups(candidates: Candidate[]): MatchingResult {
  const { ordered, pool, plan } = planRoom(candidates);
  if (!plan) return { groups: [], stillWaiting: ordered };

  // step E: only groups that keep every hard rule are formed
  const groups = fillSeats(pool, plan).filter(isValidGroup);
  const placed = new Set(groups.flat().map((c) => c.userId));
  return { groups, stillWaiting: ordered.filter((c) => !placed.has(c.userId)) };
}
