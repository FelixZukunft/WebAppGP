// The evening matching must happen every evening, exactly once: on 9 Dec 2026 the server slept through 20:00
// and nobody was matched. These tests cover the clock that replaced the single 20:00 timer (matching/evening.ts).
import { lastMatchingMoment } from "@buju/shared";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../src/db";
import { matchIfDue, RETRY_AFTER_FAILURE_MS, STALE_AFTER_MS } from "../src/matching/evening";
import { runMatching } from "../src/matching/run";
import { app, resetDatabase, roomId, signInWithProfile } from "./helpers";

// lets one test make the placeholders fail, to show that the real students are matched anyway
const placeholderTrouble = vi.hoisted(() => ({ on: false }));
vi.mock("../src/pilot/placeholders", async (original) => {
  const real = await original<typeof import("../src/pilot/placeholders")>();
  return {
    ...real,
    topUpPlaceholders: (options: { write: boolean }) => {
      if (placeholderTrouble.on) throw new Error("placeholder trouble");
      return real.topUpPlaceholders(options);
    },
  };
});

// lets a test make the whole matching fail, as a lost database would
const matchingTrouble = vi.hoisted(() => ({ on: false }));
vi.mock("../src/matching/run", async (original) => {
  const real = await original<typeof import("../src/matching/run")>();
  return {
    ...real,
    runMatching: async (...args: Parameters<typeof real.runMatching>) => {
      if (matchingTrouble.on) throw new Error("database gone");
      return real.runMatching(...args);
    },
  };
});

beforeEach(resetDatabase);
afterEach(() => {
  placeholderTrouble.on = false;
  matchingTrouble.on = false;
  vi.useRealTimers();
});
afterAll(() => prisma.$disconnect());

/** A moment in Taipei time (UTC+8). 9 December 2026 is the evening that was missed. */
function taipei(day: number, hour: number, minute: number, second = 0): Date {
  return new Date(Date.UTC(2026, 11, day, hour - 8, minute, second));
}

async function waitIn(room: string, students: [id: string, type: "local" | "international"][]) {
  const id = await roomId(room);
  for (const [studentId, studentType] of students) {
    const agent = await signInWithProfile(studentId, { studentType });
    await agent.post(`/api/rooms/${id}/requests`).send({}).expect(201);
  }
}

const threeWaiting = () =>
  waitIn("Night market", [
    ["b10000001", "local"],
    ["t10000002", "international"],
    ["t10000003", "international"],
  ]);

describe("which evening is due", () => {
  it("is today's 20:00 from 20:00 on, and yesterday's before", () => {
    expect(lastMatchingMoment(taipei(9, 20, 0))).toEqual(taipei(9, 20, 0));
    expect(lastMatchingMoment(taipei(9, 21, 11))).toEqual(taipei(9, 20, 0));
    expect(lastMatchingMoment(taipei(10, 0, 30))).toEqual(taipei(9, 20, 0));
    expect(lastMatchingMoment(taipei(10, 19, 59, 59))).toEqual(taipei(9, 20, 0));
    expect(lastMatchingMoment(taipei(10, 20, 0))).toEqual(taipei(10, 20, 0));
  });
});

