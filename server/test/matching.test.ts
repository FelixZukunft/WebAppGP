// Unit tests for the matching rules. No database: the rules are plain functions.
import { describe, expect, it } from "vitest";
import { toCandidate, type WaitingRequest } from "../src/matching/candidate";
import {
  fillSeats,
  fitScore,
  formGroups,
  improveBySwaps,
  isValidGroup,
  mustAvoid,
  pairFriends,
  planRoom,
  planSeats,
  type Candidate,
  type SeatPlan,
} from "../src/matching/rules";
import { makeRoom, quality, seatRandomly, seededRandom } from "../src/matching/simulate";

let nextId = 1;
function student(studentType: "local" | "international", extra: Partial<Candidate> = {}): Candidate {
  const id = nextId++;
  return {
    requestId: id,
    userId: id,
    studentType,
    friendUserId: null,
    nativeLanguages: [studentType === "local" ? "zh" : "en"],
    learningLanguages: [studentType === "local" ? "en" : "zh"],
    interestIds: [],
    waitingSince: new Date(2026, 10, 16, 12, 0, id), // later id = joined later
    ...extra,
  };
}
const many = (n: number, type: "local" | "international") => Array.from({ length: n }, () => student(type));

describe("hard rules for one group", () => {
  it("accepts 3 to 6 students with both sides present and neither above two thirds", () => {
    expect(isValidGroup([...many(1, "local"), ...many(2, "international")])).toBe(true);
    expect(isValidGroup([...many(2, "local"), ...many(2, "international")])).toBe(true);
    expect(isValidGroup([...many(4, "local"), ...many(2, "international")])).toBe(true);
  });

  it("rejects groups that are too small, too big, one-sided or lopsided", () => {
    expect(isValidGroup([...many(1, "local"), ...many(1, "international")])).toBe(false); // 2 students
    expect(isValidGroup([...many(4, "local"), ...many(3, "international")])).toBe(false); // 7 students
    expect(isValidGroup(many(4, "local"))).toBe(false); // nobody international
    expect(isValidGroup([...many(3, "local"), ...many(1, "international")])).toBe(false); // 75% local
    expect(isValidGroup([...many(1, "local"), ...many(4, "international")])).toBe(false); // 80% international
  });
});

