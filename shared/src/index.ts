// Everything the front end and the back end have to agree on lives here:
// the fixed lists, the rules for input (Zod schemas) and the shapes of the API answers.
// Both sides import this file, so a change here shows up as a type error on the other side.

import { z } from "zod";
import { containsSensitiveWord } from "./wordFilter";

export { containsSensitiveWord, filterText, type FilterResult } from "./wordFilter";

// ---------- fixed lists ----------

export const NTU_EMAIL_DOMAIN = "ntu.edu.tw";

/**
 * Languages a student can pick. The code is stored in the database (user_languages.language_code).
 * The first ones are shown right away; the rest behind "More languages". A language that is not
 * in the list can be typed in ("Other…"); it is stored as "custom:<name>".
 */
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
  // behind "More languages"
  { code: "yue", nameEn: "Cantonese", nameZh: "粵語" },
  { code: "hak", nameEn: "Hakka", nameZh: "客語" },
  { code: "ms", nameEn: "Malay", nameZh: "馬來文" },
  { code: "tl", nameEn: "Filipino / Tagalog", nameZh: "菲律賓文" },
  { code: "my", nameEn: "Burmese", nameZh: "緬甸文" },
  { code: "km", nameEn: "Khmer", nameZh: "高棉文" },
  { code: "mn", nameEn: "Mongolian", nameZh: "蒙古文" },
  { code: "hi", nameEn: "Hindi", nameZh: "印地文" },
  { code: "bn", nameEn: "Bengali", nameZh: "孟加拉文" },
  { code: "ur", nameEn: "Urdu", nameZh: "烏爾都文" },
  { code: "ar", nameEn: "Arabic", nameZh: "阿拉伯文" },
  { code: "fa", nameEn: "Persian", nameZh: "波斯文" },
  { code: "tr", nameEn: "Turkish", nameZh: "土耳其文" },
  { code: "ru", nameEn: "Russian", nameZh: "俄文" },
  { code: "uk", nameEn: "Ukrainian", nameZh: "烏克蘭文" },
  { code: "pl", nameEn: "Polish", nameZh: "波蘭文" },
  { code: "cs", nameEn: "Czech", nameZh: "捷克文" },
  { code: "it", nameEn: "Italian", nameZh: "義大利文" },
  { code: "pt", nameEn: "Portuguese", nameZh: "葡萄牙文" },
  { code: "nl", nameEn: "Dutch", nameZh: "荷蘭文" },
  { code: "sv", nameEn: "Swedish", nameZh: "瑞典文" },
  { code: "da", nameEn: "Danish", nameZh: "丹麥文" },
  { code: "fi", nameEn: "Finnish", nameZh: "芬蘭文" },
  { code: "el", nameEn: "Greek", nameZh: "希臘文" },
  { code: "sgn", nameEn: "Sign language", nameZh: "手語" },
] as const;

/** How many of LANGUAGES are shown before "More languages". */
export const MAIN_LANGUAGE_COUNT = 11;

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [string, ...string[]];

/** A language typed in by the student, stored as "custom:<name>". */
export const CUSTOM_LANGUAGE_PREFIX = "custom:";

export function customLanguageCode(name: string): string {
  return `${CUSTOM_LANGUAGE_PREFIX}${name.trim().replace(/\s+/g, " ")}`;
}

/** The English name of a language code, also for typed-in languages. */
export function languageNameEn(code: string): string {
  if (code.startsWith(CUSTOM_LANGUAGE_PREFIX)) return code.slice(CUSTOM_LANGUAGE_PREFIX.length);
  return LANGUAGES.find((l) => l.code === code)?.nameEn ?? code;
}

/** What a student wants from learning a language (several can be picked). */
export const LEARNING_GOALS = [
  { code: "conversation", nameEn: "Everyday conversation", nameZh: "日常對話" },
  { code: "friends", nameEn: "Making friends", nameZh: "交朋友" },
  { code: "travel", nameEn: "Travel", nameZh: "旅行" },
  { code: "study", nameEn: "Studies & exams", nameZh: "課業與考試" },
  { code: "work", nameEn: "Work & career", nameZh: "工作" },
  { code: "culture", nameEn: "Culture, films & music", nameZh: "文化與影音" },
  { code: "pronunciation", nameEn: "Better pronunciation", nameZh: "發音" },
  { code: "reading", nameEn: "Reading & writing", nameZh: "讀寫" },
] as const;
export const LEARNING_GOAL_CODES = LEARNING_GOALS.map((g) => g.code) as unknown as [LearningGoal, ...LearningGoal[]];
export type LearningGoal = (typeof LEARNING_GOALS)[number]["code"];

