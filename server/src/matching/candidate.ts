// Turns a waiting request and its student's profile (as read from the database) into what the matching rules work with.
import type { Goal, LanguageKind, LanguageLevel, StudentType } from "@buju/shared";
import type { Candidate } from "./rules";

export type WaitingRequest = {
  id: number;
  friendUserId: number | null;
  createdAt: Date;
  user: {
    id: number;
    studentType: StudentType | null;
    goal: Goal | null;
    languages: { languageCode: string; kind: LanguageKind; level: LanguageLevel }[];
    interests: { interestId: number }[];
    blocking: { blockedId: number }[];
    blockedBy: { blockerId: number }[];
  };
};

/** Null for a student without a finished profile (cannot happen: joining a room needs one). */
export function toCandidate(request: WaitingRequest): Candidate | null {
  const { user } = request;
  if (!user.studentType) return null;
  const learning = user.languages.filter((l) => l.kind === "learning");
  return {
    requestId: request.id,
    userId: user.id,
    studentType: user.studentType,
    friendUserId: request.friendUserId,
    nativeLanguages: user.languages.filter((l) => l.kind === "native").map((l) => l.languageCode),
    learningLanguages: learning.map((l) => l.languageCode),
    learningLevels: Object.fromEntries(learning.map((l) => [l.languageCode, l.level])),
    goal: user.goal ?? undefined,
    interestIds: user.interests.map((i) => i.interestId),
    waitingSince: request.createdAt,
    avoidUserIds: [...user.blocking.map((b) => b.blockedId), ...user.blockedBy.map((b) => b.blockerId)],
  };
}