describe("forming groups", () => {
  it("makes one group of six from three local and three international students", () => {
    const { groups, stillWaiting } = formGroups([...many(3, "local"), ...many(3, "international")]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveLength(6);
    expect(stillWaiting).toHaveLength(0);
  });

  it("forms no group from one side only", () => {
    const pool = many(5, "international");
    const { groups, stillWaiting } = formGroups(pool);
    expect(groups).toHaveLength(0);
    expect(stillWaiting).toHaveLength(5);
  });

  it("forms no group from two students", () => {
    expect(formGroups([student("local"), student("international")]).groups).toHaveLength(0);
  });

  it("with 1 local and 5 internationals: one group of three, the three who joined last keep waiting", () => {
    const local = student("local");
    const internationals = many(5, "international");
    const { groups, stillWaiting } = formGroups([local, ...internationals]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.map((c) => c.userId).sort()).toEqual(
      [local.userId, internationals[0]!.userId, internationals[1]!.userId].sort(),
    );
    expect(stillWaiting.map((c) => c.userId)).toEqual(internationals.slice(2).map((c) => c.userId));
  });

  it("splits 3 locals and 6 internationals into three groups of three (two of five and four would break the two-thirds rule)", () => {
    const { groups } = formGroups([...many(3, "local"), ...many(6, "international")]);
    expect(groups.map((g) => g.length)).toEqual([3, 3, 3]);
    expect(groups.every(isValidGroup)).toBe(true);
  });

  it("keeps two friends in the same group", () => {
    const anna = student("international");
    const ben = student("international", { friendUserId: anna.userId });
    anna.friendUserId = ben.userId;
    const pool = [...many(4, "local"), anna, ...many(2, "international"), ben];
    const { groups } = formGroups(pool);
    expect(groups.length).toBeGreaterThan(1);
    const annasGroup = groups.find((g) => g.some((c) => c.userId === anna.userId))!;
    expect(annasGroup.some((c) => c.userId === ben.userId)).toBe(true);
  });

  it("keeps a local and an international friend together as well", () => {
    const mei = student("local");
    const tom = student("international", { friendUserId: mei.userId });
    mei.friendUserId = tom.userId;
    const { groups } = formGroups([...many(4, "local"), mei, ...many(4, "international"), tom]);
    const meisGroup = groups.find((g) => g.some((c) => c.userId === mei.userId))!;
    expect(meisGroup.some((c) => c.userId === tom.userId)).toBe(true);
    expect(groups.every(isValidGroup)).toBe(true);
  });

  it("puts students with matching languages together when it has the choice", () => {
    // two Japanese learners of Mandarin, two English speakers; two locals learn Japanese, two learn English
    const japanese = [1, 2].map(() => student("international", { nativeLanguages: ["ja"], learningLanguages: ["zh"] }));
    const english = [1, 2].map(() => student("international", { nativeLanguages: ["en"], learningLanguages: ["zh"] }));
    const learnJapanese = [1, 2].map(() => student("local", { learningLanguages: ["ja"] }));
    const learnEnglish = [1, 2].map(() => student("local", { learningLanguages: ["en"] }));
    // deliberately mixed order of joining
    const { groups } = formGroups([japanese[0]!, english[0]!, learnEnglish[0]!, learnJapanese[0]!, english[1]!, japanese[1]!, learnJapanese[1]!, learnEnglish[1]!]);
    expect(groups).toHaveLength(2);
    for (const group of groups) {
      const natives = new Set(group.filter((c) => c.studentType === "international").flatMap((c) => c.nativeLanguages));
      expect(natives.size).toBe(1); // one group around Japanese, one around English
      const wanted = [...natives][0]!;
      expect(group.filter((c) => c.studentType === "local").every((c) => c.learningLanguages.includes(wanted))).toBe(true);
    }
  });

  it("scores language help higher than a shared interest", () => {
    const a = student("local", { interestIds: [1, 2] });
    const b = student("international", { interestIds: [2, 3] });
    expect(fitScore(a, b)).toBe(2 + 2 + 1); // each helps the other with a language, plus one shared interest
  });

  it("keeps every hard rule for every pool from 0 to 40 students of each side", () => {
    for (let locals = 0; locals <= 40; locals++) {
      for (let internationals = 0; internationals <= 40; internationals++) {
        const pool = [...many(locals, "local"), ...many(internationals, "international")];
        const { groups, stillWaiting } = formGroups(pool);

        expect(groups.every(isValidGroup), `${locals} local, ${internationals} international`).toBe(true);
        // nobody is lost and nobody is in two groups
        const placed = groups.flat().map((c) => c.userId);
        expect(new Set(placed).size).toBe(placed.length);
        expect(placed.length + stillWaiting.length).toBe(pool.length);
        // nobody waits without a reason: everyone the two-thirds rule allows is placed
        const smaller = Math.min(locals, internationals);
        const usable = smaller + Math.min(Math.max(locals, internationals), smaller * 2);
        expect(placed.length, `${locals} local, ${internationals} international`).toBe(usable >= 3 ? usable : 0);
      }
    }
  });

  it("finds a seat plan for every balanced pool", () => {
    for (let smaller = 1; smaller <= 60; smaller++) {
      for (let larger = smaller; larger <= smaller * 2; larger++) {
        if (smaller + larger < 3) continue;
        expect(planSeats(smaller, larger), `${smaller} and ${larger}`).not.toBeNull();
      }
    }
  });
});

describe("the fit between two students", () => {
  // two students with nothing in common unless a test says so
  const plain = (extra: Partial<Candidate> = {}) => student("local", { nativeLanguages: [], learningLanguages: [], ...extra });

  it("gives 2 points for each direction in which one speaks what the other learns", () => {
    const mandarin = plain({ nativeLanguages: ["zh"], learningLanguages: ["en"] });
    const english = plain({ nativeLanguages: ["en"], learningLanguages: ["zh"] });
    const german = plain({ nativeLanguages: ["de"], learningLanguages: ["zh"] });
    expect(fitScore(mandarin, english)).toBe(4);
    expect(fitScore(mandarin, german)).toBe(2); // Mandarin helps the German speaker, nothing comes back
  });

  it("gives a point to two learners of the same language whose levels are at most one step apart", () => {
    const beginner = plain({ learningLanguages: ["zh"], learningLevels: { zh: "beginner" } });
    const elementary = plain({ learningLanguages: ["zh"], learningLevels: { zh: "elementary" } });
    const advanced = plain({ learningLanguages: ["zh"], learningLevels: { zh: "advanced" } });
    const otherLanguage = plain({ learningLanguages: ["ja"], learningLevels: { ja: "beginner" } });
    expect(fitScore(beginner, elementary)).toBe(1);
    expect(fitScore(beginner, beginner)).toBe(1);
    expect(fitScore(beginner, advanced)).toBe(0);
    expect(fitScore(beginner, otherLanguage)).toBe(0);
  });

  it("gives a point when both are here for the same thing, and 'both' goes with everything", () => {
    const exchange = plain({ goal: "language_exchange" });
    const friends = plain({ goal: "meet_friends" });
    const both = plain({ goal: "both" });
    expect(fitScore(exchange, exchange)).toBe(1);
    expect(fitScore(exchange, both)).toBe(1);
    expect(fitScore(friends, both)).toBe(1);
    expect(fitScore(exchange, friends)).toBe(0);
    expect(fitScore(exchange, plain())).toBe(0); // no goal known
  });

  it("gives up to 3 points for interests, by the share the two have in common", () => {
    const hiker = plain({ interestIds: [3, 9] });
    expect(fitScore(hiker, plain({ interestIds: [3, 9] }))).toBe(3); // the same two
    expect(fitScore(hiker, plain({ interestIds: [3, 5] }))).toBeCloseTo(1); // one of three
    expect(fitScore(hiker, plain({ interestIds: [1, 2] }))).toBe(0);
    expect(fitScore(hiker, plain())).toBe(0);
  });

  it("does not reward a student for ticking every interest", () => {
    const hiker = plain({ interestIds: [3, 9] });
    const everything = plain({ interestIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] });
    const alike = plain({ interestIds: [3, 9] });
    expect(fitScore(hiker, alike)).toBeGreaterThan(fitScore(hiker, everything));
  });

  it("gives 3 points when the two share a language both can hold a conversation in", () => {
    const advanced = plain({ learningLanguages: ["en"], learningLevels: { en: "advanced" } });
    const intermediate = plain({ learningLanguages: ["en"], learningLevels: { en: "intermediate" } });
    const elementary = plain({ learningLanguages: ["en"], learningLevels: { en: "elementary" } });
    expect(fitScore(advanced, intermediate)).toBe(3); // both speak English well enough (two steps apart: no level point)
    expect(fitScore(advanced, elementary)).toBe(0); // one of them cannot follow yet
    // two native speakers of the same language can talk, and so can a native speaker and a good learner
    const taiwanese = plain({ nativeLanguages: ["zh"] });
    expect(fitScore(taiwanese, plain({ nativeLanguages: ["zh"] }))).toBe(3);
    const learnsMandarinWell = plain({ learningLanguages: ["zh"], learningLevels: { zh: "upper_intermediate" } });
    expect(fitScore(taiwanese, learnsMandarinWell)).toBe(2 + 3); // language help, and a common language
    // the classic problem of a language exchange: both are beginners in the other's language
    const local = plain({ nativeLanguages: ["zh"], learningLanguages: ["ja"], learningLevels: { ja: "beginner" } });
    const japanese = plain({ nativeLanguages: ["ja"], learningLanguages: ["zh"], learningLevels: { zh: "beginner" } });
    expect(fitScore(local, japanese)).toBe(4); // they help each other, but have no language to talk in
  });

  it("is the same in both directions and at most 12", () => {
    const a = plain({ nativeLanguages: ["zh"], learningLanguages: ["en", "ja"], learningLevels: { en: "advanced", ja: "beginner" }, goal: "both", interestIds: [1, 2] });
    const b = plain({ nativeLanguages: ["en"], learningLanguages: ["zh", "ja"], learningLevels: { zh: "beginner", ja: "elementary" }, goal: "both", interestIds: [1, 2] });
    expect(fitScore(a, b)).toBe(12);
    expect(fitScore(b, a)).toBe(fitScore(a, b));
    const c = plain({ nativeLanguages: ["de"], learningLanguages: ["zh"], learningLevels: { zh: "fluent" }, goal: "meet_friends", interestIds: [2, 7, 8] });
    expect(fitScore(a, c)).toBe(fitScore(c, a));
  });
});

