// The signed-in student's own profile: GET /me, PUT /me/profile, and GET /options for the pick lists.
import { LANGUAGES, profileInput } from "@buju/shared";
import { Router } from "express";
import { prisma } from "../db";
import { HttpError, parseInput, sendData } from "../http";
import { loadMe } from "../profile";

export function meRoutes(): Router {
  const router = Router();

  router.get("/me", async (_req, res) => {
    sendData(res, await loadMe(res.locals.userId));
  });

  // Saves the whole profile in one step. Either everything is saved or nothing (one transaction),
  // so a half-saved profile cannot happen.
  router.put("/me/profile", async (req, res) => {
    const userId: number = res.locals.userId;
    const input = parseInput(profileInput, req.body);

    const knownInterests = await prisma.interest.count({ where: { id: { in: input.interestIds } } });
    if (knownInterests !== input.interestIds.length) {
      const message = "One of the interests does not exist";
      throw new HttpError(400, "validation_failed", `interestIds: ${message}`, { interestIds: message });
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          displayName: input.displayName,
          studentType: input.studentType,
          goal: input.goal,
          realName: input.realName,
          homeCountry: input.homeCountry,
          showRealName: input.showRealName,
          showHomeCountry: input.showHomeCountry,
        },
      }),
      prisma.userLanguage.deleteMany({ where: { userId } }),
      prisma.userLanguage.createMany({
        data: input.languages.map((l) => ({ userId, languageCode: l.code, kind: l.kind, level: l.level, goals: l.goals })),
      }),
      prisma.userInterest.deleteMany({ where: { userId } }),
      prisma.userInterest.createMany({ data: input.interestIds.map((interestId) => ({ userId, interestId })) }),
    ]);

    sendData(res, await loadMe(userId));
  });

  // The lists the profile and filter screens pick from.
  router.get("/options", async (_req, res) => {
    const [interests, rooms] = await Promise.all([
      prisma.interest.findMany({ orderBy: { id: "asc" } }),
      prisma.room.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    ]);
    sendData(res, {
      languages: LANGUAGES,
      interests,
      rooms: rooms.map((r) => ({ id: r.id, type: r.type, nameEn: r.nameEn, nameZh: r.nameZh })),
    });
  });

  return router;
}
