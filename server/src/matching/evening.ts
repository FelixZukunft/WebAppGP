// The evening matching at 20:00 (Taipei), made reliable.
//
// On Render's free plan the server sleeps after 15 minutes without visitors, and a sleeping server has no timer.
// That is how the matching of 9 Dec 2026 was missed: the server slept from 16:34 to 21:11 and nothing woke it at 20:00.
// So the matching no longer depends on one timer firing at the right second:
//
//   - every evening has one row in matching_runs, taken before its matching starts; whoever comes first
//     (the server's own check every 30 seconds, the check when the server starts, cron-job.org, GitHub) runs it,
//     everyone after that only learns that it ran. No evening is ever matched twice.
//   - a missed 20:00 is made up as soon as the server notices: when it wakes up for the next visitor,
//     the next timer call, or the next check. Until midnight (MATCHING_CATCH_UP_HOURS); later the students wait
//     for the next evening, as the screens say.
//   - a run that failed is tried again after RETRY_AFTER_FAILURE_MS; one that hung (the server died during it)
//     after STALE_AFTER_MS.
import { MATCHING_CATCH_UP_HOURS, lastMatchingMoment } from "@buju/shared";
import { isUniqueViolation, prisma } from "../db";
import type { GroupNotifier } from "./notify";
import { MatchingError, runMatching, type RoomSummary } from "./run";

const HOUR = 60 * 60 * 1000;
export const RETRY_AFTER_FAILURE_MS = 2 * 60 * 1000;
export const STALE_AFTER_MS = 10 * 60 * 1000;

export type EveningTrigger = "timer" | "startup" | "cron";

export type EveningOutcome =
  /** before 20:00, or after midnight: nothing to do */
  | { status: "not_due"; evening: string }
  /** this run formed the evening's groups */
  | { status: "matched"; evening: string; rooms: RoomSummary[] }
  /** the evening was matched before (by another timer, or earlier) */
  | { status: "already_matched"; evening: string }
  /** another call is matching this evening right now */
  | { status: "in_progress"; evening: string }
  /** this run failed; it is tried again */
  | { status: "failed"; evening: string; error: string }
  /** an earlier run this evening failed and waits for its retry (RETRY_AFTER_FAILURE_MS) */
  | { status: "retry_pending"; evening: string; error: string };

/** Runs tonight's matching if it is due and has not run yet. Safe to call as often as one likes. */
export async function matchIfDue(
  notify: GroupNotifier | undefined,
  { trigger, now = new Date() }: { trigger: EveningTrigger; now?: Date },
): Promise<EveningOutcome> {
  const eveningAt = lastMatchingMoment(now);
  const evening = eveningAt.toISOString();
  if (now.getTime() - eveningAt.getTime() >= MATCHING_CATCH_UP_HOURS * HOUR) return { status: "not_due", evening };

  const claim = await claimEvening(eveningAt, trigger, now);
  if (typeof claim === "object") return { ...claim, evening };
  if (claim !== "claimed") return { status: claim, evening };

  try {
    const rooms = await runMatching(notify);
    await prisma.matchingRun.update({ where: { evening: eveningAt }, data: { finishedAt: new Date(), summary: rooms, error: null } });
    return { status: "matched", evening, rooms };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.matchingRun
      .update({
        where: { evening: eveningAt },
        data: { error: message, ...(error instanceof MatchingError ? { summary: error.summaries } : {}) },
      })
      .catch((saveError: unknown) => console.error("[matching] could not save the failure", saveError));
    return { status: "failed", evening, error: message };
  }
}

/** Takes the evening's row. Only one caller can: the row is unique per evening, and taking it over needs the old start time. */
async function claimEvening(
  evening: Date,
  trigger: EveningTrigger,
  now: Date,
): Promise<"claimed" | "already_matched" | "in_progress" | { status: "retry_pending"; error: string }> {
  try {
    await prisma.matchingRun.create({ data: { evening, trigger, startedAt: now } });
    return "claimed";
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }
  const row = await prisma.matchingRun.findUniqueOrThrow({ where: { evening } });
  if (row.finishedAt) return "already_matched";
  const since = now.getTime() - row.startedAt.getTime();
  const retry = row.error !== null ? since >= RETRY_AFTER_FAILURE_MS : since >= STALE_AFTER_MS;
  if (!retry) return row.error !== null ? { status: "retry_pending", error: row.error } : "in_progress";
  const { count } = await prisma.matchingRun.updateMany({
    where: { evening, startedAt: row.startedAt, finishedAt: null },
    data: { trigger, startedAt: now, attempts: { increment: 1 }, error: null },
  });
  return count === 1 ? "claimed" : "in_progress";
}

/** One line for the server log. */
export function describeOutcome(outcome: EveningOutcome): string {
  switch (outcome.status) {
    case "matched": {
      const groups = outcome.rooms.reduce((sum, room) => sum + room.groupsFormed, 0);
      return `evening ${outcome.evening} matched: ${groups} group(s) ${JSON.stringify(outcome.rooms)}`;
    }
    case "failed":
      return `evening ${outcome.evening} FAILED, will try again: ${outcome.error}`;
    case "retry_pending":
      return `evening ${outcome.evening} failed so far, the next try comes shortly: ${outcome.error}`;
    default:
      return `evening ${outcome.evening}: ${outcome.status}`;
  }
}

/**
 * The server's own clock: checks right after it starts (a server woken after 20:00 makes up the evening at once)
 * and then every 30 seconds. Returns a function that stops it.
 */
export function startEveningClock(notify: GroupNotifier | undefined, everyMs = 30_000): () => void {
  let busy = false;
  const check = async (trigger: EveningTrigger) => {
    if (busy) return;
    busy = true;
    try {
      const outcome = await matchIfDue(notify, { trigger });
      // quiet while nothing happens; the start says once what it found, so the log shows the clock is running
      if (trigger === "startup" || outcome.status === "matched" || outcome.status === "failed") {
        const line = `[matching] ${describeOutcome(outcome)}`;
        if (outcome.status === "failed") console.error(line);
        else console.log(line);
      }
    } catch (error) {
      console.error("[matching] the evening check failed", error);
    } finally {
      busy = false;
    }
  };
  void check("startup");
  const timer = setInterval(() => void check("timer"), everyMs);
  return () => clearInterval(timer);
}
