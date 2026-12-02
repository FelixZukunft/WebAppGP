// The only data we prepare in advance: the interests and the starter rooms.
// (The list of languages is a fixed list in shared/src/index.ts.)
// Running this twice changes nothing, because every row is matched by its English name.
import type { PrismaClient } from "./generated/prisma/client";

export const INTERESTS = [
  { nameEn: "Food & night markets", nameZh: "美食與夜市" },
  { nameEn: "Coffee & tea", nameZh: "咖啡與茶" },
  { nameEn: "Hiking", nameZh: "爬山" },
  { nameEn: "Sports", nameZh: "運動" },
  { nameEn: "Music", nameZh: "音樂" },
  { nameEn: "Movies & series", nameZh: "電影與影集" },
  { nameEn: "Games", nameZh: "遊戲" },
  { nameEn: "Travel", nameZh: "旅行" },
  { nameEn: "Photography", nameZh: "攝影" },
  { nameEn: "Art & museums", nameZh: "藝術與博物館" },
  { nameEn: "Reading", nameZh: "閱讀" },
  { nameEn: "Cooking", nameZh: "料理" },
];

export const ROOMS = [
  { type: "language", nameEn: "Mandarin–English", nameZh: "中文–英文" },
  { type: "language", nameEn: "Mandarin–Japanese", nameZh: "中文–日文" },
  { type: "language", nameEn: "Mandarin–Korean", nameZh: "中文–韓文" },
  // added 2 Dec 2026: many local students want to learn these four too
  { type: "language", nameEn: "Mandarin–Spanish", nameZh: "中文–西班牙文" },
  { type: "language", nameEn: "Mandarin–French", nameZh: "中文–法文" },
  { type: "language", nameEn: "Mandarin–Italian", nameZh: "中文–義大利文" },
  { type: "language", nameEn: "Mandarin–German", nameZh: "中文–德文" },
  { type: "interest", nameEn: "Night market", nameZh: "夜市" },
  { type: "interest", nameEn: "Beach", nameZh: "海邊" },
  { type: "interest", nameEn: "Campus", nameZh: "校園" },
  { type: "interest", nameEn: "Café", nameZh: "咖啡廳" },
] as const;

export async function seedBaseData(prisma: PrismaClient): Promise<void> {
  for (const interest of INTERESTS) {
    await prisma.interest.upsert({ where: { nameEn: interest.nameEn }, update: interest, create: interest });
  }
  for (const [index, room] of ROOMS.entries()) {
    // runs on every deploy: it must not switch a room on again that an admin switched off
    const data = { ...room, sortOrder: index };
    await prisma.room.upsert({ where: { nameEn: room.nameEn }, update: data, create: data });
  }
}
