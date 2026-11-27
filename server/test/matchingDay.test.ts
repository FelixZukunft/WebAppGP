// "Tonight" or "tomorrow": the screens name the day of the next matching, so they need to know
// whether today's 20:00 (Taipei) is still ahead.
import { matchingIsTonight } from "@buju/shared";
import { describe, expect, it } from "vitest";

/** A moment given in Taipei time (UTC+8, all year). */
function taipei(day: number, hour: number, minute: number): Date {
  return new Date(Date.UTC(2026, 10, day, hour - 8, minute));
}

describe("which evening the next matching is", () => {
  it("is tonight in the morning and in the afternoon", () => {
    expect(matchingIsTonight(taipei(27, 0, 10))).toBe(true);
    expect(matchingIsTonight(taipei(27, 7, 59))).toBe(true);
    expect(matchingIsTonight(taipei(27, 15, 0))).toBe(true);
  });

  it("is tonight up to one minute before the matching", () => {
    expect(matchingIsTonight(taipei(27, 19, 59))).toBe(true);
  });

  it("is tomorrow from 20:00 on, when today's matching has run", () => {
    expect(matchingIsTonight(taipei(27, 20, 0))).toBe(false);
    expect(matchingIsTonight(taipei(27, 23, 39))).toBe(false);
  });

  it("is tonight again after midnight", () => {
    expect(matchingIsTonight(taipei(28, 0, 0))).toBe(true);
  });
});
