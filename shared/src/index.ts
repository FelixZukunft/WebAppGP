// Everything the front end and the back end have to agree on lives here:
// the fixed lists, the rules for input (Zod schemas) and the shapes of the API answers.
// Both sides import this file, so a change here shows up as a type error on the other side.

import { z } from "zod";

// ---------- fixed lists ----------

export const NTU_EMAIL_DOMAIN = "ntu.edu.tw";

/** Languages a student can pick. The code is stored in the database (user_languages.language_code). */
export const LANGUAGES = [
  { code: "zh", nameEn: "Mandarin", nameZh: "中文" },
  { code: "nan", nameEn: "Taiwanese", nameZh: "台語" },
  { code: "en", nameEn: "English", nameZh: "英文" },
  { code: "ja", nameEn: "Japanese", nameZh: "日文" },
  { code: "ko", nameEn: "Korean", nameZh: "韓文" },
  { code: "de", nameEn: "German", nameZh: "德文" },
  { code: "fr", nameEn: "French", nameZh: "法文" },
  { code: "es", nameEn: "Spanish", nameZh: "西班牙文" },
  { code: "vi", nameEn: "Vietnamese", nameZh: "越南文" },
  { code: "id", nameEn: "Indonesian", nameZh: "印尼文" },
  { code: "th", nameEn: "Thai", nameZh: "泰文" },
] as const;

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [string, ...string[]];

export const STUDENT_TYPES = ["local", "international"] as const;
export const GOALS = ["language_exchange", "meet_friends", "both"] as const;
export const LANGUAGE_KINDS = ["native", "learning"] as const;
export const LEARNING_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export const LANGUAGE_LEVELS = [...LEARNING_LEVELS, "native"] as const;
export const ROOM_TYPES = ["language", "interest"] as const;

/** When the nightly matching runs (Taipei time). */
export const MATCHING_TIME = "20:00";
export const GROUP_MIN_SIZE = 3;
export const GROUP_MAX_SIZE = 6;

export type StudentType = (typeof STUDENT_TYPES)[number];
export type Goal = (typeof GOALS)[number];
export type LanguageKind = (typeof LANGUAGE_KINDS)[number];
export type LanguageLevel = (typeof LANGUAGE_LEVELS)[number];
export type RoomType = (typeof ROOM_TYPES)[number];

// ---------- input rules ----------

/** An NTU student ID: one letter, two digits for the year, six more letters or digits. */
export const studentIdSchema = z
  .string({ error: "Enter your NTU student ID" })
  .trim()
  .toLowerCase()
  .regex(/^[a-z]\d{2}[a-z0-9]{6}$/, "A student ID looks like b12345678");

export function emailForStudentId(studentId: string): string {
  return `${studentId}@${NTU_EMAIL_DOMAIN}`;
}

export function studentIdFromEmail(email: string): string {
  return email.split("@")[0] ?? email;
}

/** POST /api/login-codes */
export const loginCodeInput = z.object({ studentId: studentIdSchema });

/** POST /api/session */
export const sessionInput = z.object({
  studentId: studentIdSchema,
  code: z
    .string({ error: "Enter the 6-digit code" })
    .trim()
    .regex(/^\d{6}$/, "The code has 6 digits"),
});

const languageEntry = z
  .object({
    code: z.enum(LANGUAGE_CODES, { error: "Unknown language" }),
    kind: z.enum(LANGUAGE_KINDS),
    level: z.enum(LANGUAGE_LEVELS),
  })
  .refine((l) => (l.kind === "native") === (l.level === "native"), {
    message: "A language you are learning needs a level: beginner, intermediate or advanced",
  });

/** PUT /api/me/profile. The whole profile is sent and saved in one step. */
export const profileInput = z.object({
  displayName: z
    .string({ error: "Choose a display name" })
    .trim()
    .min(2, "Choose a display name with at least 2 characters")
    .max(30, "A display name has at most 30 characters"),
  studentType: z.enum(STUDENT_TYPES, { error: "Say whether you are a local or an international student" }),
  goal: z.enum(GOALS, { error: "Choose what you are looking for" }),
  languages: z
    .array(languageEntry, { error: "Add at least one native language" })
    .max(8, "At most 8 languages")
    .refine((list) => list.some((l) => l.kind === "native"), "Add at least one native language")
    .refine((list) => new Set(list.map((l) => l.code)).size === list.length, "Each language can be listed once"),
  interestIds: z
    .array(z.number().int().positive(), { error: "Pick at least one interest" })
    .min(1, "Pick at least one interest")
    .max(10, "Pick at most 10 interests")
    .refine((ids) => new Set(ids).size === ids.length, "Each interest can be picked once"),
  realName: z.string().trim().max(60).optional().default(""),
  homeCountry: z.string().trim().max(60).optional().default(""),
  showRealName: z.boolean().optional().default(false),
  showHomeCountry: z.boolean().optional().default(false),
});

/** POST /api/rooms/:id/requests */
export const joinRequestInput = z.object({
  friendStudentId: studentIdSchema.optional(),
});

export type LoginCodeInput = z.infer<typeof loginCodeInput>;
export type SessionInput = z.infer<typeof sessionInput>;
export type ProfileInput = z.input<typeof profileInput>;
export type JoinRequestInput = z.infer<typeof joinRequestInput>;

// ---------- shapes of the API answers ----------

/** Every successful answer is { data: ... }. */
export type ApiSuccess<T> = { data: T };

/** Every failed answer is { error: { code, message } }; `fields` names the inputs that were wrong. */
export type ApiFailure = {
  error: { code: ErrorCode; message: string; fields?: Record<string, string> };
};

export const ERROR_CODES = [
  "validation_failed", // 400
  "not_signed_in", // 401
  "invalid_code", // 401
  "code_expired", // 401
  "not_a_member", // 403
  "not_found", // 404
  "already_waiting", // 409
  "already_matched", // 409
  "profile_incomplete", // 422
  "friend_not_found", // 422
  "too_many_attempts", // 429
  "code_recently_sent", // 429
  "server_error", // 500
  "mail_failed", // 502
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export type LanguageEntry = { code: string; kind: LanguageKind; level: LanguageLevel };

export type Me = {
  id: number;
  studentId: string;
  email: string;
  displayName: string | null;
  studentType: StudentType | null;
  goal: Goal | null;
  realName: string;
  homeCountry: string;
  showRealName: boolean;
  showHomeCountry: boolean;
  languages: LanguageEntry[];
  interestIds: number[];
  /** true once everything the matching needs is filled in */
  profileComplete: boolean;
  missingFields: string[];
};

export type Interest = { id: number; nameEn: string; nameZh: string };

export type MyRequest = {
  id: number;
  status: "waiting";
  createdAt: string;
  friendStudentId: string | null;
  matchingAt: string;
};

export type Room = {
  id: number;
  type: RoomType;
  nameEn: string;
  nameZh: string;
  /** the signed-in student's open request in this room, if there is one */
  myRequest: MyRequest | null;
};

export type Options = {
  languages: { code: string; nameEn: string; nameZh: string }[];
  interests: Interest[];
  rooms: Omit<Room, "myRequest">[];
};

/** What other group members may see of a student: only public fields. */
export type PublicProfile = {
  userId: number;
  displayName: string;
  studentType: StudentType;
  languages: LanguageEntry[];
  interests: Interest[];
  realName: string | null;
  homeCountry: string | null;
  isMe: boolean;
};

export type Group = {
  id: number;
  room: Omit<Room, "myRequest">;
  createdAt: string;
  members: PublicProfile[];
};