export const STUDENT_TYPES = ["local", "international"] as const;
export const GOALS = ["language_exchange", "meet_friends", "both"] as const;
export const LANGUAGE_KINDS = ["native", "learning"] as const;
/** Levels for a language being learned, from A1 to C2 of the European framework (CEFR). */
export const LEARNING_LEVELS = ["beginner", "elementary", "intermediate", "upper_intermediate", "advanced", "fluent"] as const;
export const LANGUAGE_LEVELS = [...LEARNING_LEVELS, "native"] as const;
export const ROOM_TYPES = ["language", "interest"] as const;

/** When the nightly matching runs (Taipei time). */
export const MATCHING_TIME = "20:00";
/** After this many evenings without a group, a waiting student is pointed to a busier room. */
export const NOTICE_AFTER_EVENINGS = 3;

/** How many times the matching has run since a request was made (the request is still waiting). */
export function eveningsWaited(createdAt: Date, now: Date = new Date()): number {
  const [hour, minute] = MATCHING_TIME.split(":").map(Number) as [number, number];
  const day = 24 * 60 * 60 * 1000;
  // Taipei is UTC+8 all year (no summer time), so the matching is at the same UTC time every day
  const matchingIntoUtcDay = ((hour - 8) * 60 + minute) * 60 * 1000;
  const runsUntil = (moment: Date) => Math.floor((moment.getTime() - matchingIntoUtcDay) / day);
  return Math.max(0, runsUntil(now) - runsUntil(createdAt));
}
/**
 * The most recent 20:00 in Taipei at or before `now`: the evening whose matching is due. Until it has run,
 * the server keeps trying (server/src/matching/evening.ts), for MATCHING_CATCH_UP_HOURS after it.
 */
export function lastMatchingMoment(now: Date = new Date()): Date {
  const [hour, minute] = MATCHING_TIME.split(":").map(Number) as [number, number];
  const day = 24 * 60 * 60 * 1000;
  const matchingIntoUtcDay = ((hour - 8) * 60 + minute) * 60 * 1000; // Taipei is UTC+8 all year
  return new Date(Math.floor((now.getTime() - matchingIntoUtcDay) / day) * day + matchingIntoUtcDay);
}
/**
 * A matching that did not run at 20:00 (the server was asleep or restarting, a timer failed) is made up as soon
 * as the server notices, but only until midnight; after that the students wait for the next evening.
 */
export const MATCHING_CATCH_UP_HOURS = 4;
/** Until this hour (Taipei) a student who is still up may read "tonight" as the night that is ending. */
export const NIGHT_ENDS_HOUR = 5;

export type NextMatching = {
  /** the word the screens use: "tonight", "tomorrow", or the name of the day */
  when: "tonight" | "tomorrow" | "weekday";
  /** the day of the next matching in Taipei: 0 = Sunday ... 6 = Saturday */
  weekday: number;
};

/**
 * When the next matching is, as the screens should say it:
 *   from 05:00 until the matching        "tonight"
 *   from the matching until midnight     "tomorrow"
 *   from midnight to 05:00               the name of the day ("on Saturday")
 */
export function nextMatching(now: Date = new Date()): NextMatching {
  const [hour, minute] = MATCHING_TIME.split(":").map(Number) as [number, number];
  // Taipei is UTC+8 all year, so its clock and calendar are those of UTC eight hours later
  const taipei = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const today = taipei.getUTCDay();
  const minutesIntoDay = taipei.getUTCHours() * 60 + taipei.getUTCMinutes();
  if (minutesIntoDay >= hour * 60 + minute) return { when: "tomorrow", weekday: (today + 1) % 7 };
  return { when: minutesIntoDay < NIGHT_ENDS_HOUR * 60 ? "weekday" : "tonight", weekday: today };
}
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