describe("a waiting request as the matching sees it", () => {
  const request: WaitingRequest = {
    id: 40,
    friendUserId: 8,
    createdAt: new Date(Date.UTC(2026, 10, 27, 3, 0)),
    user: {
      id: 7,
      studentType: "international",
      goal: "language_exchange",
      languages: [
        { languageCode: "de", kind: "native", level: "native" },
        { languageCode: "zh", kind: "learning", level: "elementary" },
        { languageCode: "ja", kind: "learning", level: "beginner" },
      ],
      interests: [{ interestId: 3 }, { interestId: 9 }],
      blocking: [{ blockedId: 21 }],
      blockedBy: [{ blockerId: 22 }],
    },
  };

  it("carries the whole profile the fit score uses: languages with their levels, the goal, the interests", () => {
    const candidate = toCandidate(request)!;
    expect(candidate.nativeLanguages).toEqual(["de"]);
    expect(candidate.learningLanguages).toEqual(["zh", "ja"]);
    expect(candidate.learningLevels).toEqual({ zh: "elementary", ja: "beginner" });
    expect(candidate.goal).toBe("language_exchange");
    expect(candidate.interestIds).toEqual([3, 9]);
  });

  it("carries who waits, since when, with which friend, and whom to keep apart", () => {
    const candidate = toCandidate(request)!;
    expect(candidate).toMatchObject({ requestId: 40, userId: 7, studentType: "international", friendUserId: 8 });
    expect(candidate.waitingSince).toEqual(request.createdAt);
    expect(candidate.avoidUserIds).toEqual([21, 22]);
  });

  it("is nothing for a student without a finished profile", () => {
    expect(toCandidate({ ...request, user: { ...request.user, studentType: null } })).toBeNull();
  });
});

