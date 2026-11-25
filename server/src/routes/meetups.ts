// The meetup plan of a group (report Table 2): propose options, vote, fix one, say "I'm in",
// and after the date answer "did we meet?" and "would you come again?".
//
//   GET  /groups/:id/meetups      all plans of the group, newest first
//   POST /groups/:id/meetups      propose a plan with 1 to 4 options
//   PUT  /meetups/:id/votes       the options that work for me
//   POST /meetups/:id/fix         the proposer fixes one option
//   POST /meetups/:id/cancel      the proposer calls it off
//   PUT  /meetups/:id/response    going / met / wouldComeAgain
//
// Every change is pushed live to the group ("meetup" event), so open chats load the plan again.
import {
  MEETUP_MAX_DAYS_AHEAD,
  meetupFixInput,
  meetupInput,
  meetupResponseInput,
  meetupVotesInput,
  type MeetupList,
  type MeetupPhase,
  type MeetupView,
} from "@buju/shared";
import { Router } from "express";
import { prisma } from "../db";
import { requireMember } from "../groups";
import { HttpError, parseId, parseInput, sendData } from "../http";
import { publishMeetupChange } from "../realtime";

const meetupInclude = {
  createdBy: { select: { id: true, displayName: true } },
  options: {
    orderBy: { startsAt: "asc" },
    include: { votes: { include: { user: { select: { id: true, displayName: true } } } } },
  },
  chosen: true,
  responses: true,
} as const;

type MeetupRow = NonNullable<Awaited<ReturnType<typeof findMeetup>>>;

function findMeetup(id: number) {
  return prisma.meetup.findUnique({ where: { id }, include: meetupInclude });
}

function phaseOf(meetup: { status: string; chosen: { startsAt: Date } | null }, now = new Date()): MeetupPhase {
  if (meetup.status === "cancelled") return "cancelled";
  if (meetup.status === "voting" || !meetup.chosen) return "voting";
  return meetup.chosen.startsAt > now ? "upcoming" : "past";
}

function toView(meetup: MeetupRow, viewerId: number, members: { id: number; displayName: string | null }[]): MeetupView {
  const responseOf = (userId: number) => meetup.responses.find((r) => r.userId === userId);
  const answer = (userId: number) => {
    const r = responseOf(userId);
    return { going: r?.going ?? null, met: r?.met ?? null, wouldComeAgain: r?.wouldComeAgain ?? null };
  };
  return {
    id: meetup.id,
    groupId: meetup.groupId,
    title: meetup.title,
    phase: phaseOf(meetup),
    createdAt: meetup.createdAt.toISOString(),
    createdBy: { userId: meetup.createdBy.id, displayName: meetup.createdBy.displayName ?? "Student" },
    isMine: meetup.createdById === viewerId,
    options: meetup.options.map((option) => ({
      id: option.id,
      startsAt: option.startsAt.toISOString(),
      place: option.place,
      voters: option.votes.map((v) => v.user.displayName ?? "Student"),
      votedByMe: option.votes.some((v) => v.userId === viewerId),
    })),
    chosen: meetup.chosen ? { startsAt: meetup.chosen.startsAt.toISOString(), place: meetup.chosen.place } : null,
    // the group sees who is coming; "did we meet" and "would come again" stay private (own answer only)
    responses: members.map((m) => {
      const a = answer(m.id);
      const own = m.id === viewerId;
      return {
        userId: m.id,
        displayName: m.displayName ?? "Student",
        going: a.going,
        met: own ? a.met : null,
        wouldComeAgain: own ? a.wouldComeAgain : null,
      };
    }),
    myResponse: answer(viewerId),
  };
}

async function currentMembers(groupId: number) {
  const rows = await prisma.groupMember.findMany({
    where: { groupId, leftAt: null },
    orderBy: { userId: "asc" },
    include: { user: { select: { id: true, displayName: true } } },
  });
  return rows.map((row) => row.user);
}

/** Loads a meetup and checks that the student is a member of its group. */
async function meetupForMember(id: number, userId: number): Promise<MeetupRow> {
  const meetup = await findMeetup(id);
  if (!meetup) throw new HttpError(404, "not_found", "This meetup plan does not exist");
  await requireMember(meetup.groupId, userId);
  return meetup;
}

function requirePhase(meetup: MeetupRow, allowed: MeetupPhase[], message: string): void {
  if (!allowed.includes(phaseOf(meetup))) throw new HttpError(409, "wrong_phase", message);
}

/** The proposer decides; if the proposer has left the group, any member may. */
async function requireProposer(meetup: MeetupRow, userId: number): Promise<void> {
  if (meetup.createdById === userId) return;
  const proposerStillThere = await prisma.groupMember.findFirst({
    where: { groupId: meetup.groupId, userId: meetup.createdById, leftAt: null },
  });
  if (proposerStillThere) {
    throw new HttpError(403, "not_a_member", `Only ${meetup.createdBy.displayName ?? "the proposer"} can do this`);
  }
}

