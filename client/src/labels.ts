// The words shown for the fixed values, in English and Chinese.
import { LANGUAGES, LEARNING_GOALS, languageNameEn, type Goal, type LanguageLevel, type LearningGoal, type StudentType } from "@buju/shared";
import type { Lang } from "./i18n";

export const STUDENT_TYPE_LABEL: Record<StudentType, { en: string; zh: string }> = {
  local: { en: "Local student", zh: "本地生" },
  international: { en: "International student", zh: "國際學生" },
};

export const GOAL_LABEL: Record<Goal, { en: string; zh: string }> = {
  language_exchange: { en: "Language exchange", zh: "語言交換" },
  meet_friends: { en: "Meet friends", zh: "交朋友" },
  both: { en: "Both", zh: "都想" },
};

export const LEVEL_LABEL: Record<LanguageLevel, { en: string; zh: string }> = {
  beginner: { en: "Beginner", zh: "初學者" },
  elementary: { en: "Elementary", zh: "初級" },
  intermediate: { en: "Intermediate", zh: "中級" },
  upper_intermediate: { en: "Upper intermediate", zh: "中高級" },
  advanced: { en: "Advanced", zh: "高級" },
  fluent: { en: "Fluent", zh: "流利" },
  native: { en: "Native", zh: "母語" },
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

export function learningGoalName(code: LearningGoal, lang: Lang = "en"): string {
  const goal = LEARNING_GOALS.find((g) => g.code === code);
  return (lang === "zh" ? goal?.nameZh : goal?.nameEn) ?? code;
}

/** A language's name; one the student typed in ("Other…") is shown as typed. */
export function languageName(code: string, lang: Lang = "en"): string {
  if (lang === "zh") return LANGUAGES.find((l) => l.code === code)?.nameZh ?? languageNameEn(code);
  return languageNameEn(code);
}