/** The sum of the fit scores of all pairs of students who share a group. */
function totalFit(groups: Candidate[][]): number {
  let sum = 0;
  for (const members of groups) for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) sum += fitScore(members[i]!, members[j]!);
  return sum;
}
const ids = (groups: Candidate[][]) => groups.map((members) => members.map((c) => c.userId).sort((a, b) => a - b));
const kinds = (groups: Candidate[][]) => groups.map((members) => members.filter((c) => c.studentType === "local").length + "/" + members.length);

/**
 * The seating as it was first written: for every free seat it looks at every waiting student and every group again.
 * Kept here as the reference, so the faster seating in rules.ts can be checked against it seat by seat.
 */
function fillSeatsReference(pool: Candidate[], plan: SeatPlan[]): Candidate[][] {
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
  for (const candidate of pool) {
    const friendId = partner.get(candidate.userId);
    if (friendId === undefined || seated.has(candidate.userId)) continue;
    const friend = byUserId.get(friendId)!;
    const hasRoomForBoth = (g: OpenGroup) =>
      (candidate.studentType === friend.studentType ? g.free[candidate.studentType] >= 2 : g.free.local >= 1 && g.free.international >= 1) &&
      !g.members.some((m) => mustAvoid(m, candidate) || mustAvoid(m, friend));
    const target = groups.filter(hasRoomForBoth).sort((a, b) => freeSeats(b) - freeSeats(a))[0];
    if (!target) continue;
    seat(target, candidate);
    seat(target, friend);
    seated.add(candidate.userId).add(friend.userId);
  }
  const unseated = pool.filter((c) => !seated.has(c.userId));
  const fit = (g: OpenGroup, c: Candidate) => g.members.reduce((sum, member) => sum + fitScore(c, member), 0);
  while (unseated.length > 0) {
    let best: { index: number; group: OpenGroup; fit: number } | null = null;
    for (const [index, candidate] of unseated.entries()) {
      for (const group of groups) {
        if (group.free[candidate.studentType] === 0) continue;
        if (group.members.some((member) => mustAvoid(member, candidate))) continue;
        const score = fit(group, candidate);
        const better = best === null || score > best.fit || (score === best.fit && index === best.index && freeSeats(group) > freeSeats(best.group));
        if (better) best = { index, group, fit: score };
      }
    }
    if (best === null) break;
    seat(best.group, unseated[best.index]!);
    unseated.splice(best.index, 1);
  }
  return groups.map((g) => g.members);
}

