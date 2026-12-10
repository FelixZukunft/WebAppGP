-- CreateTable: one row per evening matching, so a missed 20:00 is made up and no evening runs twice
CREATE TABLE "matching_runs" (
    "id" SERIAL NOT NULL,
    "evening" TIMESTAMP(3) NOT NULL,
    "trigger" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "summary" JSONB,
    "error" TEXT,

    CONSTRAINT "matching_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "matching_runs_evening_key" ON "matching_runs"("evening");
