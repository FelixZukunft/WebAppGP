// The words shown for the fixed values. One place, so a later English/Chinese switch only touches this file.
import { LANGUAGES, type Goal, type LanguageLevel, type StudentType } from "@buju/shared";

export const STUDENT_TYPE_LABEL: Record<StudentType, { en: string; zh: string }> = {
  local: { en: "Local student", zh: "本地生" },
  international: { en: "International student", zh: "國際學生" },
};

export const GOAL_LABEL: Record<Goal, { en: string; zh: string }> = {
  language_exchange: { en: "Language exchange", zh: "語言交換" },
  meet_friends: { en: "Meet friends", zh: "交朋友" },
  both: { en: "Both", zh: "都想" },
};

export const LEVEL_LABEL: Record<LanguageLevel, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
  native: "Native",
};

export function languageName(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.nameEn ?? code;
}