describe("the evening matching", () => {
  it("does nothing before 20:00", async () => {
    await threeWaiting();
    expect((await matchIfDue(undefined, { trigger: "timer", now: taipei(9, 19, 59, 30) })).status).toBe("not_due");
    expect(await prisma.group.count()).toBe(0);
  });

  it("runs at 20:00 and only once, however many timers ask", async () => {
    await threeWaiting();
    const now = taipei(9, 20, 0, 5);
    const outcomes = await Promise.all([
      matchIfDue(undefined, { trigger: "timer", now }),
      matchIfDue(undefined, { trigger: "cron", now }),
      matchIfDue(undefined, { trigger: "startup", now }),
    ]);
    expect(outcomes.filter((o) => o.status === "matched")).toHaveLength(1);
    expect(await prisma.group.count()).toBe(1);

    // later calls the same evening only learn that it ran, even if new students joined meanwhile
    await waitIn("Night market", [
      ["b10000004", "local"],
      ["t10000005", "international"],
      ["t10000006", "international"],
    ]);
    expect((await matchIfDue(undefined, { trigger: "timer", now: taipei(9, 20, 5) })).status).toBe("already_matched");
    expect(await prisma.group.count()).toBe(1);

    const run = await prisma.matchingRun.findUniqueOrThrow({ where: { evening: taipei(9, 20, 0) } });
    expect(run.finishedAt).not.toBeNull();
    expect(run.error).toBeNull();
  });

  it("makes up a 20:00 the server slept through as soon as it wakes, as on 9 Dec at 21:11", async () => {
    await threeWaiting();
    const outcome = await matchIfDue(undefined, { trigger: "startup", now: taipei(9, 21, 11) });
    expect(outcome).toMatchObject({ status: "matched", evening: taipei(9, 20, 0).toISOString() });
    expect(await prisma.group.count()).toBe(1);
    expect((await prisma.matchingRun.findFirstOrThrow()).trigger).toBe("startup");
  });

  it("does not make it up after midnight; the students wait for the next evening", async () => {
    await threeWaiting();
    expect((await matchIfDue(undefined, { trigger: "startup", now: taipei(10, 0, 1) })).status).toBe("not_due");
    expect(await prisma.group.count()).toBe(0);
    expect((await matchIfDue(undefined, { trigger: "timer", now: taipei(10, 20, 0, 30) })).status).toBe("matched");
    expect(await prisma.group.count()).toBe(1);
  });

  it("runs again the next evening", async () => {
    await threeWaiting();
    expect((await matchIfDue(undefined, { trigger: "timer", now: taipei(9, 20, 0, 30) })).status).toBe("matched");
    await waitIn("Night market", [
      ["b10000004", "local"],
      ["t10000005", "international"],
      ["t10000006", "international"],
    ]);
    expect((await matchIfDue(undefined, { trigger: "timer", now: taipei(10, 20, 0, 30) })).status).toBe("matched");
    expect(await prisma.group.count()).toBe(2);
    expect(await prisma.matchingRun.count()).toBe(2);
  });

  it("tries a failed evening again after a short pause", async () => {
    await threeWaiting();
    const evening = taipei(9, 20, 0);
    await prisma.matchingRun.create({ data: { evening, trigger: "timer", startedAt: evening, error: "database gone" } });
    // during the pause every caller learns that tonight failed so far (not "in_progress": that read as fine)
    expect(await matchIfDue(undefined, { trigger: "timer", now: new Date(evening.getTime() + RETRY_AFTER_FAILURE_MS - 1000) })).toMatchObject({
      status: "retry_pending",
      error: "database gone",
    });
    expect((await matchIfDue(undefined, { trigger: "timer", now: new Date(evening.getTime() + RETRY_AFTER_FAILURE_MS) })).status).toBe("matched");
    const run = await prisma.matchingRun.findUniqueOrThrow({ where: { evening } });
    expect(run).toMatchObject({ attempts: 2, error: null });
    expect(await prisma.group.count()).toBe(1);
  });

  it("takes over a run that hung because the server died during it", async () => {
    await threeWaiting();
    const evening = taipei(9, 20, 0);
    await prisma.matchingRun.create({ data: { evening, trigger: "timer", startedAt: evening } });
    expect((await matchIfDue(undefined, { trigger: "timer", now: new Date(evening.getTime() + 60_000) })).status).toBe("in_progress");
    expect((await matchIfDue(undefined, { trigger: "startup", now: new Date(evening.getTime() + STALE_AFTER_MS) })).status).toBe("matched");
    expect(await prisma.group.count()).toBe(1);
  });
});