describe("coming with a friend", () => {
  it("counts only when each of the two named the other", () => {
    const anna = student("international");
    const ben = student("international", { friendUserId: anna.userId });
    // Ben entered Anna's student ID; Anna did not enter his
    expect(pairFriends([anna, ben]).size).toBe(0);
    anna.friendUserId = ben.userId;
    expect(pairFriends([anna, ben])).toEqual(
      new Map([
        [anna.userId, ben.userId],
        [ben.userId, anna.userId],
      ]),
    );
  });

  it("does not count when the friend named someone else", () => {
    const anna = student("international");
    const ben = student("international", { friendUserId: anna.userId });
    const cleo = student("local", { friendUserId: anna.userId });
    anna.friendUserId = cleo.userId;
    expect(pairFriends([anna, ben, cleo])).toEqual(
      new Map([
        [anna.userId, cleo.userId],
        [cleo.userId, anna.userId],
      ]),
    );
  });
});

describe("seating by best fit", () => {
  it("seats every made-up room exactly as the first, slow version did", () => {
    for (const size of [5, 12, 37, 60, 150]) {
      for (let seed = 1; seed <= 12; seed++) {
        const { pool, plan } = planRoom(makeRoom(size, seed));
        if (!plan) continue;
        expect(ids(fillSeats(pool, plan)), `${size} students, room ${seed}`).toEqual(ids(fillSeatsReference(pool, plan)));
      }
    }
  });

  it("breaks ties as the first version did: students who all fit equally, some with friends", () => {
    for (let locals = 1; locals <= 14; locals++) {
      for (let internationals = 1; internationals <= 14; internationals++) {
        const room = [...many(locals, "local"), ...many(internationals, "international")];
        // every fourth student and the student who joined two places later name each other
        room.forEach((c, i) => {
          if (i % 4 !== 0 || !room[i + 2]) return;
          c.friendUserId = room[i + 2]!.userId;
          room[i + 2]!.friendUserId = c.userId;
        });
        const { pool, plan } = planRoom(room);
        if (!plan) continue;
        expect(ids(fillSeats(pool, plan)), `${locals} local, ${internationals} international`).toEqual(ids(fillSeatsReference(pool, plan)));
      }
    }
  });
});

