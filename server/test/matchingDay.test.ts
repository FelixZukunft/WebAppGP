// "Tonight", "tomorrow" or "on Saturday": the screens name the evening of the next matching (20:00 in Taipei).
import { nextMatching } from "@buju/shared";
import { describe, expect, it } from "vitest";

/** A moment given in Taipei time (UTC+8, all year). 27 November 2026 is a Friday. */
function taipei(day: number, hour: number, minute: number): Date {
  return new Date(Date.UTC(2026, 10, day, hour - 8, minute));
}
const FRIDAY = 5;
const SATURDAY = 6;
const SUNDAY = 0;

describe("which evening the next matching is", () => {
  it("is tonight from the early morning until one minute before the matching", () => {
    expect(nextMatching(taipei(27, 5, 0))).toEqual({ when: "tonight", weekday: FRIDAY });
    expect(nextMatching(taipei(27, 15, 0))).toEqual({ when: "tonight", weekday: FRIDAY });
    expect(nextMatching(taipei(27, 19, 59))).toEqual({ when: "tonight", weekday: FRIDAY });
  });

  it("is tomorrow from 20:00 on, when today's matching has run", () => {
    expect(nextMatching(taipei(27, 20, 0))).toEqual({ when: "tomorrow", weekday: SATURDAY });
    expect(nextMatching(taipei(27, 23, 39))).toEqual({ when: "tomorrow", weekday: SATURDAY });
  });

  it("is named by its day between midnight and 05:00, when 'tonight' could mean the night that is ending", () => {
    expect(nextMatching(taipei(28, 0, 5))).toEqual({ when: "weekday", weekday: SATURDAY });
    expect(nextMatching(taipei(28, 4, 59))).toEqual({ when: "weekday", weekday: SATURDAY });
    expect(nextMatching(taipei(28, 5, 0))).toEqual({ when: "tonight", weekday: SATURDAY });
  });

  it("goes from Saturday to Sunday at the end of the week", () => {
    expect(nextMatching(taipei(28, 21, 0))).toEqual({ when: "tomorrow", weekday: SUNDAY });
    expect(nextMatching(taipei(29, 1, 0))).toEqual({ when: "weekday", weekday: SUNDAY });
  });
});