/**
 * Test accounts for trying BUJU without email: student ID z0000000N signs in with code "N".
 * They only work when the server allows them (never in production unless TEST_ACCOUNTS=on).
 * "z" plus zeros is not a real NTU student ID.
 */
export const TEST_ACCOUNTS = [
  { studentId: "z00000001", code: "1" },
  { studentId: "z00000002", code: "2" },
  { studentId: "z00000003", code: "3" },
] as const;

export function testAccountCode(studentId: string): string | null {
  return TEST_ACCOUNTS.find((a) => a.studentId === studentId)?.code ?? null;
}

/**
 * Placeholder internationals of the pilot (server/src/pilot/placeholders.ts): made-up international students
 * the team adds so that local students can be matched while too few international students take part.
 * Their student IDs are "z99ph" plus four digits, which no NTU student ID is. They cannot sign in, get no
 * email, and the pilot numbers count them apart.
 */
export const PLACEHOLDER_ID_PREFIX = "z99ph";
const PLACEHOLDER_ID = /^z99ph\d{4}$/;

export function isPlaceholderId(studentId: string): boolean {
  return PLACEHOLDER_ID.test(studentId);
}

export function isPlaceholderEmail(email: string): boolean {
  const domain = `@${NTU_EMAIL_DOMAIN}`;
  return email.endsWith(domain) && isPlaceholderId(email.slice(0, -domain.length));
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
    .regex(/^\d{1,6}$/, "The code has 6 digits"), // shorter only for the test accounts (TEST_ACCOUNTS)
});

const languageCode = z.union(
  [
    z.enum(LANGUAGE_CODES),
    z
      .string()
      .regex(/^custom:\S.{0,29}$/u, "Write the language with 1 to 30 characters")
      .refine((code) => !containsSensitiveWord(code), "Please leave out offensive words"),
  ],
  { error: "Unknown language" },
);

const languageEntry = z
  .object({
    code: languageCode,
    kind: z.enum(LANGUAGE_KINDS),
    level: z.enum(LANGUAGE_LEVELS),
    /** only for languages being learned: what the student wants from it */
    goals: z.array(z.enum(LEARNING_GOAL_CODES)).max(LEARNING_GOALS.length).optional().default([]),
  })
  .refine((l) => (l.kind === "native") === (l.level === "native"), {
    message: "A language you are learning needs a level, from beginner to fluent",
  })
  .transform((l) => ({ ...l, goals: l.kind === "native" ? [] : [...new Set(l.goals)] }));

/** PUT /api/me/profile. The whole profile is sent and saved in one step. */
export const profileInput = z.object({
  displayName: z
    .string({ error: "Choose a display name" })
    .trim()
    .min(2, "Choose a display name with at least 2 characters")
    .max(30, "A display name has at most 30 characters")
    .refine((name) => !containsSensitiveWord(name), "Choose another display name"),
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
  realName: z.string().trim().max(60).refine(isClean, "Please leave out offensive words").optional().default(""),
  homeCountry: z.string().trim().max(60).refine(isClean, "Please leave out offensive words").optional().default(""),
  showRealName: z.boolean().optional().default(false),
  showHomeCountry: z.boolean().optional().default(false),
});

function isClean(text: string): boolean {
  return !containsSensitiveWord(text);
}

/** POST /api/rooms/:id/requests */
export const joinRequestInput = z.object({
  friendStudentId: studentIdSchema.optional(),
});

export const MESSAGE_MAX_LENGTH = 1000;

/** POST /api/groups/:id/messages. Text only (no photos, no voice; report Table 3). */
export const messageInput = z.object({
  text: z
    .string({ error: "Write a message first" })
    .trim()
    .min(1, "Write a message first")
    .max(MESSAGE_MAX_LENGTH, `A message has at most ${MESSAGE_MAX_LENGTH} characters`),
});

// ---------- safety: report, block, administrator ----------