describe("improving the groups by swapping seats", () => {
  it("lets two students change seats when that brings speakers and learners of a language together", () => {
    const japanese = [1, 2].map(() => student("international", { nativeLanguages: ["ja"], learningLanguages: ["zh"] }));
    const english = [1, 2].map(() => student("international", { nativeLanguages: ["en"], learningLanguages: ["zh"] }));
    const learnJapanese = [1, 2].map(() => student("local", { learningLanguages: ["ja"] }));
    const learnEnglish = [1, 2].map(() => student("local", { learningLanguages: ["en"] }));
    // seated the wrong way round: the Japanese speakers sit with the learners of English
    const before = [[...japanese, ...learnEnglish], [...english, ...learnJapanese]];
    const after = improveBySwaps(before);
    expect(totalFit(after)).toBeGreaterThan(totalFit(before));
    for (const group of after) {
      const natives = new Set(group.filter((c) => c.studentType === "international").flatMap((c) => c.nativeLanguages));
      expect(natives.size).toBe(1);
      expect(group.filter((c) => c.studentType === "local").every((c) => c.learningLanguages.includes([...natives][0]!))).toBe(true);
    }
  });

  it("raises the sum of all fits on a randomly seated room and keeps every group's size and mix", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const { pool, plan } = planRoom(makeRoom(90, seed));
      const before = seatRandomly(pool, plan!, seededRandom(seed));
      const after = improveBySwaps(before);
      expect(totalFit(after), `room ${seed}`).toBeGreaterThan(totalFit(before));
      expect(kinds(after)).toEqual(kinds(before));
      expect(ids(after).flat().sort((a, b) => a - b)).toEqual(ids(before).flat().sort((a, b) => a - b));
    }
  });

  it("stops at seats where no swap of two students helps any more", () => {
    const { pool, plan } = planRoom(makeRoom(60, 3));
    const once = improveBySwaps(seatRandomly(pool, plan!, seededRandom(3)));
    expect(totalFit(once)).toBeGreaterThan(0);
    expect(ids(improveBySwaps(once))).toEqual(ids(once));
  });

  it("leaves friends who sit together in their group, even if a swap would raise the fit", () => {
    const japanese = [1, 2].map(() => student("international", { nativeLanguages: ["ja"], learningLanguages: ["zh"] }));
    const english = [1, 2].map(() => student("international", { nativeLanguages: ["en"], learningLanguages: ["zh"] }));
    const learnJapanese = [1, 2].map(() => student("local", { learningLanguages: ["ja"] }));
    const learnEnglish = [1, 2].map(() => student("local", { learningLanguages: ["en"] }));
    // every local came with one of the internationals of their (badly fitting) group, and each named the other
    const friends = (a: Candidate, b: Candidate) => {
      a.friendUserId = b.userId;
      b.friendUserId = a.userId;
    };
    friends(learnEnglish[0]!, japanese[0]!);
    friends(learnEnglish[1]!, japanese[1]!);
    friends(learnJapanese[0]!, english[0]!);
    friends(learnJapanese[1]!, english[1]!);
    const before = [[...japanese, ...learnEnglish], [...english, ...learnJapanese]];
    expect(ids(improveBySwaps(before))).toEqual(ids(before));
  });

  it("moves a student who named someone without being named back like anyone else", () => {
    const japanese = [1, 2].map(() => student("international", { nativeLanguages: ["ja"], learningLanguages: ["zh"] }));
    const english = [1, 2].map(() => student("international", { nativeLanguages: ["en"], learningLanguages: ["zh"] }));
    const learnJapanese = [1, 2].map(() => student("local", { learningLanguages: ["ja"] }));
    const learnEnglish = [1, 2].map(() => student("local", { learningLanguages: ["en"] }));
    // the locals named an international of their group, but nobody named them back
    learnEnglish[0]!.friendUserId = japanese[0]!.userId;
    learnEnglish[1]!.friendUserId = japanese[1]!.userId;
    learnJapanese[0]!.friendUserId = english[0]!.userId;
    learnJapanese[1]!.friendUserId = english[1]!.userId;
    const before = [[...japanese, ...learnEnglish], [...english, ...learnJapanese]];
    expect(totalFit(improveBySwaps(before))).toBeGreaterThan(totalFit(before));
  });

  it("never brings two students together who must be kept apart", () => {
    const japanese = [1, 2].map(() => student("international", { nativeLanguages: ["ja"], learningLanguages: ["zh"] }));
    const english = [1, 2].map(() => student("international", { nativeLanguages: ["en"], learningLanguages: ["zh"] }));
    const learnJapanese = [1, 2].map(() => student("local", { learningLanguages: ["ja"] }));
    const learnEnglish = [1, 2].map(() => student("local", { learningLanguages: ["en"] }));
    // each Japanese speaker has blocked one of the learners of Japanese, and each English speaker a learner of English
    japanese[0]!.avoidUserIds = [learnJapanese[0]!.userId];
    japanese[1]!.avoidUserIds = [learnJapanese[1]!.userId];
    english[0]!.avoidUserIds = [learnEnglish[0]!.userId];
    english[1]!.avoidUserIds = [learnEnglish[1]!.userId];
    const after = improveBySwaps([[...japanese, ...learnEnglish], [...english, ...learnJapanese]]);
    for (const group of after) for (const a of group) for (const b of group) expect(mustAvoid(a, b)).toBe(false);
  });

  it("does not change the groups it was given", () => {
    const { pool, plan } = planRoom(makeRoom(40, 2));
    const before = seatRandomly(pool, plan!, seededRandom(2));
    const copy = ids(before);
    improveBySwaps(before);
    expect(ids(before)).toEqual(copy);
  });
});

