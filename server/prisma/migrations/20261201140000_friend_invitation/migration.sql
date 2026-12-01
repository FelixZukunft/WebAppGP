-- AlterTable: the named friend can say no to an invitation (see server/src/routes/invitations.ts)
ALTER TABLE "match_requests" ADD COLUMN "friend_declined_at" TIMESTAMP(3);
