-- CreateEnum
CREATE TYPE "MeetupStatus" AS ENUM ('voting', 'fixed', 'cancelled');

-- CreateTable
CREATE TABLE "meetups" (
    "id" SERIAL NOT NULL,
    "group_id" INTEGER NOT NULL,
    "created_by_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "status" "MeetupStatus" NOT NULL DEFAULT 'voting',
    "chosen_option_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fixed_at" TIMESTAMP(3),

    CONSTRAINT "meetups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meetup_options" (
    "id" SERIAL NOT NULL,
    "meetup_id" INTEGER NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "place" TEXT NOT NULL,

    CONSTRAINT "meetup_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meetup_votes" (
    "option_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,

    CONSTRAINT "meetup_votes_pkey" PRIMARY KEY ("option_id","user_id")
);

-- CreateTable
CREATE TABLE "meetup_responses" (
    "meetup_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "going" BOOLEAN,
    "met" BOOLEAN,
    "would_come_again" BOOLEAN,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meetup_responses_pkey" PRIMARY KEY ("meetup_id","user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "meetups_chosen_option_id_key" ON "meetups"("chosen_option_id");

-- CreateIndex
CREATE INDEX "meetups_group_id_created_at_idx" ON "meetups"("group_id", "created_at");

-- AddForeignKey
ALTER TABLE "meetups" ADD CONSTRAINT "meetups_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetups" ADD CONSTRAINT "meetups_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetups" ADD CONSTRAINT "meetups_chosen_option_id_fkey" FOREIGN KEY ("chosen_option_id") REFERENCES "meetup_options"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetup_options" ADD CONSTRAINT "meetup_options_meetup_id_fkey" FOREIGN KEY ("meetup_id") REFERENCES "meetups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetup_votes" ADD CONSTRAINT "meetup_votes_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "meetup_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetup_votes" ADD CONSTRAINT "meetup_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetup_responses" ADD CONSTRAINT "meetup_responses_meetup_id_fkey" FOREIGN KEY ("meetup_id") REFERENCES "meetups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meetup_responses" ADD CONSTRAINT "meetup_responses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
