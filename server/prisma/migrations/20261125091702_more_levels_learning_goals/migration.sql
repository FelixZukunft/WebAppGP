-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "LanguageLevel" ADD VALUE 'elementary';
ALTER TYPE "LanguageLevel" ADD VALUE 'upper_intermediate';
ALTER TYPE "LanguageLevel" ADD VALUE 'fluent';

-- AlterTable
ALTER TABLE "user_languages" ADD COLUMN     "goals" TEXT[] DEFAULT ARRAY[]::TEXT[];
