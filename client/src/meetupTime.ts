// How BUJU writes the day and the time of a meetup: "Thu 3 Dec, 19:00" in English, "12月3日 週四 19:00" in Chinese.
// The words are written out here and not left to the phone, so a time reads the same on every phone, whatever
// language the phone itself is set to. A date field of the browser (<input type="datetime-local">) cannot do that:
// each phone draws it in its own way, and some show the bare value "2026-12-03T19:00".
// Everything here is in the time zone of the phone.
import { MEETUP_MAX_DAYS_AHEAD } from "@buju/shared";
import type { Lang } from "./i18n";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS_ZH = "日一二三四五六";
const pad = (n: number) => String(n).padStart(2, "0");

/** "Thu 3 Dec" or "12月3日 週四" */
export function dayLabel(date: Date, lang: Lang): string {
  if (lang === "zh") return `${date.getMonth() + 1}月${date.getDate()}日 週${WEEKDAYS_ZH[date.getDay()]}`;
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** "19:00": the 24-hour clock, in both languages */
export function timeLabel(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "Thu 3 Dec, 19:00" or "12月3日 週四 19:00" */
export function formatWhen(iso: string, lang: Lang = "en"): string {
  const date = new Date(iso);
  return `${dayLabel(date, lang)}${lang === "zh" ? " " : ", "}${timeLabel(date)}`;
}

/** The day `daysAhead` days from now as the value of the day list: "2026-12-03" */
export function dayValue(daysAhead: number, now = new Date()): string {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead);
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/** The days a meetup can be planned for: today and the days after it, as far ahead as the server accepts. */
export function dayChoices(lang: Lang, now = new Date()): { value: string; label: string }[] {
  return Array.from({ length: MEETUP_MAX_DAYS_AHEAD }, (_, i) => ({
    value: dayValue(i, now),
    label: dayLabel(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), lang),
  }));
}

/** Every quarter of an hour of a day, "00:00" to "23:45" */
export const TIME_CHOICES: readonly string[] = Array.from({ length: 96 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`);

/** The moment a picked day ("2026-12-03") and time ("19:00") stand for, as the server stores it. */
export function toIso(day: string, time: string): string {
  const [year, month, date] = day.split("-").map(Number);
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(year!, month! - 1, date!, hours!, minutes!).toISOString();
}