/** Why a student reports someone. Shown as choices in the report sheet. */
export const REPORT_REASONS = [
  { code: "harassment", nameEn: "Harassment or insults", nameZh: "騷擾或辱罵" },
  { code: "sexual", nameEn: "Unwanted sexual messages", nameZh: "性騷擾" },
  { code: "unsafe", nameEn: "Made me feel unsafe", nameZh: "讓我覺得不安全" },
  { code: "spam", nameEn: "Spam, ads or a scam", nameZh: "廣告、垃圾訊息或詐騙" },
  { code: "fake", nameEn: "Fake profile", nameZh: "假帳號" },
  { code: "other", nameEn: "Something else", nameZh: "其他" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["code"];
const REPORT_REASON_CODES = REPORT_REASONS.map((r) => r.code) as unknown as [ReportReason, ...ReportReason[]];

/** POST /api/reports. With messageId the report is about that message (and its sender). */
export const reportInput = z
  .object({
    userId: z.number({ error: "Say whom you report" }).int().positive(),
    messageId: z.number().int().positive().optional(),
    reason: z.enum(REPORT_REASON_CODES, { error: "Pick a reason" }),
    details: z.string().trim().max(500, "At most 500 characters").optional().default(""),
  })
  .refine((r) => r.reason !== "other" || r.details.length >= 5, {
    path: ["details"],
    message: "Tell us in a few words what happened",
  });

/** POST /api/blocks */
export const blockInput = z.object({ userId: z.number().int().positive() });

// Every admin decision can carry a note ("why"); it is kept in the admin log.
const adminNote = z.string().trim().max(300, "At most 300 characters").optional().default("");

/** PATCH /api/admin/reports/:id */
export const reportDecisionInput = z.object({ status: z.enum(["open", "reviewed", "dismissed"]), note: adminNote });
/** PATCH /api/admin/messages/:id */
export const messageModerationInput = z.object({ hidden: z.boolean(), note: adminNote });
/** PATCH /api/admin/users/:id */
export const suspensionInput = z.object({ suspended: z.boolean(), note: adminNote });
/** PATCH /api/admin/groups/:id */
export const groupDecisionInput = z.object({ status: z.enum(["active", "closed"]), note: adminNote });
/** POST /api/admin/rooms */
export const roomCreateInput = z.object({
  type: z.enum(ROOM_TYPES, { error: "Choose language or interest" }),
  nameEn: z.string().trim().min(2, "At least 2 characters").max(40, "At most 40 characters"),
  nameZh: z.string().trim().min(1, "Give the Chinese name").max(20, "At most 20 characters"),
});
/** PATCH /api/admin/rooms/:id */
export const roomSwitchInput = z.object({ active: z.boolean(), note: adminNote });
/** POST /api/admin/matching */
export const runMatchingInput = z.object({ note: adminNote });

export type ReportInput = z.input<typeof reportInput>;

// ---------- meetup plan: poll, "I'm in", after the date ----------

export const MEETUP_MAX_OPTIONS = 4;
/** How far ahead a meetup can be planned. */
export const MEETUP_MAX_DAYS_AHEAD = 60;

const meetupOption = z.object({
  startsAt: z.iso.datetime({ offset: true, error: "Pick a day and a time" }),
  place: z
    .string({ error: "Say where" })
    .trim()
    .min(2, "Say where, for example “Shilin night market, MRT exit 1”")
    .max(80, "At most 80 characters")
    .refine((t) => !containsSensitiveWord(t), "Please leave out offensive words"),
});

/** POST /api/groups/:id/meetups */
export const meetupInput = z.object({
  title: z
    .string({ error: "Give the plan a name" })
    .trim()
    .min(2, "Give the plan a name, for example “Night market on the weekend”")
    .max(60, "At most 60 characters")
    .refine((t) => !containsSensitiveWord(t), "Please leave out offensive words"),
  options: z
    .array(meetupOption, { error: "Add at least one option" })
    .min(1, "Add at least one option")
    .max(MEETUP_MAX_OPTIONS, `At most ${MEETUP_MAX_OPTIONS} options`),
});

/** PUT /api/meetups/:id/votes: the options that work for me (replaces my earlier votes) */
export const meetupVotesInput = z.object({ optionIds: z.array(z.number().int().positive()).max(MEETUP_MAX_OPTIONS) });
/** POST /api/meetups/:id/fix */
export const meetupFixInput = z.object({ optionId: z.number().int().positive() });
/** PUT /api/meetups/:id/response: "I'm in" before the date; "did we meet" and "would come again" after it */
export const meetupResponseInput = z
  .object({ going: z.boolean().optional(), met: z.boolean().optional(), wouldComeAgain: z.boolean().optional() })
  .refine((r) => r.going !== undefined || r.met !== undefined || r.wouldComeAgain !== undefined, "Nothing to save");

export type MeetupInput = z.input<typeof meetupInput>;
export type MeetupResponseInput = z.infer<typeof meetupResponseInput>;

export type LoginCodeInput = z.infer<typeof loginCodeInput>;
export type SessionInput = z.infer<typeof sessionInput>;
export type ProfileInput = z.input<typeof profileInput>;
export type JoinRequestInput = z.infer<typeof joinRequestInput>;
export type MessageInput = z.infer<typeof messageInput>;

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
  "not_admin", // 403
  "account_suspended", // 403
  "placeholder", // 403: a placeholder of the pilot tried to sign in
  "not_found", // 404
  "already_waiting", // 409
  "already_matched", // 409
  "wrong_phase", // 409: for example voting on a meetup that is already fixed
  "profile_incomplete", // 422
  "friend_not_found", // 422
  "invalid_target", // 422: reporting or blocking yourself, or someone you never shared a group with
  "too_many_attempts", // 429
  "code_recently_sent", // 429
  "server_error", // 500
  "mail_failed", // 502
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export type LanguageEntry = { code: string; kind: LanguageKind; level: LanguageLevel; goals: LearningGoal[] };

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
  /** may open the admin page (student ID listed in ADMIN_STUDENT_IDS) */
  isAdmin: boolean;
  /** true once everything the matching needs is filled in */
  profileComplete: boolean;
  missingFields: string[];
};

export type Interest = { id: number; nameEn: string; nameZh: string };

/** Another room with students waiting, offered after NOTICE_AFTER_EVENINGS evenings without a group. */
export type RoomSuggestion = { id: number; type: RoomType; nameEn: string; nameZh: string; waiting: number };

export type MyRequest = {
  id: number;
  status: "waiting";
  createdAt: string;
  friendStudentId: string | null;
  /** true once the friend waits in the same room and has named this student too (by accepting the invitation or by typing the ID); only then the two are kept together */
  friendConfirmed: boolean;
  /** true if the friend said no to the invitation; this student then takes part alone */
  friendDeclined: boolean;
  matchingAt: string;
  /** how many times the matching has run since the request was made */
  eveningsWaited: number;
  /** from the third evening on: the other room with the most students waiting, if there is one */
  tryRoom: RoomSuggestion | null;
};

export type Room = {
  id: number;
  type: RoomType;
  nameEn: string;
  nameZh: string;
  /** the signed-in student's open request in this room, if there is one */
  myRequest: MyRequest | null;
};

/**
 * GET /api/invitations: a student who waits in a room and named the signed-in student as the friend to bring.
 * `id` is the id of that student's request; accepting and declining take it. The student ID is shown, because
 * a display name is free text and only the student ID tells the invited student who really asks.
 */
export type Invitation = {
  id: number;
  from: { userId: number; displayName: string; studentId: string };
  room: { id: number; type: RoomType; nameEn: string; nameZh: string };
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
  /** the viewer has blocked this student */
  blockedByMe: boolean;
};

export type Group = {
  id: number;
  room: Omit<Room, "myRequest">;
  createdAt: string;
  members: PublicProfile[];
};

/** One chat message. `text` is already filtered; `filtered` says that the word filter changed it. */
export type ChatMessage = {
  id: number;
  groupId: number;
  sender: { userId: number; displayName: string };
  text: string;
  filtered: boolean;
  createdAt: string;
  isMine: boolean;
};

/** GET /api/groups/:id/messages: newest last. `hasOlder` says there is more to load with ?before=<first id>. */
export type MessagePage = { messages: ChatMessage[]; hasOlder: boolean };

/** Socket.IO events from the server. The client sends only "watch" / "unwatch" with a group id. */
export type ServerToClientEvents = {
  message: (message: Omit<ChatMessage, "isMine">) => void;
  /** something changed in a meetup plan of the group: load the plans again */
  meetup: (event: { groupId: number }) => void;
  /** an invitation to or from this student was made, answered or withdrawn: load invitations and requests again */
  invitations: () => void;
};
export type ClientToServerEvents = {
  watch: (groupId: number, done: (ok: boolean) => void) => void;
  unwatch: (groupId: number) => void;
};

export type BlockedUser = { userId: number; displayName: string; blockedAt: string };

/** One report as the administrator sees it. Student IDs are shown here, and only here. */
export type AdminReport = {
  id: number;
  reason: ReportReason;
  details: string;
  status: "open" | "reviewed" | "dismissed";
  createdAt: string;
  reporter: { userId: number; studentId: string; displayName: string };
  reported: {
    userId: number;
    studentId: string;
    displayName: string;
    suspended: boolean;
    /** all reports against this student, this one included */
    reportCount: number;
    /** how many students have blocked them */
    blockCount: number;
  };
  message: { id: number; text: string; hidden: boolean; createdAt: string } | null;
  group: { id: number; roomNameEn: string } | null;
};

export type AdminActionEntry = {
  id: number;
  admin: { userId: number; displayName: string; studentId: string };
  action: string;
  targetType: string;
  targetId: number | null;
  note: string;
  createdAt: string;
};

/** The numbers on the first admin tab. */
export type AdminOverview = {
  students: number;
  profilesComplete: number;
  newStudentsLast7Days: number;
  waitingNow: number;
  activeGroups: number;
  messagesLast7Days: number;
  openReports: number;
  suspended: number;
  blocks: number;
  rooms: { id: number; nameEn: string; active: boolean; waitingLocal: number; waitingInternational: number }[];
  recentActions: AdminActionEntry[];
  /** the last evening matching the server ran by itself (20:00, or made up later that evening), if any */
  lastEvening: EveningMatchingEntry | null;
};

export type EveningMatchingEntry = {
  /** the 20:00 this run was for, ISO */
  evening: string;
  startedAt: string;
  finishedAt: string | null;
  /** who started it: "timer", "startup", "cron" */
  trigger: string;
  groupsFormed: number;
  studentsMatched: number;
  error: string | null;
};

export type AdminStudent = {
  userId: number;
  studentId: string;
  displayName: string;
  studentType: StudentType | null;
  createdAt: string;
  suspended: boolean;
  isAdmin: boolean;
  reportCount: number;
  openReportCount: number;
  blockedByCount: number;
  groupCount: number;
  messageCount: number;
};

export type AdminGroup = {
  id: number;
  roomNameEn: string;
  status: "active" | "closed";
  createdAt: string;
  members: { userId: number; displayName: string; studentType: StudentType | null; left: boolean }[];
  messageCount: number;
  lastMessageAt: string | null;
  openReports: number;
};

export type AdminRoom = {
  id: number;
  type: RoomType;
  nameEn: string;
  nameZh: string;
  active: boolean;
  waiting: number;
  groups: number;
};

export type MatchingSummary = {
  room: string;
  waitingBefore: number;
  groupsFormed: number;
  studentsMatched: number;
  stillWaiting: number;
}[];

/**
 * voting:    members vote on the options
 * upcoming:  one option is fixed, the date is ahead; members say "I'm in" / "Can't come"
 * past:      the date has passed; members answer "did we meet?" and "would you come again?"
 * cancelled: the proposer called it off
 */
export type MeetupPhase = "voting" | "upcoming" | "past" | "cancelled";

export type MeetupOptionView = {
  id: number;
  startsAt: string;
  place: string;
  /** display names of the members this option works for */
  voters: string[];
  votedByMe: boolean;
};

export type MeetupView = {
  id: number;
  groupId: number;
  title: string;
  phase: MeetupPhase;
  createdAt: string;
  createdBy: { userId: number; displayName: string };
  /** the viewer proposed it: may fix an option or cancel */
  isMine: boolean;
  options: MeetupOptionView[];
  chosen: { startsAt: string; place: string } | null;
  /** one entry per current member */
  responses: {
    userId: number;
    displayName: string;
    going: boolean | null;
    met: boolean | null;
    wouldComeAgain: boolean | null;
  }[];
  myResponse: { going: boolean | null; met: boolean | null; wouldComeAgain: boolean | null };
};

/** GET /api/groups/:id/meetups: newest first. `canPlanNew` is false while a plan is voting or upcoming. */
export type MeetupList = { meetups: MeetupView[]; canPlanNew: boolean };
