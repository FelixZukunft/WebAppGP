// The made-up rooms behind `npm run simulate`, and the measure of how good a set of groups is.
import { describe, expect, it } from "vitest";
import { fitScore, isValidGroup, planRoom, type Candidate } from "../src/matching/rules";
import { makeRoom, quality, seatRandomly, seededRandom } from "../src/matching/simulate";

describe("a made-up room", () => {
  it("has the asked number of students, local and international, with a profile each", () => {
    const room = makeRoom(200, 1);
    expect(room).toHaveLength(200);
    expect(new Set(room.map((c) => c.userId)).size).toBe(200);
    const locals = room.filter((c) => c.studentType === "local").length;
    expect(locals).toBeGreaterThan(80);
    expect(locals).toBeLessThan(160);
    for (const student of room) {
      expect(student.nativeLanguages.length).toBeGreaterThan(0);
      expect(student.interestIds.length).toBeGreaterThanOrEqual(2);
      expect(student.goal).toBeDefined();
      for (const language of student.learningLanguages) expect(student.learningLevels?.[language]).toBeDefined();
    }
  });

  it("is the same room for the same seed and another room for another seed", () => {
    expect(makeRoom(50, 7)).toEqual(makeRoom(50, 7));
    expect(makeRoom(50, 7)).not.toEqual(makeRoom(50, 8));
  });

  it("names friends and blocks only among its own students", () => {
    const room = makeRoom(300, 3);
    const ids = new Set(room.map((c) => c.userId));
    expect(room.some((c) => c.friendUserId !== null)).toBe(true);
    expect(room.some((c) => (c.avoidUserIds ?? []).length > 0)).toBe(true);
    for (const student of room) {
      if (student.friendUserId !== null) expect(ids.has(student.friendUserId)).toBe(true);
      for (const avoided of student.avoidUserIds ?? []) expect(ids.has(avoided)).toBe(true);
    }
  });

  it("has friends who named each other, and a few students whose friend did not name them back", () => {
    const room = makeRoom(300, 3);
    const friendOf = new Map(room.map((c) => [c.userId, c.friendUserId]));
    const naming = room.filter((c) => c.friendUserId !== null);
    const namedBack = naming.filter((c) => friendOf.get(c.friendUserId!) === c.userId);
    expect(namedBack.length).toBeGreaterThan(20);
    expect(naming.length - namedBack.length).toBeGreaterThan(0);
    expect(naming.length - namedBack.length).toBeLessThan(namedBack.length);
  });
});

describe("random seating, the comparison", () => {
  it("fills every seat of the plan, so its groups keep the size and mixing rules", () => {
    const { pool, plan } = planRoom(makeRoom(120, 5));
    const groups = seatRandomly(pool, plan!, seededRandom(5));
    expect(groups).toHaveLength(plan!.length);
    expect(groups.every(isValidGroup)).toBe(true);
    expect(groups.flat()).toHaveLength(pool.length);
    expect(new Set(groups.flat().map((c) => c.userId)).size).toBe(pool.length);
  });
});

describe("how good a set of groups is", () => {
  const student = (userId: number, extra: Partial<Candidate>): Candidate => ({
    requestId: userId,
    userId,
    studentType: "local",
    friendUserId: null,
    nativeLanguages: [],
    learningLanguages: [],
    interestIds: [],
    waitingSince: new Date(0),
    ...extra,
  });

  it("is the fit score of the average pair inside a group, and of the weakest group", () => {
    const a = student(1, { nativeLanguages: ["zh"], learningLanguages: ["en"] });
    const b = student(2, { nativeLanguages: ["en"], learningLanguages: ["zh"] });
    const c = student(3, {});
    const strong = [a, b, a]; // three pairs
    const weak = [c, c, c]; // three pairs without anything in common
    const pairs = fitScore(a, b) + fitScore(a, a) + fitScore(b, a);
    const result = quality([strong, weak]);
    expect(result.groups).toBe(2);
    expect(result.students).toBe(6);
    expect(result.fitPerPair).toBeCloseTo((pairs + 3 * fitScore(c, c)) / 6);
    expect(result.worstGroup).toBeCloseTo(fitScore(c, c));
    expect(result.fitPerPair).toBeGreaterThan(result.worstGroup);
  });

  it("counts the share of pairs in a group who have a language to talk in", () => {
    const mandarin = student(1, { nativeLanguages: ["zh"] });
    const goodLearner = student(2, { nativeLanguages: ["de"], learningLanguages: ["zh"], learningLevels: { zh: "advanced" } });
    const beginner = student(3, { nativeLanguages: ["ja"], learningLanguages: ["zh"], learningLevels: { zh: "beginner" } });
    // of the three pairs only the native speaker and the good learner can talk
    expect(quality([[mandarin, goodLearner, beginner]]).canTalk).toBeCloseTo(1 / 3);
  });

  it("is zero for no groups", () => {
    expect(quality([])).toEqual({ groups: 0, students: 0, fitPerPair: 0, worstGroup: 0, canTalk: 0 });
  });
});
