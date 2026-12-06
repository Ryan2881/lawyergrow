-- AlterTable
ALTER TABLE "ContentProject" ADD COLUMN     "confirmNote" TEXT,
ADD COLUMN     "confirmedAt" TIMESTAMP(3),
ADD COLUMN     "confirmedBy" TEXT,
ADD COLUMN     "confirmedVersionId" TEXT;

-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "decidedAt" TIMESTAMP(3);
