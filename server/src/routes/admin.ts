// The admin page of the BUJU team (student IDs in ADMIN_STUDENT_IDS). Everything here is under /api/admin.
// Every decision is written into admin_actions, with the admin's note, so the team can see who did what and why.
//
//   GET   /overview            numbers, waiting per room, the last decisions
//   GET   /reports?status=     reports (open by default, or "all")
//   PATCH /reports/:id         mark reviewed / dismissed / open again
//   PATCH /messages/:id        hide or show a message
//   GET   /students?q=         students, searchable by student ID or display name
//   PATCH /users/:id           suspend or unsuspend
//   GET   /groups              groups with members and activity
//   PATCH /groups/:id          close or reopen a group
//   GET   /rooms, POST /rooms, PATCH /rooms/:id   add rooms, switch them off and on
//   POST  /matching            run the matching now
//   GET   /actions             the whole log
import {
  groupDecisionInput,
  messageModerationInput,
  reportDecisionInput,
  roomCreateInput,
  roomSwitchInput,
  runMatchingInput,
  studentIdFromEmail,
  suspensionInput,
  type AdminActionEntry,
  type AdminGroup,
  type AdminOverview,
  type EveningMatchingEntry,
  type AdminReport,
  type AdminRoom,
  type AdminStudent,
  type ReportReason,
} from "@buju/shared";
import { Router } from "express";
import { isAdminEmail, requireAdmin } from "../auth";
import { isUniqueViolation, prisma } from "../db";
import { HttpError, parseId, parseInput, sendData } from "../http";
import type { GroupNotifier } from "../matching/notify";
import { runMatching } from "../matching/run";
import { disconnectUser } from "../realtime";

const DAY = 24 * 60 * 60 * 1000;

async function log(adminId: number, action: string, targetType: string, targetId: number | null, note = ""): Promise<void> {
  await prisma.adminAction.create({ data: { adminId, action, targetType, targetId, note } });
}

