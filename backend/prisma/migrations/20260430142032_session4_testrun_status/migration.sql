-- CreateEnum
CREATE TYPE "TestRunStatus" AS ENUM ('RUNNING', 'DONE');

-- AlterTable
ALTER TABLE "TestRun" ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "status" "TestRunStatus" NOT NULL DEFAULT 'RUNNING';
