// The words shown for the fixed values. One place, so a later English/Chinese switch only touches this file.
import { LEARNING_GOALS, languageNameEn, type Goal, type LanguageLevel, type LearningGoal, type StudentType } from "@buju/shared";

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
  elementary: "Elementary",
  intermediate: "Intermediate",
  upper_intermediate: "Upper intermediate",
  advanced: "Advanced",
  fluent: "Fluent",
  native: "Native",
};

/** The level in the European framework (CEFR), which many international students know from school. */
export const LEVEL_CEFR: Record<LanguageLevel, string> = {
  beginner: "A1",
  elementary: "A2",
  intermediate: "B1",
  upper_intermediate: "B2",
  advanced: "C1",
  fluent: "C2",
  native: "",
};

export function learningGoalName(code: LearningGoal): string {
  return LEARNING_GOALS.find((g) => g.code === code)?.nameEn ?? code;
}

export function languageName(code: string): string {
  return languageNameEn(code);
}