async function recentActions(take: number): Promise<AdminActionEntry[]> {
  const rows = await prisma.adminAction.findMany({
    orderBy: { id: "desc" },
    take,
    include: { admin: { select: { id: true, displayName: true, email: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    admin: { userId: row.admin.id, displayName: row.admin.displayName ?? "Admin", studentId: studentIdFromEmail(row.admin.email) },
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
  }));
}

async function lastEveningMatching(): Promise<EveningMatchingEntry | null> {
  const run = await prisma.matchingRun.findFirst({ orderBy: { evening: "desc" } });
  if (!run) return null;
  const rooms = (Array.isArray(run.summary) ? run.summary : []) as { groupsFormed?: number; studentsMatched?: number }[];
  return {
    evening: run.evening.toISOString(),
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString() ?? null,
    trigger: run.trigger,
    groupsFormed: rooms.reduce((sum, room) => sum + (room.groupsFormed ?? 0), 0),
    studentsMatched: rooms.reduce((sum, room) => sum + (room.studentsMatched ?? 0), 0),
    error: run.error,
  };
}

export function adminRoutes(notifyGroups?: GroupNotifier): Router {
  const router = Router();
  router.use(requireAdmin);

  router.get("/overview", async (_req, res) => {
    const since = new Date(Date.now() - 7 * DAY);
    const [students, profilesComplete, newStudents, waitingNow, activeGroups, messages, openReports, suspended, blocks, rooms] =
      await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { displayName: { not: null }, studentType: { not: null } } }),
        prisma.user.count({ where: { createdAt: { gte: since } } }),
        prisma.matchRequest.count({ where: { status: "waiting" } }),
        prisma.group.count({ where: { status: "active" } }),
        prisma.message.count({ where: { createdAt: { gte: since } } }),
        prisma.report.count({ where: { status: "open" } }),
        prisma.user.count({ where: { suspendedAt: { not: null } } }),
        prisma.block.count(),
        prisma.room.findMany({
          orderBy: { sortOrder: "asc" },
          include: { requests: { where: { status: "waiting" }, select: { user: { select: { studentType: true } } } } },
        }),
      ]);
    const overview: AdminOverview = {
      students,
      profilesComplete,
      newStudentsLast7Days: newStudents,
      waitingNow,
      activeGroups,
      messagesLast7Days: messages,
      openReports,
      suspended,
      blocks,
      rooms: rooms.map((room) => ({
        id: room.id,
        nameEn: room.nameEn,
        active: room.active,
        waitingLocal: room.requests.filter((r) => r.user.studentType === "local").length,
        waitingInternational: room.requests.filter((r) => r.user.studentType === "international").length,
      })),
      recentActions: await recentActions(8),
      lastEvening: await lastEveningMatching(),
    };
    sendData(res, overview);
  });

  // ---------- reports ----------

  router.get("/reports", async (req, res) => {
    const all = req.query.status === "all";
    const rows = await prisma.report.findMany({
      where: all ? {} : { status: "open" },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: {
        reporter: { select: { id: true, email: true, displayName: true } },
        reportedUser: {
          select: {
            id: true,
            email: true,
            displayName: true,
            suspendedAt: true,
            _count: { select: { reportsReceived: true, blockedBy: true } },
          },
        },
        message: true,
        group: { include: { room: true } },
      },
    });
    const reports: AdminReport[] = rows.map((row) => ({
      id: row.id,
      reason: row.reason as ReportReason,
      details: row.details,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      reporter: {
        userId: row.reporter.id,
        studentId: studentIdFromEmail(row.reporter.email),
        displayName: row.reporter.displayName ?? "Student",
      },
      reported: {
        userId: row.reportedUser.id,
        studentId: studentIdFromEmail(row.reportedUser.email),
        displayName: row.reportedUser.displayName ?? "Student",
        suspended: row.reportedUser.suspendedAt !== null,
        reportCount: row.reportedUser._count.reportsReceived,
        blockCount: row.reportedUser._count.blockedBy,
      },
      message: row.message
        ? { id: row.message.id, text: row.message.text, hidden: row.message.hidden, createdAt: row.message.createdAt.toISOString() }
        : null,
      group: row.group ? { id: row.group.id, roomNameEn: row.group.room.nameEn } : null,
    }));
    sendData(res, reports);
  });

  router.patch("/reports/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const { status, note } = parseInput(reportDecisionInput, req.body);
    const found = await prisma.report.findUnique({ where: { id } });
    if (!found) throw new HttpError(404, "not_found", "This report does not exist");
    await prisma.report.update({ where: { id }, data: { status, reviewedAt: status === "open" ? null : new Date() } });
    await log(res.locals.userId, `report_${status}`, "report", id, note);
    res.status(204).end();
  });

  router.patch("/messages/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const { hidden, note } = parseInput(messageModerationInput, req.body);
    const found = await prisma.message.findUnique({ where: { id } });
    if (!found) throw new HttpError(404, "not_found", "This message does not exist");
    await prisma.message.update({ where: { id }, data: { hidden } });
    await log(res.locals.userId, hidden ? "hide_message" : "show_message", "message", id, note);
    res.status(204).end();
  });

  // ---------- students ----------

  router.get("/students", async (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const rows = await prisma.user.findMany({
      where: q ? { OR: [{ email: { contains: q } }, { displayName: { contains: q, mode: "insensitive" } }] } : {},
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        _count: { select: { reportsReceived: true, blockedBy: true, memberships: true, messages: true } },
        reportsReceived: { where: { status: "open" }, select: { id: true } },
      },
    });
    const students: AdminStudent[] = rows.map((row) => ({
      userId: row.id,
      studentId: studentIdFromEmail(row.email),
      displayName: row.displayName ?? "(no profile yet)",
      studentType: row.studentType,
      createdAt: row.createdAt.toISOString(),
      suspended: row.suspendedAt !== null,
      isAdmin: isAdminEmail(row.email),
      reportCount: row._count.reportsReceived,
      openReportCount: row.reportsReceived.length,
      blockedByCount: row._count.blockedBy,
      groupCount: row._count.memberships,
      messageCount: row._count.messages,
    }));
    sendData(res, students);
  });

  // Suspending signs the student out everywhere, ends the waiting requests and closes the live chat.
  router.patch("/users/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const { suspended, note } = parseInput(suspensionInput, req.body);
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw new HttpError(404, "not_found", "This student does not exist");
    if (suspended && isAdminEmail(user.email)) {
      throw new HttpError(422, "invalid_target", "Team members cannot be suspended here; remove them from ADMIN_STUDENT_IDS first");
    }
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { suspendedAt: suspended ? new Date() : null } }),
      ...(suspended
        ? [prisma.matchRequest.updateMany({ where: { userId: id, status: "waiting" }, data: { status: "cancelled" } })]
        : []),
    ]);
    if (suspended) await disconnectUser(id);
    await log(res.locals.userId, suspended ? "suspend" : "unsuspend", "user", id, note);
    res.status(204).end();
  });

  // ---------- groups ----------

  router.get("/groups", async (_req, res) => {
    const rows = await prisma.group.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        room: true,
        members: { include: { user: { select: { id: true, displayName: true, studentType: true } } } },
        messages: { orderBy: { id: "desc" }, take: 1, select: { createdAt: true } },
        reports: { where: { status: "open" }, select: { id: true } },
        _count: { select: { messages: true } },
      },
    });
    const groups: AdminGroup[] = rows.map((row) => ({
      id: row.id,
      roomNameEn: row.room.nameEn,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      members: row.members.map((m) => ({
        userId: m.user.id,
        displayName: m.user.displayName ?? "Student",
        studentType: m.user.studentType,
        left: m.leftAt !== null,
      })),
      messageCount: row._count.messages,
      lastMessageAt: row.messages[0]?.createdAt.toISOString() ?? null,
      openReports: row.reports.length,
    }));
    sendData(res, groups);
  });

  // A closed group disappears from its members' group page and its chat stops.
  router.patch("/groups/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const { status, note } = parseInput(groupDecisionInput, req.body);
    const found = await prisma.group.findUnique({ where: { id } });
    if (!found) throw new HttpError(404, "not_found", "This group does not exist");
    await prisma.group.update({ where: { id }, data: { status } });
    await log(res.locals.userId, status === "closed" ? "close_group" : "reopen_group", "group", id, note);
    res.status(204).end();
  });

  // ---------- rooms and matching ----------

  async function listRooms(): Promise<AdminRoom[]> {
    const rows = await prisma.room.findMany({
      orderBy: { sortOrder: "asc" },
      include: { _count: { select: { groups: true } }, requests: { where: { status: "waiting" }, select: { id: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      nameEn: row.nameEn,
      nameZh: row.nameZh,
      active: row.active,
      waiting: row.requests.length,
      groups: row._count.groups,
    }));
  }

  router.get("/rooms", async (_req, res) => {
    sendData(res, await listRooms());
  });

  router.post("/rooms", async (req, res) => {
    const input = parseInput(roomCreateInput, req.body);
    const last = await prisma.room.findFirst({ orderBy: { sortOrder: "desc" } });
    try {
      const room = await prisma.room.create({ data: { ...input, sortOrder: (last?.sortOrder ?? 0) + 1 } });
      await log(res.locals.userId, "add_room", "room", room.id, `${room.nameEn} / ${room.nameZh}`);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpError(400, "validation_failed", "nameEn: A room with this name exists", { nameEn: "A room with this name exists" });
      }
      throw error;
    }
    sendData(res, await listRooms(), 201);
  });

  // Switching a room off hides it and ends its waiting requests (the students can pick another room).
  router.patch("/rooms/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const { active, note } = parseInput(roomSwitchInput, req.body);
    const found = await prisma.room.findUnique({ where: { id } });
    if (!found) throw new HttpError(404, "not_found", "This room does not exist");
    await prisma.$transaction([
      prisma.room.update({ where: { id }, data: { active } }),
      ...(active ? [] : [prisma.matchRequest.updateMany({ where: { roomId: id, status: "waiting" }, data: { status: "cancelled" } })]),
    ]);
    await log(res.locals.userId, active ? "room_on" : "room_off", "room", id, note);
    sendData(res, await listRooms());
  });

  router.post("/matching", async (req, res) => {
    const { note } = parseInput(runMatchingInput, req.body);
    const summary = await runMatching(notifyGroups);
    const formed = summary.reduce((sum, room) => sum + room.groupsFormed, 0);
    await log(res.locals.userId, "run_matching", "system", null, note || `${formed} groups formed`);
    sendData(res, summary);
  });

  router.get("/actions", async (_req, res) => {
    sendData(res, await recentActions(200));
  });

  return router;
}