describe("the matching as a whole", () => {
  it("forms groups that fit better than seating by best fit alone", () => {
    let better = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const room = makeRoom(120, seed);
      const { pool, plan } = planRoom(room);
      const seatedOnly = quality(fillSeats(pool, plan!).filter(isValidGroup));
      const whole = quality(formGroups(room).groups);
      expect(whole.fitPerPair, `room ${seed}`).toBeGreaterThanOrEqual(seatedOnly.fitPerPair - 1e-9);
      if (whole.fitPerPair > seatedOnly.fitPerPair + 0.05) better++;
    }
    expect(better).toBeGreaterThanOrEqual(8);
  });
});

describe("the hard rules on made-up rooms", () => {
  it("hold in 3,000 rooms of 0 to 90 students with friends and blocks", () => {
    const sizes = seededRandom(2026);
    let groupsSeen = 0;
    let pairsSeen = 0;
    let friendsApart = 0;
    for (let seed = 1; seed <= 3000; seed++) {
      const room = makeRoom(Math.floor(sizes() * 91), seed);
      const { groups, stillWaiting } = formGroups(room);
      const where = `room ${seed} with ${room.length} students`;
      groupsSeen += groups.length;

      // rules 1 to 3: size, both sides, neither above two thirds
      expect(groups.every(isValidGroup), where).toBe(true);
      // nobody is lost and nobody is in two groups
      const placed = groups.flat().map((c) => c.userId);
      expect(new Set(placed).size, where).toBe(placed.length);
      expect(placed.length + stillWaiting.length, where).toBe(room.length);
      // rule 5: nobody shares a group with a student they must be kept apart from
      for (const members of groups) {
        for (const a of members) for (const b of members) expect(mustAvoid(a, b), where).toBe(false);
      }
      // rule 4: two friends sit in the same group, or both keep waiting
      const groupOf = new Map(groups.flatMap((members, g) => members.map((c) => [c.userId, g] as const)));
      for (const [student, friend] of pairFriends(planRoom(room).ordered)) {
        pairsSeen++;
        if (groupOf.get(student) !== groupOf.get(friend)) friendsApart++;
      }
    }
    expect(groupsSeen).toBeGreaterThan(10000);
    expect(pairsSeen).toBeGreaterThan(10000);
    expect(friendsApart).toBe(0);
  });
});
