// Unit tests for the matching rules. No database: the rules are plain functions.
import { describe, expect, it } from "vitest";
import { toCandidate, type WaitingRequest } from "../src/matching/candidate";
import { fitScore, formGroups, isValidGroup, planSeats, type Candidate } from "../src/matching/rules";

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
    const pool = [...many(4, "local"), anna, ...many(2, "international"), ben];
    const { groups } = formGroups(pool);
    expect(groups.length).toBeGreaterThan(1);
    const annasGroup = groups.find((g) => g.some((c) => c.userId === anna.userId))!;
    expect(annasGroup.some((c) => c.userId === ben.userId)).toBe(true);
  });

  it("keeps a local and an international friend together as well", () => {
    const mei = student("local");
    const tom = student("international", { friendUserId: mei.userId });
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

  it("is the same in both directions and at most 9", () => {
    const a = plain({ nativeLanguages: ["zh"], learningLanguages: ["en", "ja"], learningLevels: { en: "advanced", ja: "beginner" }, goal: "both", interestIds: [1, 2] });
    const b = plain({ nativeLanguages: ["en"], learningLanguages: ["zh", "ja"], learningLevels: { zh: "beginner", ja: "elementary" }, goal: "both", interestIds: [1, 2] });
    expect(fitScore(a, b)).toBe(9);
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
