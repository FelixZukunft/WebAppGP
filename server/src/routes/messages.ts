// The group chat: GET /groups/:id/messages (history) and POST /groups/:id/messages (send).
// Every message goes through the word filter before it is saved, and is then pushed live
// to the members who have the chat open (realtime.ts).
import { filterText, messageInput, type ChatMessage, type MessagePage } from "@buju/shared";
import { Router, type RequestHandler } from "express";
import { prisma } from "../db";
import { requireMember } from "../groups";
import { HttpError, parseId, parseInput, sendData } from "../http";
import { blockedIdsOf } from "../profile";
import { publishMessage } from "../realtime";

export const PAGE_SIZE = 50;

const messageInclude = { sender: { select: { id: true, displayName: true } } } as const;

type MessageRow = {
  id: number;
  groupId: number;
  text: string;
  filtered: boolean;
  createdAt: Date;
  sender: { id: number; displayName: string | null };
};

function toChatMessage(row: MessageRow, viewerId: number): ChatMessage {
  return {
    id: row.id,
    groupId: row.groupId,
    sender: { userId: row.sender.id, displayName: row.sender.displayName ?? "Student" },
    text: row.text,
    filtered: row.filtered,
    createdAt: row.createdAt.toISOString(),
    isMine: row.sender.id === viewerId,
  };
}

export function messageRoutes(sendLimiter: RequestHandler): Router {
  const router = Router();

  // The newest 50 messages, oldest first. ?before=<id> loads the 50 before that message.
  router.get("/groups/:id/messages", async (req, res) => {
    const userId: number = res.locals.userId;
    const groupId = parseId(req.params.id);
    await requireMember(groupId, userId);

    const before = req.query.before === undefined ? undefined : parseId(req.query.before);
    const blocked = [...(await blockedIdsOf(userId))]; // a blocked student's messages are left out for the blocker
    const rows = await prisma.message.findMany({
      where: { groupId, hidden: false, senderId: { notIn: blocked }, ...(before ? { id: { lt: before } } : {}) },
      orderBy: { id: "desc" },
      take: PAGE_SIZE + 1, // one more than shown tells us whether there are older ones
      include: messageInclude,
    });
    const page: MessagePage = {
      messages: rows.slice(0, PAGE_SIZE).reverse().map((row) => toChatMessage(row, userId)),
      hasOlder: rows.length > PAGE_SIZE,
    };
    sendData(res, page);
  });

  router.post("/groups/:id/messages", sendLimiter, async (req, res) => {
    const userId: number = res.locals.userId;
    const groupId = parseId(req.params.id);
    await requireMember(groupId, userId);

    const { text } = parseInput(messageInput, req.body);
    const checked = filterText(text);
    if (checked.text.replace(/＊/g, "").trim() === "") {
      throw new HttpError(400, "validation_failed", "text: This message only contains words that are not allowed", {
        text: "This message only contains words that are not allowed",
      });
    }

    const row = await prisma.message.create({
      data: { groupId, senderId: userId, text: checked.text, filtered: checked.filtered },
      include: messageInclude,
    });
    const message = toChatMessage(row, userId);
    const { isMine: _, ...forEveryone } = message;
    await publishMessage(forEveryone);
    sendData(res, message, 201);
  });

  return router;
}