describe("the matching itself keeps going", () => {
  it("fills a room of only local students with placeholders, so they get a group", async () => {
    await waitIn("Night market", [
      ["b10000001", "local"],
      ["b10000002", "local"],
      ["b10000003", "local"],
      ["b10000004", "local"],
    ]);
    const [summary] = await runMatching(undefined, { placeholders: true });
    expect(summary).toMatchObject({ room: "Night market", studentsMatched: 6, stillWaiting: 0 });
  });

  it("matches the real students even if adding the placeholders fails", async () => {
    await threeWaiting();
    placeholderTrouble.on = true;
    const [summary] = await runMatching(undefined, { placeholders: true });
    expect(summary).toMatchObject({ room: "Night market", groupsFormed: 1 });
  });
});

describe("the address for cron-job.org and GitHub", () => {
  it("runs tonight's matching once and says so", async () => {
    await threeWaiting();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(taipei(9, 20, 0, 3));
    const call = () => request(app).post("/api/cron/matching").set("Authorization", "Bearer test-cron-secret").expect(200);
    const first = (await call()).body.data;
    expect(first.status).toBe("matched");
    expect(first.rooms).toContainEqual(expect.objectContaining({ room: "Night market", groupsFormed: 1 }));
    expect((await call()).body.data.status).toBe("already_matched");
  });

  it("does nothing outside the evening, for a timer set to the wrong time zone", async () => {
    await threeWaiting();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(taipei(10, 4, 0)); // 20:00 UTC
    expect((await request(app).post("/api/cron/matching").set("Authorization", "Bearer test-cron-secret").expect(200)).body.data.status).toBe(
      "not_due",
    );
    expect(await prisma.group.count()).toBe(0);
  });
});

// cron-job.org and GitHub judge a call by its HTTP status alone, and only a failure sends their alert mail.
// So a failed evening must not answer 200 (10 Dec 2026).
describe("the timers' alerts", () => {
  const cron = () => request(app).post("/api/cron/matching").set("Authorization", "Bearer test-cron-secret");

  it("answers 500 when the matching this call ran fails", async () => {
    await threeWaiting();
    matchingTrouble.on = true;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(taipei(9, 20, 0, 3));
    expect((await cron().expect(500)).body.data).toMatchObject({ status: "failed", error: "database gone" });
  });

  it("answers 500 while an earlier failure waits for its retry, whoever ran it", async () => {
    // the server's own clock usually runs the matching first; a timer calling during the pause must still hear of it
    await threeWaiting();
    const evening = taipei(9, 20, 0);
    await prisma.matchingRun.create({ data: { evening, trigger: "timer", startedAt: evening, error: "database gone" } });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(evening.getTime() + 60_000));
    expect((await cron().expect(500)).body.data).toMatchObject({ status: "retry_pending", error: "database gone" });
    expect(await prisma.group.count()).toBe(0);

    vi.setSystemTime(new Date(evening.getTime() + RETRY_AFTER_FAILURE_MS));
    expect((await cron().expect(200)).body.data.status).toBe("matched");
  });

  it("stays 200 while a run is really going on", async () => {
    await threeWaiting();
    const evening = taipei(9, 20, 0);
    await prisma.matchingRun.create({ data: { evening, trigger: "timer", startedAt: evening } });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(evening.getTime() + 60_000));
    expect((await cron().expect(200)).body.data.status).toBe("in_progress");
  });
});

describe("the admin page", () => {
  it("shows whether the last evening matching ran", async () => {
    await threeWaiting();
    await matchIfDue(undefined, { trigger: "startup", now: taipei(9, 21, 11) });
    const admin = await signInWithProfile("a00000001");
    const { lastEvening } = (await admin.get("/api/admin/overview").expect(200)).body.data;
    expect(lastEvening).toMatchObject({ evening: taipei(9, 20, 0).toISOString(), trigger: "startup", groupsFormed: 1, studentsMatched: 3, error: null });
    expect(lastEvening.finishedAt).not.toBeNull();
  });
});
