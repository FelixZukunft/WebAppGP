// Creates the three test accounts with finished profiles and puts them into one group,
// so the group page and the chat can be tried right away:
//   npm run db:test-accounts
// Sign in with z00000001 / code 1, z00000002 / code 2, z00000003 / code 3 (only while developing).
// Running it again resets their profiles and gives them a fresh group; nobody else is touched.
import { emailForStudentId, type LearningGoal } from "@buju/shared";
import { prisma } from "./db";
import { env } from "./env";
import type { LanguageLevel, StudentType } from "./generated/prisma/enums";

type Account = {
  studentId: string;
  displayName: string;
  studentType: StudentType;
  homeCountry: string;
  languages: { code: string; kind: "native" | "learning"; level: LanguageLevel; goals?: LearningGoal[] }[];
  interests: string[];
};

const ACCOUNTS: Account[] = [
  {
    studentId: "z00000001",
    displayName: "Ming (test)",
    studentType: "local",
    homeCountry: "Taiwan",
    languages: [
      { code: "zh", kind: "native", level: "native" },
      { code: "nan", kind: "native", level: "native" },
      { code: "en", kind: "learning", level: "upper_intermediate", goals: ["conversation", "work"] },
    ],
    interests: ["Food & night markets", "Hiking", "Music"],
  },
  {
    studentId: "z00000002",
    displayName: "Alex (test)",
    studentType: "international",
    homeCountry: "Canada",
    languages: [
      { code: "en", kind: "native", level: "native" },
      { code: "zh", kind: "learning", level: "elementary", goals: ["conversation", "friends", "travel"] },
    ],
    interests: ["Food & night markets", "Photography", "Travel"],
  },
  {
    studentId: "z00000003",
    displayName: "Lena (test)",
    studentType: "international",
    homeCountry: "Germany",
    languages: [
      { code: "de", kind: "native", level: "native" },
      { code: "zh", kind: "learning", level: "beginner", goals: ["friends", "culture"] },
      { code: "custom:Taiwanese Sign Language", kind: "learning", level: "beginner", goals: ["pronunciation"] },
    ],
    interests: ["Coffee & tea", "Art & museums", "Food & night markets"],
  },
];

if (!env.testAccounts) {
  console.error("Test accounts are switched off (production, or TEST_ACCOUNTS=off). Nothing was created.");
  process.exit(1);
}

const userIds: number[] = [];
for (const account of ACCOUNTS) {
  const email = emailForStudentId(account.studentId);
  const interests = await prisma.interest.findMany({ where: { nameEn: { in: account.interests } } });
  const profile = {
    displayName: account.displayName,
    studentType: account.studentType,
    goal: "both" as const,
    homeCountry: account.homeCountry,
    showHomeCountry: true,
  };
  const user = await prisma.user.upsert({ where: { email }, update: profile, create: { email, ...profile } });
  await prisma.userLanguage.deleteMany({ where: { userId: user.id } });
  await prisma.userLanguage.createMany({
    data: account.languages.map((l) => ({ userId: user.id, languageCode: l.code, kind: l.kind, level: l.level, goals: l.goals ?? [] })),
  });
  await prisma.userInterest.deleteMany({ where: { userId: user.id } });
  await prisma.userInterest.createMany({ data: interests.map((i) => ({ userId: user.id, interestId: i.id })) });
  userIds.push(user.id);
}

// close their earlier test groups, then one fresh group in the night market room
await prisma.group.updateMany({
  where: { status: "active", members: { some: { userId: { in: userIds } } }, NOT: { members: { some: { userId: { notIn: userIds } } } } },
  data: { status: "closed" },
});
const room = await prisma.room.findUniqueOrThrow({ where: { nameEn: "Night market" } });
const group = await prisma.group.create({ data: { roomId: room.id, members: { create: userIds.map((userId) => ({ userId })) } } });

console.log(`Test accounts ready, together in group ${group.id} (Night market):`);
for (const [i, account] of ACCOUNTS.entries()) console.log(`  ${account.studentId}  code ${i + 1}  ${account.displayName}`);
await prisma.$disconnect();