async function answer(res: import("express").Response, meetupId: number, userId: number, status = 200): Promise<void> {
  const meetup = (await findMeetup(meetupId))!;
  publishMeetupChange(meetup.groupId);
  sendData(res, toView(meetup, userId, await currentMembers(meetup.groupId)), status);
}

export function meetupRoutes(): Router {
  const router = Router();

  router.get("/groups/:id/meetups", async (req, res) => {
    const userId: number = res.locals.userId;
    const groupId = parseId(req.params.id);
    await requireMember(groupId, userId);
    const [rows, members] = await Promise.all([
      prisma.meetup.findMany({ where: { groupId }, orderBy: { id: "desc" }, take: 20, include: meetupInclude }),
      currentMembers(groupId),
    ]);
    const meetups = rows.map((row) => toView(row, userId, members));
    const list: MeetupList = { meetups, canPlanNew: !meetups.some((m) => m.phase === "voting" || m.phase === "upcoming") };
    sendData(res, list);
  });

  router.post("/groups/:id/meetups", async (req, res) => {
    const userId: number = res.locals.userId;
    const groupId = parseId(req.params.id);
    await requireMember(groupId, userId);
    const input = parseInput(meetupInput, req.body);

    const now = Date.now();
    for (const [i, option] of input.options.entries()) {
      const at = new Date(option.startsAt).getTime();
      const problem =
        at <= now ? "This time has already passed" : at > now + MEETUP_MAX_DAYS_AHEAD * 86_400_000 ? `Plan at most ${MEETUP_MAX_DAYS_AHEAD} days ahead` : null;
      if (problem) throw new HttpError(400, "validation_failed", `options: ${problem}`, { options: problem, [`option${i}`]: problem });
    }

    const open = await prisma.meetup.findMany({ where: { groupId, status: { in: ["voting", "fixed"] } }, include: { chosen: true } });
    if (open.some((m) => phaseOf(m) !== "past")) {
      throw new HttpError(409, "wrong_phase", "Your group already has a plan. Finish or cancel it first.");
    }

    const meetup = await prisma.meetup.create({
      data: {
        groupId,
        createdById: userId,
        title: input.title,
        options: { create: input.options.map((o) => ({ startsAt: new Date(o.startsAt), place: o.place })) },
      },
    });
    await answer(res, meetup.id, userId, 201);
  });

  router.put("/meetups/:id/votes", async (req, res) => {
    const userId: number = res.locals.userId;
    const meetup = await meetupForMember(parseId(req.params.id), userId);
    requirePhase(meetup, ["voting"], "The vote is over: one option is fixed already.");
    const { optionIds } = parseInput(meetupVotesInput, req.body);
    const own = new Set(meetup.options.map((o) => o.id));
    if (optionIds.some((id) => !own.has(id))) throw new HttpError(404, "not_found", "This option does not exist");

    await prisma.$transaction([
      prisma.meetupVote.deleteMany({ where: { userId, optionId: { in: [...own] } } }),
      prisma.meetupVote.createMany({ data: [...new Set(optionIds)].map((optionId) => ({ optionId, userId })) }),
    ]);
    await answer(res, meetup.id, userId);
  });

  router.post("/meetups/:id/fix", async (req, res) => {
    const userId: number = res.locals.userId;
    const meetup = await meetupForMember(parseId(req.params.id), userId);
    requirePhase(meetup, ["voting"], "This plan is not open for voting any more.");
    await requireProposer(meetup, userId);
    const { optionId } = parseInput(meetupFixInput, req.body);
    const option = meetup.options.find((o) => o.id === optionId);
    if (!option) throw new HttpError(404, "not_found", "This option does not exist");
    if (option.startsAt <= new Date()) throw new HttpError(409, "wrong_phase", "This time has already passed. Pick another one.");

    await prisma.meetup.update({ where: { id: meetup.id }, data: { status: "fixed", chosenOptionId: optionId, fixedAt: new Date() } });
    await answer(res, meetup.id, userId);
  });

  router.post("/meetups/:id/cancel", async (req, res) => {
    const userId: number = res.locals.userId;
    const meetup = await meetupForMember(parseId(req.params.id), userId);
    requirePhase(meetup, ["voting", "upcoming"], "This plan cannot be cancelled any more.");
    await requireProposer(meetup, userId);
    await prisma.meetup.update({ where: { id: meetup.id }, data: { status: "cancelled" } });
    await answer(res, meetup.id, userId);
  });

  router.put("/meetups/:id/response", async (req, res) => {
    const userId: number = res.locals.userId;
    const meetup = await meetupForMember(parseId(req.params.id), userId);
    const input = parseInput(meetupResponseInput, req.body);
    if (input.going !== undefined) requirePhase(meetup, ["upcoming"], "“I'm in” can only be answered before the date.");
    if (input.met !== undefined || input.wouldComeAgain !== undefined) {
      requirePhase(meetup, ["past"], "These questions open after the date.");
    }
    await prisma.meetupResponse.upsert({
      where: { meetupId_userId: { meetupId: meetup.id, userId } },
      update: input,
      create: { meetupId: meetup.id, userId, ...input },
    });
    await answer(res, meetup.id, userId);
  });

  return router;
}
