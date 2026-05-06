-- CreateEnum
CREATE TYPE "TestCaseStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED');

-- AlterTable
ALTER TABLE "TestCase" ADD COLUMN     "status" "TestCaseStatus" NOT NULL DEFAULT 'DRAFT';
